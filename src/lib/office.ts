import type { AppState, ApprovalDoc, ClosingEntry, EditLogEntry, MissingRequest, Staff } from './types'
import type { ScreenKey } from './types'
import { addDays, isoOf, nowStamp, todayISO } from './date'
import { recordedCount, positionSince, POS_HOURS, dueHours } from './positionCheck'
import { docKeyOfScreen, permForRoles, rolesText } from './permissions'
import { hasValue } from './vitals'
import { medDoseOf } from './medPlan'
import { personNameOf } from './people'

/* ────────────────────────────────────────────────────────────
 * 2-8 하루 마감 — 그날의 필수 기록을 한눈에 보고 닫는다.
 *
 *  · 어르신마다 「오늘 꼭 있어야 하는 기록」을 정해 두고(요양·간호·활력·체위·투약·식이·배설·구강),
 *    비어 있으면 [담당자에게 빠진 기록 요청] · [대리 입력(사유)] · [사유 남기고 마감] 중 하나를 고른다.
 *  · 마감은 `${rid}|${date}` 한 건으로 남기고, 한 달 보기에서 어르신 × 날짜 표로 확인한다.
 *  · 외출·외박 중인 어르신은 빠짐으로 세지 않는다(사유만 남기고 마감).
 * ──────────────────────────────────────────────────────────── */

export const closingKey = (rid: string, date: string) => `${rid}|${date}`

export interface ClosingItem {
  key: string
  /** 화면에 보이는 이름 */
  label: string
  /** 어느 화면에서 채우는가 */
  screen: ScreenKey
  done: boolean
  /** 작성 내용·작성자·시각 요약 */
  detail: string
  /** 대리 입력을 받을 수 있는 기록인가 */
  substitute?: 'care' | 'nurse' | 'diet' | 'oral' | 'excretion'
}

const nonEmpty = (o?: Record<string, string>) => !!o && Object.values(o).some((v) => (v ?? '').trim())

