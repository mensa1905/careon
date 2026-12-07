import type { AppState } from './types'
import type { AutoKey, EvalFormDef, FormField } from '../data/evalForms'
import type { ManualItem, ManualSub } from '../data/evalManual'
import { fmtKo, todayISO } from './date'

/* ────────────────────────────────────────────────────────────
 * 평가 준비 — 하위 점검(①②③) 상태와 공단서식 자동 채움
 *  · 하위 점검: 누를 때마다 확인 ↔ 미확인 두 단계만 돈다(2026-12-05 단순화).
 *    예전 저장본의 '해당 없음' 표시는 그대로 읽어 센다.
 *  · 공단서식: 앱 기록으로 채울 수 있는 칸(auto)과 손으로 쓰는 칸을 나눈다.
 * ──────────────────────────────────────────────────────────── */

export type SubState = '미확인' | '확인' | '해당 없음'

export const subKey = (no: number, idx: number) => `${no}:${idx}`

export function subStateOf(state: AppState, no: number, idx: number): SubState {
  const v = state.evalSubChecks?.[subKey(no, idx)]
  if (!v) return '미확인'
  return v.mark ?? '확인'
}

export function subChecksOf(state: AppState, item: ManualItem) {
  const list = item.subs.map((s: ManualSub, i: number) => ({
    ...s,
    idx: i,
    state: subStateOf(state, item.no, i),
    at: state.evalSubChecks?.[subKey(item.no, i)]?.at,
  }))
  const done = list.filter((s) => s.state === '확인').length
  const na = list.filter((s) => s.state === '해당 없음').length
  return { list, done, na, total: list.length, all: list.length > 0 && done + na === list.length }
}

/** 다음 상태 — 누를 때마다 확인 ↔ 미확인 (녹색 체크가 생기고, 다시 누르면 사라진다) */
export const nextSubState = (s: SubState): SubState => (s === '확인' ? '미확인' : '확인')

/* ───────────── [결과 보기] 서식 — 901/902 표준 모델 ─────────────
 *  2026-12-07 사용자 지시 — "보고서를 여기에서 작성하는 게 되게 비효율적이야. 파일을 첨부하고,
 *  그것이 저장되고, 그리고 나면 [결과 보기]로 볼 수 있게끔. 그걸로 샘플링하고, 밑에 있는
 *  필수 사항이나 감점 방지, 이렇게 해서 놓는 걸로. 나머지 모든 것들을 그렇게 바꿉시다."
 *
 *  → 평가 서류 1~40번 지표에 붙은 서식은 모두 이 표준 모델로 간다.
 *     ① [수정] 창 = 계획·결과·보고서 3단 파일 첨부 + 매뉴얼 확인 사항 + 감점 방지
 *     ② [저장]    = 서류함에 보관
 *     ③ [결과 보기] = 첨부 미리보기(계획 → 결과 → 보고서) + 확인 사항 + 감점 방지 → 인쇄
 *  · 긴 본문·표를 앱에서 다시 타이핑하지 않는다. 회의록·계획서·일지 원본은 파일로 올린다.
 *  · 예외는 셋뿐 — 원본 점검표·조사표를 눌러 채우는 930·932·49 (EvalFormDef.keepFields).
 *    이 셋은 표 입력과 [출력]을 그대로 두고 [결과 보기]도 함께 준다. */
export function isResultForm(form: EvalFormDef): boolean {
  return !form.keepFields
}

/* ───────────── 공단서식 자동 채움 ───────────── */

export interface FormCtx {
  state: AppState
  form: EvalFormDef
  /** 기간 (YYYY-MM 또는 시작~끝) */
  period: string
  /** 어르신별 서식이면 그 어르신 */
  rid?: string
}

const monthText = (m: string) => {
  const [y, mm] = m.split('-')
  return y && mm ? `${y}년 ${Number(mm)}월` : m
}

