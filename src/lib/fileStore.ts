import type { AppState, NurseFile } from './types'

/* ────────────────────────────────────────────────────────────
 * 첨부 저장소 — IndexedDB `careon_files`
 *
 *  예전에는 사진·PDF를 data: 문자열 그대로 상태(localStorage, 약 5MB)에 넣어
 *  두었다. 10년 보관·다중 첨부가 쌓이면 QuotaExceededError 로 저장이 통째로
 *  실패할 수 있어서, 바이너리는 IndexedDB 에 넣고 상태에는 가벼운 참조
 *  (`idb:<key>`, 파일명·크기·등록일·메모 같은 메타데이터만)를 남긴다.
 *
 *  · 예전 저장본의 data: 문자열은 그대로 읽힌다(하위 호환 100%).
 *  · 새 첨부와 예전 첨부는 첫 로드 때 조용히 IndexedDB 로 옮긴다(offload).
 *  · IndexedDB 를 못 쓰는 환경(사생활 보호 모드 등)에서는 예전처럼 data: 로
 *    남겨 두어 앱이 멈추지 않는다.
 * ──────────────────────────────────────────────────────────── */

const DB_NAME = 'careon_files'
const STORE = 'files'
const VERSION = 1
export const IDB_PREFIX = 'idb:'

interface StoredFile {
  key: string
  dataUrl: string
  name?: string
  type?: string
  size?: number
  at?: string
  memo?: string
  savedAt: string
}

let dbPromise: Promise<IDBDatabase | null> | null = null

export function idbSupported(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase | null> {
  if (!idbSupported()) return Promise.resolve(null)
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, VERSION)
        req.onupgradeneeded = () => {
          const db = req.result
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' })
        }
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => resolve(null)
        req.onblocked = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  return dbPromise
}

/** `idb:<key>` 참조인지 */
export function isIdbRef(value?: string | null): boolean {
  return typeof value === 'string' && value.startsWith(IDB_PREFIX)
}

/** 참조에서 IndexedDB 키만 꺼낸다 */
export function keyOfRef(ref: string): string {
  return ref.startsWith(IDB_PREFIX) ? ref.slice(IDB_PREFIX.length) : ref
}

/** 같은 파일을 여러 번 옮겨도 키가 같도록 — 내용(dataUrl)의 FNV-1a 32bit + 길이 */
export function keyForData(dataUrl: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < dataUrl.length; i++) {
    h ^= dataUrl.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `f${h.toString(36)}${dataUrl.length.toString(36)}`
}

/** 데이터를 IndexedDB 에 넣고 참조 문자열(`idb:<key>`)을 돌려준다. 실패하면 null */
export async function idbPut(key: string, dataUrl: string, meta?: Partial<NurseFile>): Promise<string | null> {
  const db = await openDb()
  if (!db) return null
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put({
        key,
        dataUrl,
        name: meta?.name,
        type: meta?.type,
        size: meta?.size,
        at: meta?.at,
        memo: meta?.memo,
        savedAt: new Date().toISOString(),
      } satisfies StoredFile)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
    return `${IDB_PREFIX}${key}`
  } catch {
    return null
  }
}

/** 참조 → data URL. 없거나 실패하면 null */
export async function idbGet(ref: string): Promise<string | null> {
  const db = await openDb()
  if (!db) return null
  try {
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(keyOfRef(ref))
      req.onsuccess = () => resolve((req.result as StoredFile | undefined)?.dataUrl ?? null)
      req.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}

export async function idbDelete(ref: string): Promise<void> {
  const db = await openDb()
  if (!db) return
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(keyOfRef(ref))
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    })
  } catch {
    /* 삭제 실패는 치명적이지 않다 — 다음 정리에서 다시 시도한다 */
  }
}

/** 참조 목록에 없는 파일을 정리한다. 방금 올린 파일을 지우지 않도록 1시간 유예 */
export async function sweepAttachments(keep: Set<string>, graceMs = 60 * 60 * 1000): Promise<number> {
  const db = await openDb()
  if (!db) return 0
  try {
    const all = await new Promise<StoredFile[]>((resolve) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).getAll()
      req.onsuccess = () => resolve((req.result as StoredFile[]) ?? [])
      req.onerror = () => resolve([])
    })
    const now = Date.now()
    const dead = all.filter((f) => {
      if (keep.has(f.key)) return false
      const at = Date.parse(f.savedAt)
      return Number.isFinite(at) && now - at > graceMs
    })
    for (const f of dead) await idbDelete(`${IDB_PREFIX}${f.key}`)
    return dead.length
  } catch {
    return 0
  }
}