/** 어르신 1명의 그날 필수 기록 — 비어 있는 것도 함께 돌려준다 */
export function requiredItems(state: AppState, rid: string, date: string, nowHM?: string): ClosingItem[] {
  const out: ClosingItem[] = []
  const res = state.residents.find((r) => r.id === rid)
  if (!res) return out

  /* ① 2-1 요양급여제공 기록 */
  const care = state.care[closingKey(rid, date)]
  const careDone = !!care && (nonEmpty(care.marks) || nonEmpty(care.texts) || nonEmpty(care.notes))
  const careN = care ? Object.values(care.marks).filter((v) => (v ?? '').trim()).length + Object.values(care.texts).filter((v) => (v ?? '').trim()).length : 0
  out.push({
    key: 'care',
    label: '요양급여제공 기록(2-1)',
    screen: 'care',
    done: careDone,
    detail: careDone ? `기록 ${careN}칸 · 작성 ${state.staff.find((s) => s.id === res.staffId)?.name ?? res.staffId}` : '오늘 기록이 비어 있습니다',
    substitute: 'care',
  })

  /* ② 3-1 간호기록 — 주간 기록지에 그날 칸이 하나라도 있으면 작성 */
  const ws = weekStartOf(date)
  const week = state.nurseWeek[`${rid}|${ws}`]
  const weekRow = week?.cells?.[date] ?? {}
  const weekN = Object.values(weekRow).filter((v) => (v ?? '').trim()).length
  const nd = state.nurse[closingKey(rid, date)]
  const nurseDone = weekN > 0 || !!nd?.special?.trim() || !!nd?.detail?.trim()
  out.push({
    key: 'nurse',
    label: '간호 기록(3-1)',
    screen: 'nurse',
    done: nurseDone,
    detail: nurseDone ? (weekN ? `기록 ${weekN}칸 · 작성 ${staffName(state, week?.author)}` : `특이사항 기록 · 작성 ${staffName(state, nd?.author)}`) : '이번 주 기록지에 오늘 칸이 비어 있습니다',
    substitute: 'nurse',
  })

  /* ③ 활력징후 — 최근 14일 안에 잰 적이 있는 어르신만 필수 */
  const watched = Array.from({ length: 14 }, (_, i) => i).some((i) =>
    (state.nurse[closingKey(rid, addDays(date, -i))]?.vitals ?? []).some((x) => hasValue(x)),
  )
  const v = nd?.vitals?.[0]
  const vitalDone = !!v && hasValue(v)
  if (watched) {
    out.push({
      key: 'vital',
      label: '활력징후(3-1)',
      screen: 'nurse',
      done: vitalDone,
      detail: vitalDone ? `${v?.time || '09:00'} ${v?.bp || '—'} · ${v?.temp ? `${v.temp}℃` : '체온 —'}` : '오늘 측정값이 없습니다',
    })
  }

  /* ④ 2-6 체위변경 — 「변경 확인」 대상자만, 지난 날은 8회 기준 */
  const since = positionSince(state, rid)
  if (since && date >= since.since) {
    const due = date < todayOf(state) ? POS_HOURS : dueHours(nowHM ?? '23:59')
    const done = recordedCount(state, rid, date, due)
    out.push({
      key: 'position',
      label: '체위변경기록(2-6)',
      screen: 'care-position',
      done: due.length > 0 && done >= due.length,
      detail: due.length ? `${done}/${due.length}회 기록` : '아직 돌아온 회차 없음',
    })
  }

  /* ⑤ 투약 — 그날 처방이 있는 어르신만.
   *    3-2 투약기록(처방과 줄·시간대)에 적힌 그날 처방을 먼저 보고,
   *    3-2에 적은 처방이 없는 예전 저장본만 meds·medChecks 로 센다. */
  const dose = medDoseOf(state, rid, date)
  if (dose && dose.total) {
    out.push({
      key: 'med',
      label: '투약 체크(3-2)',
      screen: 'nurse-med',
      done: dose.checked >= dose.total,
      detail: `${dose.checked}/${dose.total}시간대 제공 확인`,
    })
  } else if (!dose) {
    const orders = (state.meds ?? []).filter((m) => m.rid === rid && (!m.from || m.from <= date) && (!m.to || m.to >= date))
    const total = orders.reduce((a, o) => a + o.times.length, 0)
    if (total) {
      const checked = orders.reduce((a, o) => a + (state.medChecks[`${o.id}|${date}`] ?? []).length, 0)
      out.push({
        key: 'med',
        label: '투약 체크(3-2)',
        screen: 'nurse-med',
        done: checked >= total,
        detail: `${checked}/${total}회 체크`,
      })
    }
  }

  /* ⑥ 2-2 식이형태 및 섭취량 · 2-4 배설 · 2-3 구강 */
  const diet = state.careDiet?.[closingKey(rid, date)]
  /* 2-1 주간 기록지의 식사 종류·섭취량 칸도 같은 사실을 적는 자리다 — 둘 중 하나라도 있으면 기록됨 */
  const diet21 = [(care?.texts?.mealKind ?? '').trim(), (care?.texts?.intake ?? '').trim()].filter(Boolean).length > 0
  out.push({
    key: 'diet',
    label: '식이형태·섭취량(2-2)',
    screen: 'care-diet',
    done: nonEmpty(diet) || diet21,
    detail: nonEmpty(diet) ? '식이형태·섭취량 기록 있음' : diet21 ? '2-1 주간 기록지에 식사 기록 있음' : '오늘 식사 기록이 비어 있습니다',
    substitute: 'diet',
  })
  const ex = state.careExcretion?.[closingKey(rid, date)]
  out.push({
    key: 'excretion',
    label: '배설관찰기록(2-4)',
    screen: 'care-excretion',
    done: nonEmpty(ex),
    detail: nonEmpty(ex) ? '배설 기록 있음' : '오늘 배설 기록이 비어 있습니다',
    substitute: 'excretion',
  })
  const oral = state.careOral?.[closingKey(rid, date)]
  out.push({
    key: 'oral',
    label: '구강관리(2-3)',
    screen: 'care-oral',
    done: nonEmpty(oral),
    detail: nonEmpty(oral) ? '구강관리 기록 있음' : '오늘 구강관리 기록이 비어 있습니다',
    substitute: 'oral',
  })

  /* ⑦ 목욕(2-5) — 그 어르신의 목욕 요일인 날만. 2-1 주간 표의 목욕 칸과 저장값이 같다 */
  const dowKo = '일월화수목금토'[new Date(`${date}T00:00:00`).getDay()]
  if ((res.bathDay ?? '').includes(dowKo) && res.admitDate <= date) {
    const bathDone = (care?.marks?.bath ?? '').trim() || bathHasDetailOf(care)
    out.push({
      key: 'bath',
      label: '목욕기록(2-5)',
      screen: 'care-bath',
      done: !!bathDone,
      detail: bathDone ? '오늘 목욕 기록 있음' : `목욕 요일(${res.bathDay})인데 목욕 기록이 비어 있습니다`,
    })
  }
  return out
}

/** 2-5 목욕 상세(상태관찰·특이사항)가 한 칸이라도 적혔는가 */
function bathHasDetailOf(day?: { texts?: Record<string, string> }) {
  return Object.entries(day?.texts ?? {}).some(([k, v]) => k.startsWith('bath') && (v ?? '').trim() !== '')
}

