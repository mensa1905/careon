import type { AppState, SignTask, SignTaskTarget } from './types'
import { MSD_PARTS, msdPainText, parseMsd } from './msd'

/* ────────────────────────────────────────────────────────────
 * 열람 및 서명 요청 — 요청 만들기 · 대상자 상태 · 취합 · 최종 결재
 *
 *  · 한 건(SignTask)에 대상자 여러 명이 들어 있고, 대상자마다
 *    미열람 → 열람 → 서명·제출 완료 로 상태가 올라간다.
 *  · 제출된 근골격계 조사표는 취합되어 [최종 결재] 때 5-8(m-8-8) 기록으로 넘어간다.
 *  · 외부 운영위원은 로그인 없이 `#sign/{id}` 링크로 열어 본인 이름을 고르고 서명한다.
 * ──────────────────────────────────────────────────────────── */

export const SIGN_TASK_KIND_LABEL: Record<SignTask['kind'], string> = {
  read: '열람 후 서명',
  write: '양식 작성·서명 제출',
}

export const SIGN_TASK_STATE_LABEL: Record<SignTaskTarget['state'], string> = {
  sent: '미열람',
  opened: '열람',
  done: '서명·제출 완료',
}

export const signTaskLink = (id: string) =>
  typeof location !== 'undefined' ? `${location.origin}${location.pathname}#sign/${id}` : `#sign/${id}`

let seq = 0
export function nextSignTaskId() {
  seq = (seq + 1) % 1000
  return `st${Date.now().toString(36)}${seq}`
}

/** 6자리 코드 — 외부인 링크·전화 문의 때 부르는 번호 */
export function signTaskCode() {
  const n = Math.floor(100000 + Math.random() * 900000)
  return String(n)
}

export function signTasksOf(state: AppState): SignTask[] {
  return state.signTasks ?? []
}

export function signTaskOf(state: AppState, idOrCode: string): SignTask | undefined {
  return signTasksOf(state).find((t) => t.id === idOrCode || t.code === idOrCode)
}

/** 내가 대상자인 요청 — 로그인한 직원 기준 */
export function mySignTasks(state: AppState, staffId: string): { task: SignTask; target: SignTaskTarget }[] {
  if (!staffId) return []
  const out: { task: SignTask; target: SignTaskTarget }[] = []
  for (const t of signTasksOf(state)) {
    const target = t.targets.find((x) => x.key === `staff:${staffId}`)
    if (target) out.push({ task: t, target })
  }
  return out.sort((a, b) => Number(a.target.state === 'done') - Number(b.target.state === 'done') || b.task.createdAt.localeCompare(a.task.createdAt))
}

/** 아직 내가 서명·제출하지 않은 요청 수 — 홈 알림 배너 */
export function myOpenTaskCount(state: AppState, staffId: string): number {
  return mySignTasks(state, staffId).filter((r) => r.target.state !== 'done' && r.task.status === 'open').length
}

export function taskProgress(t: SignTask) {
  const total = t.targets.length
  const done = t.targets.filter((x) => x.state === 'done').length
  const opened = t.targets.filter((x) => x.state !== 'sent').length
  return { total, done, opened }
}

/** 취합 현황 한 줄 요약 — '5/7명 완료 · 열람 6명' */
export function progressText(t: SignTask) {
  const p = taskProgress(t)
  if (!p.total) return '대상 없음'
  return p.done >= p.total ? `${p.total}/${p.total}명 완료` : `${p.done}/${p.total}명 완료 · 열람 ${p.opened}명`
}

/* ───────── 대상자 키 ───────── */

export const staffTargetKey = (id: string) => `staff:${id}`
export const committeeTargetKey = (id: string) => `위원:${id}`

export function isCommitteeTarget(key: string) {
  return key.startsWith('위원:')
}

/* ───────── 요청 만들기 ───────── */

export interface NewSignTaskInput {
  no: string
  title: string
  kind: SignTask['kind']
  form?: 'msd'
  body: string
  targets: { key: string; name: string; role: string; phone?: string }[]
  by: string
  screen?: string
}

export function makeSignTask(input: NewSignTaskInput): SignTask {
  const at = new Date().toISOString()
  return {
    id: nextSignTaskId(),
    code: signTaskCode(),
    no: input.no,
    title: input.title,
    kind: input.kind,
    form: input.form,
    body: input.body,
    targets: input.targets.map((t) => ({ ...t, state: 'sent' })),
    status: 'open',
    createdAt: at,
    createdBy: input.by,
    screen: input.screen,
    log: [{ at, action: `요청 발송 — 대상 ${input.targets.length}명`, by: input.by }],
  }
}

/* ───────── 상태 올리기 (화면들이 함께 쓴다) ───────── */

