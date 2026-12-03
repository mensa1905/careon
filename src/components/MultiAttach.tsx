import { useRef } from 'react'
import { useStore } from '../lib/store'
import { Badge, Btn, Icon } from './ui'
import type { NurseFile } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 사진·파일 여러 장 첨부 — 앱 공통 규칙
 *  · 한 칸에 1장만 덮어쓰던 것을 목록으로 쌓는다. [+ 추가]로 계속 올리고
 *    항목마다 미리보기·열람·삭제할 수 있다(multiple 선택).
 *  · 저장은 attachLists[키] = NurseFile[] (브라우저 저장소).
 *  · 예전 한 건짜리 저장값(nurseFiles[키] 등)은 목록의 첫 항목으로 읽어 준다.
 * ──────────────────────────────────────────────────────────── */

export async function readAttachFile(f: File): Promise<NurseFile | null> {
  const okType = /^(application\/pdf|image\/(png|jpe?g|webp))$/.test(f.type)
  if (!okType) return null
  const at = new Date().toISOString().slice(0, 16).replace('T', ' ')
  if (f.type === 'application/pdf') {
    if (f.size > 800 * 1024) return null
    const url = await new Promise<string>((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(String(fr.result))
      fr.onerror = rej
      fr.readAsDataURL(f)
    })
    return { name: f.name, type: f.type, size: f.size, dataUrl: url, at }
  }
  const bmp = await createImageBitmap(f)
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
  const url = c.toDataURL('image/jpeg', 0.75)
  return { name: f.name, type: 'image/jpeg', size: Math.round((url.length * 3) / 4), dataUrl: url, at }
}

export function openAttach(f?: NurseFile) {
  if (!f?.dataUrl) return
  const w = window.open('', '_blank')
  if (!w) return
  w.document.write(
    f.type === 'application/pdf'
      ? `<iframe src="${f.dataUrl}" style="border:0;width:100%;height:100%"></iframe><title>${f.name}</title>`
      : `<img src="${f.dataUrl}" style="max-width:100%" onload="window.print()">`,
  )
  w.document.close()
}

/** 그 키의 첨부 목록 — 새 목록(attachLists) + 예전 단일 저장값(nurseFiles) */
export function attachListOf(state: { attachLists?: Record<string, NurseFile[]>; nurseFiles?: Record<string, NurseFile> }, key: string): NurseFile[] {
  const list = state.attachLists?.[key]
  if (list?.length) return list
  const legacy = state.nurseFiles?.[key]
  return legacy?.dataUrl ? [legacy] : []
}