/** 저장소 사용량(첨부 개수·바이트) — 설정·진단 화면에서 쓴다 */
export async function idbStats(): Promise<{ count: number; bytes: number }> {
  const db = await openDb()
  if (!db) return { count: 0, bytes: 0 }
  try {
    const all = await new Promise<StoredFile[]>((resolve) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).getAll()
      req.onsuccess = () => resolve((req.result as StoredFile[]) ?? [])
      req.onerror = () => resolve([])
    })
    return { count: all.length, bytes: all.reduce((a, f) => a + Math.round(((f.dataUrl?.length ?? 0) * 3) / 4), 0) }
  } catch {
    return { count: 0, bytes: 0 }
  }
}

/* ───────── 첨부 1건 다루기 ───────── */

/** 첨부의 data URL — 예전 data: 값은 그대로, `idb:` 참조는 IndexedDB 에서 읽는다 */
export async function resolveAttach(f?: NurseFile | null): Promise<string | null> {
  const v = f?.dataUrl
  if (!v) return null
  if (!isIdbRef(v)) return v
  return idbGet(v)
}

/** data URL 을 IndexedDB 에 넣고 참조만 남긴 첨부로 바꾼다(실패하면 원래 값 유지) */
export async function putAttach(f: NurseFile): Promise<NurseFile> {
  const data = f.dataUrl
  if (!data || !data.startsWith('data:')) return f
  const key = keyForData(data)
  const ref = await idbPut(key, data, f)
  return ref ? { ...f, dataUrl: ref } : f
}

/** 첨부 내려받기 — 원본 파일명 그대로 */
export async function downloadAttach(f?: NurseFile): Promise<boolean> {
  if (!f) return false
  const data = await resolveAttach(f)
  if (!data) return false
  try {
    const a = document.createElement('a')
    a.href = data
    a.download = f.name || (f.type === 'application/pdf' ? 'attachment.pdf' : 'photo.jpg')
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    return true
  } catch {
    return false
  }
}

/**
 * 첨부 열기 — 팝업 차단을 피하려고 창을 먼저 열고, IndexedDB 에서 읽어 채운다.
 * 이미지 안내는 화면에서는 원본 크기로, PDF 는 내장 뷰어로 보여 준다.
 */