export function autoValue(key: AutoKey, c: FormCtx): string {
  const s = c.state
  const r = c.rid ? s.residents.find((x) => x.id === c.rid) : undefined
  const org = s.orgs?.find((o) => o.id === s.activeOrg)
  switch (key) {
    case 'orgName':
      return s.orgInfo?.name ?? org?.name ?? '아름다운요양원'
    case 'orgCode':
      return org?.code ?? s.orgInfo?.orgNo ?? ''
    case 'author':
      return s.staff.find((x) => x.id === s.settings.author)?.name ?? s.orgInfo?.director ?? s.settings.author
    case 'today':
      return fmtKo(todayISO())
    case 'month':
      return monthText(c.period)
    case 'year':
      return c.period.slice(0, 4)
    case 'term':
      return c.period
    case 'residentName':
      return r?.name ?? ''
    case 'residentBirth':
      return r?.birth ?? ''
    case 'residentGrade':
      return r?.grade ?? ''
    case 'residentCert':
      return r?.certNo ?? ''
    case 'residentRoom':
      return r?.room ?? ''
    case 'residentAdmit':
      return r?.admitDate ? fmtKo(r.admitDate) : ''
    case 'guardian':
      return r ? `${r.guardian.name}(${r.guardian.relation})` : ''
    case 'staffNames':
      return s.staff.map((x) => x.name).join(', ')
    case 'staffCount':
      return `${s.staff.length}명`
    case 'residentCount':
      return `${s.residents.filter((x) => x.status !== '퇴소').length}명`
    case 'representative':
      return s.orgInfo?.ceo ?? ''
    default:
      return ''
  }
}

/** 서식의 칸 초기값 — 앱 기록으로 채우는 칸은 자동, 나머지는 저장해 둔 손글씨 */
export function initialValues(
  c: FormCtx,
  saved?: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of c.form.fields) {
    let auto = f.auto ? autoValue(f.auto, c) : ''
    /* 오늘 날짜 칸은 글자('12. 5.(토)')가 아니라 ISO 날짜로 채운다 — 판정·집계가 이 값을 읽는다 */
    if (f.kind === 'date' && f.auto === 'today') auto = todayISO()
    /* 날짜 칸에는 '2026년 12월' 같은 글자가 아니라 날짜(YYYY-MM-DD)가 들어가야 달력에 보인다 */
    if (f.kind === 'date' && auto) {
      const m = auto.match(/^(\d{4})년\s*(\d{1,2})월$/)
      if (m) auto = `${m[1]}-${m[2].padStart(2, '0')}-01`
      else if (/^\d{4}$/.test(auto)) auto = `${auto}-01-01`
      else {
        const dots = auto.match(/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/)
        if (dots) auto = `${dots[1]}-${dots[2].padStart(2, '0')}-${dots[3].padStart(2, '0')}`
      }
    }
    const hand = saved?.[f.key]
    out[f.key] = hand !== undefined && hand !== '' ? hand : auto
  }
  return out
}

/** 손으로 쓰는 칸 — '그때만 쓰는 칸' */
export const handFields = (form: EvalFormDef): FormField[] => form.fields.filter((f) => !f.auto)
/** 앱 기록에서 자동으로 채워지는 칸 — '서류함에서 쓰는 칸' */
export const autoFields = (form: EvalFormDef): FormField[] => form.fields.filter((f) => !!f.auto)

export const formPeriodKey = (c: FormCtx) => `${c.form.no}|${c.period}|${c.rid ?? 'org'}`

export function fillKey(formNo: number, period: string, rid?: string) {
  return `${formNo}|${period}|${rid ?? 'org'}`
}

/** 지금 기관명 — 서식 제목의 '○○요양시설' 자리에 넣는다 */
export function orgNameOf(state: AppState): string {
  const active = state.orgs?.find((o) => o.id === state.activeOrg)?.name
  return active?.trim() || state.orgInfo?.name?.trim() || '아름다운요양원'
}

/** 서식 제목의 자리표시자(○○요양시설)를 지금 기관명으로 바꾼다 */
export function orgFormTitle(form: EvalFormDef, state: AppState): string {
  return form.title.replace(/○{2}\s*요양시설/g, orgNameOf(state))
}

/** 서식 한 줄 이름 — 버튼에 쓰는 '공단서식 8 아름다운요양원 운영위원회 …' */
export function formButtonLabel(form: EvalFormDef, state?: AppState): string {
  const title = state ? orgFormTitle(form, state) : form.title
  if (form.self) return title
  return `공단서식 ${form.no} ${title}`
}

/** 서식의 기간 표기 — 서식마다 필요한 기간이 다르다 */
export function periodLabel(form: EvalFormDef): string {
  switch (form.period) {
    case 'month':
      return '기간 (달)'
    case 'range':
      return '기간 (시작 달 ~ 끝 달)'
    case 'year':
      return '기간 (연도)'
    default:
      return '기간'
  }
}

export function defaultPeriod(form: EvalFormDef, today = todayISO()): string {
  const m = today.slice(0, 7)
  return form.period === 'year' ? today.slice(0, 4) : m
}

/** 대상 어르신 — 어르신별 서식에서 고른다 */
export const formTargetRid = (c: { rid?: string }) => c.rid