function weekStartOf(date: string) {
  const d = new Date(`${date}T00:00:00`)
  const dow = (d.getDay() + 6) % 7 // 월=0
  return isoOf(d.getFullYear(), d.getMonth() + 1, d.getDate() - dow)
}

function todayOf(_state: AppState) {
  return todayISO()
}

export function staffName(state: AppState, id?: string) {
  return state.staff.find((s) => s.id === id)?.name ?? (id ? personNameOf(id) : '—')
}

/** 수급자 id → 화면에 보이는 이름(퇴소·삭제된 id도 가상 이름으로 읽힌다) */
export function residentName(state: AppState, id?: string) {
  return state.residents.find((r) => r.id === id)?.name ?? (id ? personNameOf(id) : '—')
}

/** 그 직원(직책)이 그 화면을 열 수 있는가 — 빠진 기록 요청이 열 수 없는 화면으로 가지 않게 */
export function canViewAs(state: AppState, staffId: string, screen: string): boolean {
  const s = state.staff.find((x) => x.id === staffId)
  if (!s) return false
  const docKey = docKeyOfScreen(screen)
  if (!docKey) return true
  return permForRoles(state.permMatrix, docKey, s.roles).view
}

/** 그날 비어 있는 기록만 */
export function missingOf(state: AppState, rid: string, date: string, nowHM?: string) {
  const res = state.residents.find((r) => r.id === rid)
  /* 외출·외박 중인 어르신은 빠짐으로 세지 않는다 */
  if (res?.status === '외출중') return []
  return requiredItems(state, rid, date, nowHM).filter((i) => !i.done)
}

export function closingOf(state: AppState, rid: string, date: string): ClosingEntry | undefined {
  return state.closings?.[closingKey(rid, date)]
}

export function openRequestsOf(state: AppState, rid: string, date: string): MissingRequest[] {
  return (state.missingReqs ?? []).filter((r) => r.rid === rid && r.date === date && r.state === '요청')
}

/** 로그인한 직원에게 온 「빠진 기록 요청」 */
export function myOpenRequests(state: AppState, staffId: string): MissingRequest[] {
  return (state.missingReqs ?? []).filter((r) => r.toId === staffId && r.state === '요청').sort((a, b) => b.at.localeCompare(a.at))
}

/** 어제 마감이 남은 어르신 수 — 홈 「내 업무」의 어제 마감 남음 */
export function unclosedYesterday(state: AppState, date: string): { rid: string; name: string }[] {
  const y = addDays(date, -1)
  return state.residents
    .filter((r) => r.status !== '퇴소' && r.admitDate <= y)
    .filter((r) => !closingOf(state, r.id, y))
    .map((r) => ({ rid: r.id, name: r.name }))
}

/** 지난 날 마감이 남은 어르신 — 오늘 이전(어제 기준) 마감 안 된 날 */
export function unclosedBefore(state: AppState, date: string): { rid: string; name: string; dates: string[] }[] {
  const out: { rid: string; name: string; dates: string[] }[] = []
  const residents = state.residents.filter((r) => r.status !== '퇴소')
  residents.forEach((r) => {
    const dates: string[] = []
    for (let i = 1; i <= 7; i++) {
      const d = addDays(date, -i)
      if (r.admitDate > d) break
      if (!closingOf(state, r.id, d)) dates.push(d)
    }
    if (dates.length) out.push({ rid: r.id, name: r.name, dates })
  })
  return out
}

/* ───────── 한 달 보기 — 어르신 × 날짜 ───────── */

export interface MonthCell {
  date: string
  closed: boolean
  missing: number
  requested: boolean
  /** 외출·외박으로 세지 않는 날 */
  out: boolean
}

export function monthGrid(state: AppState, year: number, month: number, residents: { id: string; name: string }[], nowHM?: string) {
  const last = new Date(year, month, 0).getDate()
  const today = todayOf(state)
  const grid = residents.map((r) => {
    const cells: MonthCell[] = []
    for (let d = 1; d <= last; d++) {
      const date = isoOf(year, month, d)
      const closed = !!closingOf(state, r.id, date)
      const out = state.residents.find((x) => x.id === r.id)?.status === '외출중'
      const missing = date <= today ? missingOf(state, r.id, date, nowHM).length : 0
      cells.push({ date, closed, missing, requested: openRequestsOf(state, r.id, date).length > 0, out })
    }
    return { rid: r.id, name: r.name, cells }
  })
  return grid
}

/* ───────── 사유 이력 ───────── */