export async function openAttach(f?: NurseFile): Promise<void> {
  if (!f) return
  const w = window.open('', '_blank')
  if (!w) return
  const data = await resolveAttach(f)
  if (!data) {
    w.document.write(
      `<!doctype html><meta charset="utf-8"><title>첨부</title><p style="font:14px sans-serif;padding:24px">첨부 파일을 불러오지 못했습니다. 새로고침한 뒤 다시 열어 주세요.</p>`,
    )
    w.document.close()
    return
  }
  const name = (f.name || 'attachment').replace(/[<>&"]/g, '')
  w.document.write(
    f.type === 'application/pdf'
      ? `<!doctype html><title>${name}</title><iframe src="${data}" style="border:0;width:100vw;height:100vh"></iframe>`
      : `<!doctype html><title>${name}</title><img src="${data}" style="max-width:100%" onload="window.print()" alt="${name}">`,
  )
  w.document.close()
}

/* ───────── 예전 저장본 → IndexedDB 옮기기 ───────── */

type SlotHolder = { get: () => NurseFile | undefined; set: (f: NurseFile) => void }

/** 상태 안의 모든 첨부 자리(목록·한 건짜리·처방전)를 훑는다 */
function attachSlots(state: AppState): SlotHolder[] {
  const out: SlotHolder[] = []
  for (const [k, list] of Object.entries(state.attachLists ?? {})) {
    list.forEach((f, i) => {
      out.push({
        get: () => state.attachLists?.[k]?.[i],
        set: (next) => {
          if (state.attachLists?.[k]) state.attachLists[k] = state.attachLists[k].map((x, j) => (j === i ? next : x))
        },
      })
    })
  }
  for (const [k, f] of Object.entries(state.nurseFiles ?? {})) {
    out.push({
      get: () => state.nurseFiles?.[k],
      set: (next) => {
        if (state.nurseFiles) state.nurseFiles[k] = next
      },
    })
    void f
  }
  for (const [k, f] of Object.entries(state.planDocs ?? {})) {
    out.push({
      get: () => state.planDocs?.[k],
      set: (next) => {
        if (state.planDocs) state.planDocs[k] = next
      },
    })
    void f
  }
  for (const [k, rec] of Object.entries(state.certDocs ?? {})) {
    if (!rec?.dataUrl) continue
    out.push({
      get: () =>
        state.certDocs?.[k]?.dataUrl
          ? {
              name: state.certDocs[k].name ?? '인정서',
              type: state.certDocs[k].type ?? 'image/jpeg',
              size: state.certDocs[k].size ?? 0,
              at: state.certDocs[k].at ?? '',
              dataUrl: state.certDocs[k].dataUrl ?? '',
            }
          : undefined,
      set: (next) => {
        const cur = state.certDocs?.[k]
        if (!cur || !state.certDocs) return
        state.certDocs[k] = { ...cur, name: next.name, type: next.type, size: next.size, at: next.at, dataUrl: next.dataUrl }
      },
    })
  }
  for (const [rid, plan] of Object.entries(state.medPlans ?? {})) {
    if (plan?.rx?.dataUrl) {
      out.push({
        get: () => state.medPlans?.[rid]?.rx,
        set: (next) => {
          const cur = state.medPlans?.[rid]
          if (cur && state.medPlans) state.medPlans[rid] = { ...cur, rx: next }
        },
      })
    }
  }
  return out
}

/** 지금 상태가 들고 있는 IndexedDB 키 전부 — 정리(sweep)에서 남길 목록 */
export function attachKeysIn(state: AppState): Set<string> {
  const keep = new Set<string>()
  const add = (v?: string) => {
    if (isIdbRef(v)) keep.add(keyOfRef(v!))
  }
  for (const list of Object.values(state.attachLists ?? {})) list.forEach((f) => add(f.dataUrl))
  for (const f of Object.values(state.nurseFiles ?? {})) add(f?.dataUrl)
  for (const f of Object.values(state.planDocs ?? {})) add(f?.dataUrl)
  for (const rec of Object.values(state.certDocs ?? {})) add(rec?.dataUrl)
  for (const plan of Object.values(state.medPlans ?? {})) add(plan?.rx?.dataUrl)
  return keep
}

/**
 * 상태 안의 data: 첨부를 IndexedDB 로 옮긴 사본을 만든다.
 *   · 옮긴 것이 없으면 원래 객체를 그대로 돌려준다(불필요한 다시 그리기 방지).
 *   · 한 건이라도 옮기면 그 자리만 `idb:<key>` 로 바꾼 얕은 사본을 돌려준다.
 */
export async function offloadInlineAttachments(state: AppState): Promise<{ state: AppState; moved: number }> {
  const hasInline =
    Object.values(state.attachLists ?? {}).some((l) => l.some((f) => f.dataUrl?.startsWith('data:'))) ||
    Object.values(state.nurseFiles ?? {}).some((f) => f?.dataUrl?.startsWith('data:')) ||
    Object.values(state.planDocs ?? {}).some((f) => f?.dataUrl?.startsWith('data:')) ||
    Object.values(state.certDocs ?? {}).some((r) => r?.dataUrl?.startsWith('data:')) ||
    Object.values(state.medPlans ?? {}).some((p) => p?.rx?.dataUrl?.startsWith('data:'))
  if (!hasInline) return { state, moved: 0 }

  const next: AppState = {
    ...state,
    attachLists: Object.fromEntries(Object.entries(state.attachLists ?? {}).map(([k, v]) => [k, [...v]])),
    nurseFiles: { ...(state.nurseFiles ?? {}) },
    planDocs: { ...(state.planDocs ?? {}) },
    certDocs: Object.fromEntries(Object.entries(state.certDocs ?? {}).map(([k, v]) => [k, { ...v }])),
    medPlans: Object.fromEntries(Object.entries(state.medPlans ?? {}).map(([k, v]) => [k, { ...v }])),
  }

  let moved = 0
  for (const slot of attachSlots(next)) {
    const f = slot.get()
    if (!f?.dataUrl?.startsWith('data:')) continue
    const key = keyForData(f.dataUrl)
    const ref = await idbPut(key, f.dataUrl, f)
    if (!ref) continue
    slot.set({ ...f, dataUrl: ref })
    moved++
  }
  return moved ? { state: next, moved } : { state, moved: 0 }
}