export function markOpened(d: AppState, taskId: string, key: string, device: string) {
  const t = (d.signTasks ?? []).find((x) => x.id === taskId)
  const target = t?.targets.find((x) => x.key === key)
  if (!t || !target || target.state !== 'sent') return
  const at = new Date().toISOString()
  target.state = 'opened'
  target.openedAt = at
  t.log.push({ at, action: `${target.name} 열람`, by: target.name, device })
}

/** 서명·제출 — 대상자 상태를 완료로 올리고 서명·양식 값을 남긴다 */
export function submitTarget(
  d: AppState,
  taskId: string,
  key: string,
  patch: { signature: string; device: string; data?: string; memo?: string },
) {
  const t = (d.signTasks ?? []).find((x) => x.id === taskId)
  const target = t?.targets.find((x) => x.key === key)
  if (!t || !target) return null
  const at = new Date().toISOString()
  target.state = 'done'
  target.signedAt = at
  target.signature = patch.signature
  target.device = patch.device
  if (patch.data) target.data = patch.data
  if (patch.memo !== undefined) target.memo = patch.memo
  if (!target.openedAt) target.openedAt = at
  t.log.push({ at, action: `${target.name} 서명·제출 완료`, by: target.name, device: patch.device })
  return t
}

/**
 * 서명·제출 취소 — 본인(또는 관리자)이 제출을 되돌린다.
 *  · 상태를 '열람(opened)'으로 되돌리고 서명·서명일시·기기를 지운다(작성한 양식은 남겨 다시 서명만 하게).
 *  · 이력에는 취소한 사람과 시각이 남는다.
 */
export function revertTarget(d: AppState, taskId: string, key: string, by: string, device?: string) {
  const t = (d.signTasks ?? []).find((x) => x.id === taskId)
  const target = t?.targets.find((x) => x.key === key)
  if (!t || !target || target.state !== 'done') return null
  const at = new Date().toISOString()
  target.state = target.openedAt ? 'opened' : 'sent'
  target.signedAt = undefined
  target.signature = undefined
  target.device = undefined
  t.log.push({ at, action: `${target.name} 서명 취소`, by, ...(device ? { device } : {}) })
  return t
}

/**
 * 최종 결재 — 요청을 결재 완료로 닫고,
 * 양식 작성 요청(근골격계 조사표)은 제출된 값을 5-8(m-8-8) 기록에 자동으로 옮긴다.
 *  · 한 사람이 여러 번 제출해도 같은 해 기록을 덮어써 한 줄만 남는다.
 */
export function approveTask(d: AppState, taskId: string, by: string): { task?: SignTask; written: number } {
  const t = (d.signTasks ?? []).find((x) => x.id === taskId)
  if (!t) return { written: 0 }
  const at = new Date().toISOString()
  t.status = 'approved'
  t.approvedAt = at
  t.approvedBy = by
  t.log.push({ at, action: `최종 결재 (${progressText(t)})`, by })

  let written = 0
  if (t.kind === 'write' && t.form === 'msd') {
    d.records = d.records ?? {}
    const list = d.records['m-8-8'] ?? []
    const year = at.slice(0, 4)
    for (const target of t.targets) {
      /* 서명을 취소한 대상은 결재에 넘기지 않는다 */
      if (target.state !== 'done') continue
      if (!target.data || !isStaffTargetKey(target.key)) continue
      const staffId = target.key.replace('staff:', '')
      const msd = parseMsd(target.data)
      const pain = msdPainText(msd)
      const values: Record<string, string> = {
        year,
        staff: staffId,
        checkup: '실시',
        date: msd.date || at.slice(0, 10),
        result: '정상',
        tb: '음성',
        musculo: msd.anyPain === 'no' || !MSD_PARTS.some((p) => msd.parts[p.key]?.checked) ? '이상 없음' : '유소견',
        musculoData: target.data,
        musculoParts: pain,
        action: pain ? '증상 부위 업무 조정·보건관리 상담 예정' : '',
        sigAt: target.signedAt ? target.signedAt.slice(0, 10) : '',
        memo: `열람 및 서명 요청 「${t.title}」 제출 ${target.signedAt?.slice(0, 10) ?? ''} · ${target.name}`,
      }
      const i = list.findIndex((r) => r.values.staff === staffId && r.values.year === year)
      if (i >= 0) list[i] = { ...list[i], values: { ...list[i].values, ...values } }
      else list.unshift({ id: `hc-st-${taskId}-${staffId}`, values })
      written++
    }
    d.records['m-8-8'] = list
  }
  return { task: t, written }
}

export const isStaffTargetKey = (key: string) => key.startsWith('staff:')
