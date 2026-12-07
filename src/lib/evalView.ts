import type { AppState } from './types'
import { activeOrgOf } from './orgs'

/* ────────────────────────────────────────────────────────────
 * 10-11 평가 열람 모드 — 대표(원장)가 켜 둔 '공단 평가자용' 화면
 *
 *  · 인증 세션(state.session)과 분리된 독립 열람 세션이다.
 *    → 대표가 로그아웃해도, 다른 기기에서 다시 로그인해도 이 화면은 그대로 남는다.
 *  · 열람 시간은 그날 18:00까지. 시간이 지나면 저절로 닫힌다.
 *  · 열람 세션은 브라우저 저장소(localStorage)의 별도 키에 둔다.
 *    (시제품은 자료 자체가 브라우저에만 있어 다른 기기에서는 그 기기의 자료가 보인다)
 * ──────────────────────────────────────────────────────────── */

/** 평가 대상 기간 */
export interface EvalTerm {
  from: string
  to: string
}

/** 고정 평가 기간 — 사용자 지시로 2026-01-01 ~ 2027-12-31 로 고정한다 */
export const FIXED_EVAL_TERM: EvalTerm = { from: '2026-01-01', to: '2027-12-31' }
export const DEFAULT_EVAL_TERM: EvalTerm = FIXED_EVAL_TERM

/** 어느 저장본을 열어도 평가 기간은 고정값을 쓴다(과거·다른 기간 선택 없음) */
export function evalTermOf(_state?: AppState): EvalTerm {
  return FIXED_EVAL_TERM
}

export const termText = (t: EvalTerm) => `${t.from.replace(/-/g, '.')} ~ ${t.to.replace(/-/g, '.')}`

/** 3년 기간 — 시작 연도만 주면 그해 1월 1일 ~ 3년 뒤 12월 31일 */
export const termOfYears = (startYear: number): EvalTerm => ({
  from: `${startYear}-01-01`,
  to: `${startYear + 2}-12-31`,
})

/** 기간 안에 든 날짜인가 */
export function inTerm(date: string | undefined, t: EvalTerm): boolean {
  return !!date && date >= t.from && date <= t.to
}

/* ───────── 열람 세션 ───────── */

const KEY = 'areumdaun-care-evalview-v1'
/** 세션과 화면이 바뀌었음을 앱에 알리는 이벤트 */
export const EVAL_VIEW_EVENT = 'areumdaun-evalview'

export interface EvalViewSession {
  /** 열람 세션 번호 — #eval-view/<id> */
  id: string
  orgId: string
  orgName: string
  from: string
  to: string
  /** 시작한 대표(원장) 이름 */
  startedBy: string
  startedAt: string
  /** 열람 마감 — 'YYYY-MM-DD HH:mm' (그날 18:00) */
  until: string
  /** 시작과 함께 로그아웃했는지 */
  autoLogout: boolean
}

const emit = () => {
  try {
    window.dispatchEvent(new Event(EVAL_VIEW_EVENT))
  } catch {
    /* window 없는 환경은 없다 */
  }
}

/** 그날 18:00 — 이미 18시가 지났으면 다음 날 18:00 */
export function evalViewEndOfDay(now = new Date()): Date {
  const end = new Date(now)
  end.setHours(18, 0, 0, 0)
  if (now.getTime() >= end.getTime()) end.setDate(end.getDate() + 1)
  return end
}

/** '12월 2일 18:00' — 시작 창 안내용 */
export function evalViewUntilLabel(now = new Date()): string {
  const d = evalViewEndOfDay(now)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 18:00`
}

const stamp = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(
    d.getHours(),
  ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

/** 지금 살아 있는 열람 세션 — 마감이 지났으면 지우고 null */
export function readEvalView(now = new Date()): EvalViewSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as EvalViewSession
    if (!s?.id || !s?.until) return null
    if (new Date(s.until.replace(' ', 'T')).getTime() <= now.getTime()) {
      localStorage.removeItem(KEY)
      return null
    }
    return s
  } catch {
    return null
  }
}

/** 이 브라우저에 남은 마감이 지난 세션까지 포함해 읽는다 — 만료 안내용 */
export function readEvalViewRaw(): EvalViewSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as EvalViewSession
    return s?.id ? s : null
  } catch {
    return null
  }
}

export function startEvalView(state: AppState, startedBy: string, autoLogout: boolean): EvalViewSession {
  const t = evalTermOf(state)
  const now = new Date()
  const s: EvalViewSession = {
    id: Math.random().toString(36).slice(2, 10),
    orgId: state.activeOrg ?? '',
    orgName: activeOrgOf(state)?.name ?? '아름다운요양원',
    from: t.from,
    to: t.to,
    startedBy,
    startedAt: stamp(now),
    until: stamp(evalViewEndOfDay(now)),
    autoLogout,
  }
  localStorage.setItem(KEY, JSON.stringify(s))
  emit()
  return s
}

export function finishEvalView() {
  localStorage.removeItem(KEY)
  emit()
}

/** 남은 시간 문구 — '2시간 15분 남음' */
export function remainingText(until: string, now = new Date()): string {
  const end = new Date(until.replace(' ', 'T')).getTime()
  const mins = Math.max(0, Math.round((end - now.getTime()) / 60000))
  if (mins <= 0) return '열람 시간이 끝났습니다'
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return h ? `${h}시간 ${m}분 남음` : `${m}분 남음`
}

export const evalViewHash = (id: string) => `#eval-view/${id}`

/** 주소에 열람 모드로 들어왔는가 — '#eval-view' 또는 '#eval-view/<id>' */
export function evalViewHashOn(): boolean {
  return /^#eval-view(\/|$)/.test(window.location.hash)
}

/* ── 좌측 사이드바 [공단 평가자 열람 모드] → 평가 서류 화면에서 시작 창 열기 ──
 *  2026-12-07 사용자 지시 — 아래로 스크롤해야 보이던 열람 모드 단추를 사이드바 하단
 *  「고객지원 · 본사 문의」 바로 위로 올린다. 누르면 평가 서류 화면으로 넘기며
 *  그 화면의 열람 모드 시작 창을 그대로 연다. */
const VIEW_START_KEY = 'careon-eval-view-start'

export function requestEvalViewStart() {
  try {
    sessionStorage.setItem(VIEW_START_KEY, '1')
  } catch {
    /* 저장소를 못 쓰면 창은 열리지 않지만 화면 이동은 그대로 */
  }
}

export function takeEvalViewStart(): boolean {
  try {
    const v = sessionStorage.getItem(VIEW_START_KEY)
    if (v) sessionStorage.removeItem(VIEW_START_KEY)
    return !!v
  } catch {
    return false
  }
}