export function MultiAttach({
  storeKey,
  files,
  onChange,
  editing = true,
  title,
  hint,
  emptyLabel = '사진·파일 올리기',
  compact = false,
}: {
  /** 저장 키 — attachLists[storeKey] */
  storeKey: string
  files: NurseFile[]
  onChange: (next: NurseFile[]) => void
  editing?: boolean
  title?: string
  hint?: string
  emptyLabel?: string
  compact?: boolean
}) {
  const { setFlash } = useStore()
  const ref = useRef<HTMLInputElement | null>(null)
  const add = async (list: FileList | null) => {
    if (!list?.length) return
    const added: NurseFile[] = []
    for (const f of Array.from(list)) {
      const nf = await readAttachFile(f)
      if (nf) added.push(nf)
      else setFlash(`${f.name} — PDF(800KB까지)·JPG·PNG 파일만 올릴 수 있습니다.`)
    }
    if (added.length) {
      onChange([...files, ...added])
      setFlash(`${added.length}장을 추가했습니다. (모두 ${files.length + added.length}장)`)
    }
  }
  return (
    <div data-attach={storeKey}>
      {title ? (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Icon.doc className="h-4 w-4 text-brand-600" />
          <span className="text-[12.5px] font-bold text-ink-800">{title}</span>
          <Badge tone={files.length ? 'brand' : 'warn'}>{files.length ? `${files.length}장 첨부` : '첨부 없음'}</Badge>
          <input
            ref={ref}
            type="file"
            multiple
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            data-attach-input={storeKey}
            onChange={(e) => {
              void add(e.target.files)
              e.target.value = ''
            }}
          />
          {editing ? (
            <Btn size="sm" className="ml-auto" onClick={() => ref.current?.click()}>
              <Icon.plus className="h-3.5 w-3.5" /> 추가
            </Btn>
          ) : null}
        </div>
      ) : (
        <input
          ref={ref}
          type="file"
          multiple
          accept="application/pdf,image/png,image/jpeg,image/webp"
          className="hidden"
          data-attach-input={storeKey}
          onChange={(e) => {
            void add(e.target.files)
            e.target.value = ''
          }}
        />
      )}
      {files.length ? (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.at}-${i}`} className="flex items-center gap-2 rounded-lg border border-ink-200 bg-white p-1.5">
              <button
                type="button"
                onClick={() => openAttach(f)}
                title="눌러서 원본 크기로 열기·인쇄"
                className="grid h-[46px] w-[54px] shrink-0 place-items-center overflow-hidden rounded-md border border-ink-200 bg-ink-50"
              >
                {f.type === 'application/pdf' ? (
                  <Icon.doc className="h-5 w-5 text-ink-400" />
                ) : (
                  <img src={f.dataUrl} alt={f.name} className="h-full w-full object-cover" />
                )}
              </button>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[11px] font-bold text-ink-800">{f.name}</span>
                <span className="block text-[9.5px] text-ink-400">
                  {f.type === 'application/pdf' ? 'PDF' : '사진'} · {Math.max(1, Math.round(f.size / 1024))}KB · {f.at}
                </span>
              </span>
              <button
                type="button"
                onClick={() => openAttach(f)}
                title="원본 보기"
                className="grid h-6 w-6 shrink-0 place-items-center rounded text-ink-400 hover:bg-ink-100 hover:text-ink-700"
              >
                <Icon.print className="h-3.5 w-3.5" />
              </button>
              {editing ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange(files.filter((_, x) => x !== i))
                    setFlash('첨부를 지웠습니다.')
                  }}
                  title="이 첨부 삭제"
                  aria-label={`${f.name} 삭제`}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded text-ink-400 hover:bg-danger-50 hover:text-danger-600"
                >
                  <Icon.close className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : !title ? (
        <button
          disabled={!editing}
          onClick={() => ref.current?.click()}
          className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-ink-200 bg-ink-50/60 px-3 py-5 text-ink-500 enabled:hover:border-brand-300 enabled:hover:bg-brand-50/40 disabled:opacity-70"
        >
          <Icon.plus className="h-5 w-5" />
          <span className="text-[12px] font-bold">{emptyLabel}</span>
          <span className="text-[10.5px]">{hint ?? '사진 여러 장 · PDF 800KB까지 (계속 추가할 수 있습니다)'}</span>
        </button>
      ) : (
        <button
          disabled={!editing}
          onClick={() => ref.current?.click()}
          className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-ink-200 bg-ink-50/60 px-3 py-3 text-ink-500 enabled:hover:border-brand-300 enabled:hover:bg-brand-50/40 disabled:opacity-70"
        >
          <Icon.plus className="h-4 w-4" />
          <span className="text-[11.5px] font-bold">{emptyLabel}</span>
          <span className="text-[10px]">{hint ?? '사진 여러 장 · PDF 800KB까지 (계속 추가할 수 있습니다)'}</span>
        </button>
      )}
      {files.length ? (
        <div className="mt-1.5 flex items-center gap-2">
          {editing ? (
            <Btn size="sm" onClick={() => ref.current?.click()}>
              <Icon.plus className="h-3.5 w-3.5" /> 사진·파일 추가
            </Btn>
          ) : null}
          <span className={compact ? 'text-[9.5px] text-ink-400' : 'text-[10.5px] text-ink-400'}>
            {files.length}장 · 항목을 눌러 크게 보거나 오른쪽 ✕로 지웁니다.
          </span>
        </div>
      ) : null}
    </div>
  )
}