export function logEdit(
  d: AppState,
  entry: Omit<EditLogEntry, 'id' | 'at'> & { at?: string },
) {
  const row: EditLogEntry = { id: `el${Date.now()}${Math.floor(Math.random() * 1000)}`, at: entry.at ?? nowStamp(), ...entry }
  d.editLog = [row, ...(d.editLog ?? [])].slice(0, 500)
  return row
}

/* ───────── 전자결재 — 작성 → 검토 → 승인 / 반려 ───────── */

export const DEFAULT_LINE = { reviewRoles: ['시설장'], approveRoles: ['대표'] }

export function lineOf(state: AppState) {
  return state.approvalLine ?? DEFAULT_LINE
}

const rolesOf = (s?: Staff) => (s?.roles ?? []).slice()

/**
 * 기안을 올릴 때의 상태 — 검토 단계를 거칠 사람이 작성자 말고 있는지 본다.
 *  · 검토 직책이 없거나, 그 직책이 작성자뿐이면 검토를 건너뛰고 바로 승인 대기로 올린다.
 *    (시설장이 쓰는 문서가 자기 검토를 기다리며 멈춰 있는 일을 막는다)
 */
export function submitStateOf(state: AppState, author: string): { state: ApprovalDoc['state']; note: string } {
  const line = lineOf(state)
  if (!line.reviewRoles.length) return { state: '검토완료', note: '검토 직책 없음 — 바로 승인 요청' }
  const reviewers = state.staff.filter(
    (s) => !s.locked && s.id !== author && rolesOf(s).some((r) => line.reviewRoles.includes(r)),
  )
  if (!reviewers.length)
    return { state: '검토완료', note: `작성자 외 ${rolesText(line.reviewRoles)} 없음 — 바로 승인 요청` }
  return { state: '검토요청', note: `${rolesText(line.reviewRoles)} 검토 요청` }
}

/** 그 직원이 이 문서를 검토할 수 있는가 — 작성자는 자기 서류를 검토하지 못한다 */
export function canReview(state: AppState, doc: ApprovalDoc, staffId: string): boolean {
  if (doc.state !== '검토요청') return false
  if (doc.author === staffId) return false
  const line = lineOf(state)
  if (!line.reviewRoles.length) return false
  const me = state.staff.find((s) => s.id === staffId)
  if (!me || me.locked) return false
  return rolesOf(me).some((r) => line.reviewRoles.includes(r))
}

/** 그 직원이 이 문서를 승인할 수 있는가 — 검토가 끝나야 승인한다 */
export function canApprove(state: AppState, doc: ApprovalDoc, staffId: string): boolean {
  const line = lineOf(state)
  if (!line.approveRoles.length) return false
  const me = state.staff.find((s) => s.id === staffId)
  if (!me || me.locked) return false
  if (!rolesOf(me).some((r) => line.approveRoles.includes(r))) return false
  if (doc.state === '검토완료') return doc.author !== staffId || managersOf(state).length === 1
  if (doc.state === '검토요청') return !line.reviewRoles.length && doc.author !== staffId
  return false
}

/** 승인 직책을 가진 관리자 수 — 한 명뿐이면 자기 승인을 허용하고 그렇게 표시한다 */
export function managersOf(state: AppState): Staff[] {
  const line = lineOf(state)
  return state.staff.filter((s) => !s.locked && rolesOf(s).some((r) => line.approveRoles.includes(r)))
}

/** 검토할 서류 — 나에게 온 것 */
export function reviewQueue(state: AppState, staffId: string): ApprovalDoc[] {
  return (state.approvals ?? []).filter((d) => canReview(state, d, staffId))
}

/** 승인할 서류 — 나에게 온 것 (검토가 끝난 것 + 검토 단계가 없는 것) */
export function approveQueue(state: AppState, staffId: string): ApprovalDoc[] {
  return (state.approvals ?? []).filter((d) => canApprove(state, d, staffId))
}

/** 내가 쓴 서류 가운데 반려된 것 */
export function rejectedMine(state: AppState, staffId: string): ApprovalDoc[] {
  return (state.approvals ?? []).filter((d) => d.author === staffId && d.state === '반려')
}

export function approvalStateTone(s: ApprovalDoc['state']): 'gray' | 'warn' | 'brand' | 'danger' | 'blue' {
  if (s === '승인') return 'brand'
  if (s === '반려') return 'danger'
  if (s === '검토요청') return 'warn'
  if (s === '검토완료') return 'blue'
  return 'gray'
}

export const APPROVAL_STEPS: ApprovalDoc['state'][] = ['작성', '검토요청', '검토완료', '승인']
