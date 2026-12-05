import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { Icon } from '../components/ui'
import { cn } from '../lib/cn'
import { fmtKo, todayISO } from '../lib/date'
import type { EvalPrepItem } from '../data/evalPrep'
import type { ManualItem } from '../data/evalManual'
import type { EvalFormDef } from '../data/evalForms'
import { formOf, primaryFormOf, selfFormOf } from '../data/evalForms'
import type { EvalStatus } from '../lib/evalStatus'
import { nextSubState, subChecksOf, subKey, orgFormTitle, type SubState } from '../lib/evalForms'
import { resolveKickList, type KickState } from '../lib/evalKicks'
import { type EvalKick } from '../data/evalKicks'
import { menuText } from '../data/catalog'
import { CommitteeSignPanel } from './CommitteeSign'
import { EvalCheckList } from './EvalCheckList'
import { GrievanceTriple } from './GrievanceTriple'
import { StaffRightsNotice } from './StaffRightsNotice'
import { DisasterTriple } from './DisasterTriple'
import { FacilitySafety } from './FacilitySafety'
import { MedicalService } from './MedicalService'
import { WeightManage } from './WeightManage'
import { VaccineSummary } from './VaccineSummary'
import { WoundHeal } from './WoundHeal'

/* ────────────────────────────────────────────────────────────
 * 지표 행을 눌렀을 때 그 줄 아래에서 열리는 패널
 *   ① 서류 버튼 바  — [작성]·[수정]·[출력] (맨 위, 큰 솔리드 컬러)
 *   ② 판정 요약 한 줄
 *   ③ 하위 점검(+[저장])  ④ 감점 방지 킥  ⑤ 평가자가 확인하는 것
 *  · 파일 첨부는 [작성]·[수정] 창 맨 위에서 한다(어떤 형식이든).
 *  · 버튼을 먼저 보여 주고 설명은 그 아래에 둔다 — 설명을 건너뛰어도 일이 시작된다.
 * ──────────────────────────────────────────────────────────── */

/* 액션 버튼 색 — 역할마다 하나씩 (케어온 1~3번 화면의 솔리드 버튼 톤) */
type ActTone = 'write' | 'edit' | 'save' | 'print' | 'upload'
const ACT_STYLE: Record<ActTone, string> = {
  write: 'bg-brand-600 hover:bg-brand-700 focus-visible:ring-brand-300',
  edit: 'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-300',
  save: 'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-300',
  print: 'bg-hq-800 hover:bg-hq-900 focus-visible:ring-hq-300',
  upload: 'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-300',
}

function ActBtn({
  tone,
  icon,
  children,
  onClick,
  title,
  small,
  dim,
}: {
  tone: ActTone
  icon?: ReactNode
  children: ReactNode
  onClick: () => void
  title?: string
  small?: boolean
  /** 아직 저장할 것이 없을 때 — 자리는 지키고 눈만 낮춘다 */
  dim?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-bold text-white shadow-sm transition focus:outline-none focus-visible:ring-2',
        small ? 'h-8 px-3 text-[12px]' : 'h-9 min-w-[72px] px-4 text-[13px]',
        ACT_STYLE[tone],
        dim && 'opacity-45 saturate-50',
      )}
    >
      {icon}
      {children}
    </button>
  )
}

const SUB_STYLE: Record<SubState, { chip: string; box: string }> = {
  확인: { chip: 'border-brand-200 bg-brand-50 text-brand-700', box: 'border-brand-600 bg-brand-600 text-white' },
  '해당 없음': { chip: 'border-ink-200 bg-ink-100 text-ink-500', box: 'border-ink-400 bg-ink-300 text-white' },
  미확인: { chip: 'border-ink-200 bg-white text-ink-400', box: 'border-ink-300 bg-white text-transparent' },
}

const KICK_STYLE: Record<KickState, string> = {
  불인정: 'border-danger-300 bg-danger-50 text-danger-700',
  위험: 'border-danger-200 bg-danger-50 text-danger-600',
  주의: 'border-warn-200 bg-warn-50 text-warn-700',
  미확인: 'border-ink-200 bg-ink-50 text-ink-500',
  통과: 'border-brand-200 bg-brand-50 text-brand-700',
}
const KICK_LABEL: Record<KickState, string> = { 불인정: '불인정', 위험: '감점 위험', 주의: '주의', 미확인: '미확인', 통과: '통과' }

/* 지표 패널 안에서 따로 체크하는 묶음 — 1번 운영규정 11개 항목처럼 항목마다 하나씩 */
const CHECK_GROUP: Record<number, { formNo: number; title: string; hint?: string }> = {
  4: { formNo: 915, title: '급여제공지침 등 13개 항목 비치', hint: '지침 10종 + 직원 인권침해 대응·고충처리·야간근무 지침 — 항목마다 따로 확인' },
}

/* 8번 질향상노력 — 하위 점검 줄 오른쪽에 붙는 [작성]/[수정] 서식 (MYBOX 실서식) */
const QI_FORM: Record<string, number> = { '④': 926, '⑤': 927 }

export function EvalItemPanel({
  item,
  st,
  manual,
  onWrite,
  onIssue,
  onJump,
  onLedger,
  onKickGo,
}: {
  item: EvalPrepItem
  st: EvalStatus
  manual: ManualItem
  onWrite: (form: EvalFormDef) => void
  onIssue: (form: EvalFormDef) => void
  onJump: (rid?: string) => void
  onLedger: () => void
  /** 킥의 동선 — 서식 쓰기 또는 연결 화면으로 이동 */
  onKickGo: (kick: EvalKick) => void
}) {
  const { state, update, setFlash } = useStore()

  const sub = subChecksOf(state, manual)
  /* 하위 점검은 고친 뒤 [저장]으로 남긴다 — 조회 중에는 저장본 그대로 보인다 */
  const savedSig = sub.list.map((s) => s.state).join('|')
  const [draft, setDraft] = useState<Record<number, SubState>>(() => Object.fromEntries(sub.list.map((s) => [s.idx, s.state])))
  useEffect(() => {
    setDraft(Object.fromEntries(subChecksOf(state, manual).list.map((s) => [s.idx, s.state])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.no, savedSig])

  const stateOf = (idx: number) => draft[idx] ?? sub.list[idx]?.state ?? '미확인'
  const dirty = sub.list.some((s) => stateOf(s.idx) !== s.state)
  const doneDraft = sub.list.filter((s) => stateOf(s.idx) === '확인').length
  const naDraft = sub.list.filter((s) => stateOf(s.idx) === '해당 없음').length
  const allDraft = sub.total > 0 && doneDraft + naDraft === sub.total

  const kicks = resolveKickList(state, todayISO(), item.no)
  const kickBlocked = kicks.filter((x) => x.state === '위험' || x.state === '불인정').length
  const kickOpen = kicks.filter((x) => x.state === '미확인').length
  /* 5번은 직원이 5-5 자가 문진에서 올린 건강진단 결과통보서(5-self:직N)도 함께 센다 */
  const selfFiles =
    item.no === 5
      ? Object.entries(state.evalAttach ?? {})
          .filter(([k]) => k.startsWith('5-self:'))
          .flatMap(([, v]) => v)
      : []
  const files = [
    ...(state.evalAttach?.[String(item.no)] ?? (state.evalFiles[String(item.no)] ? [state.evalFiles[String(item.no)]] : [])),
    ...selfFiles,
  ]
  const per = st.per
  const missing = per ? state.residents.filter((r) => r.status !== '퇴소' && per[r.id] === false) : []

  const toggle = (idx: number) => setDraft((p) => ({ ...p, [idx]: nextSubState(stateOf(idx)) }))

  const saveSubs = () => {
    const by = state.staff.find((s) => s.id === state.settings.author)?.name ?? state.settings.author
    const at = fmtKo(todayISO())
    update((d) => {
      const map = d.evalSubChecks ?? {}
      sub.list.forEach((s) => {
        const next = stateOf(s.idx)
        if (next === s.state) return
        const k = subKey(item.no, s.idx)
        if (next === '미확인') delete map[k]
        else map[k] = { mark: next, at, by }
      })
      d.evalSubChecks = map
    })
    setFlash(`${manual.subs.length}개 하위 점검을 저장했습니다 — 판정에 바로 반영됩니다.`)
  }

  const resetSubs = () => setDraft(Object.fromEntries(sub.list.map((s) => [s.idx, s.state])))

  const toggleKick = (kick: EvalKick) => {
    const by = state.staff.find((s) => s.id === state.settings.author)?.name ?? state.settings.author
    const at = fmtKo(todayISO())
    update((d) => {
      d.evalKicks = d.evalKicks ?? {}
      /* 누를 때마다 확인 ↔ 해제 두 단계만 — 느낌표(위험)는 따로 보강이 필요할 때만 남긴다 */
      if (d.evalKicks[kick.id]?.state === '확인') delete d.evalKicks[kick.id]
      else d.evalKicks[kick.id] = { state: '확인', at, by }
    })
  }

  const markRisk = (kick: EvalKick) => {
    const by = state.staff.find((s) => s.id === state.settings.author)?.name ?? state.settings.author
    const at = fmtKo(todayISO())
    update((d) => {
      d.evalKicks = d.evalKicks ?? {}
      if (d.evalKicks[kick.id]?.state === '위험') delete d.evalKicks[kick.id]
      else d.evalKicks[kick.id] = { state: '위험', at, by }
    })
  }

  const primary = primaryFormOf(item.no, manual.forms)
  const otherForms = manual.forms.map((n) => n).filter((n) => n !== primary?.form.no)
  const own = selfFormOf(item.no)
  const ledgerLabel = manual.ledger.replace(/\(.*?\)/g, '').trim()

  /* 이 지표에서 주로 쓰는 서류 — 주 서식 + 그 밖의 공단서식 + 자체 서식(중복 제거) */
  const mainForms = useMemo(() => {
    const list: { form: EvalFormDef; main: boolean }[] = []
    if (primary) list.push({ form: primary.form, main: true })
    otherForms.forEach((n) => {
      const fo = formOf(n)
      if (fo && !list.some((x) => x.form.no === fo.no)) list.push({ form: fo, main: false })
    })
    if (own && !list.some((x) => x.form.no === own.no)) list.push({ form: own, main: false })
    return list
  }, [primary?.form.no, own?.no, manual.forms.join(',')])

  /* 이미 쓴 서류가 있으면 [작성] 대신 [수정] */
  const writtenNo = new Set(
    (state.evalFormDocs ?? []).filter((d) => d.itemNo === item.no).map((d) => d.formNo),
  )
  /* 현장·면담 지표는 서류를 보는 지표가 아니다 — 체크박스 목록만 바로 보여 준다.
   * 6번은 고충처리 3요소 카드가 서류·현장 확인을 한곳에서 맡는다(같은 줄이 두 번 보이지 않게). */
  const isField = manual.mode === 'field'
  const docsInCard = item.no === 6
  /* 8·11·12번은 지표마다 서류 카드 대신 전용 3요소/2줄 카드를 쓴다(2026-12-05 사용자 지시)
   *  — 8번은 ①~③·⑥ 전산 확인이라 상단 '서류 작성·출력' 카드를 두지 않는다. */
  const ownCardItem = item.no === 7 || item.no === 8 || item.no === 11 || item.no === 12
  /* 34·35·36·37·40번도 전용 카드가 서류 목록을 대신한다(2026-12-05 지시).
   *  · 34 — 협약서·진료기록부는 보관 확인만, 94만 작성·출력
   *  · 35 — 나열식 서류 버튼을 걷어내고 3-1 확인·급감 조치·특수 체중계만
   *  · 36 — 서류 창 대신 접종률 자동 집계 카드
   *  · 37 — 욕창 치유율 산출표(자동 채움) 카드
   *  · 40 — 공단 유선 조사라 기관 서류가 없다(안내만) */
  const customCardItem = item.no === 34 || item.no === 35 || item.no === 36 || item.no === 37 || item.no === 40
  const hideDocsCard = isField || docsInCard || ownCardItem || customCardItem
  const checkGroup = CHECK_GROUP[item.no]

  return (
    <div className="border-t-2 border-brand-200 bg-ink-50/70 px-2 py-2.5 sm:px-4 sm:py-3">
      {/* ① 서류 버튼 바 — 패널 맨 위. 설명보다 먼저 눈에 들어오게 (현장·면담 지표는 서류 카드 없음) */}
      {!hideDocsCard ? (
      <div className="overflow-hidden rounded-xl border border-ink-300 bg-white shadow-card">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-ink-200 bg-ink-50/80 px-3 py-2">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-brand-600 text-white">
            <Icon.doc className="h-3.5 w-3.5" />
          </span>
          <span className="text-[12.5px] font-extrabold text-ink-800">서류 작성·출력</span>
          <span className="text-[11px] text-ink-500">
            {mainForms.length}종 · {manual.docs}
          </span>
          <span className="ml-auto rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-ink-600 ring-1 ring-ink-200">
            하위 점검 {sub.done + sub.na}/{sub.total}
          </span>
        </div>

        <div className="divide-y divide-ink-100">
          {mainForms.map(({ form }, idx) => (
            <div key={form.no} className="flex flex-wrap items-center gap-x-2 gap-y-2 px-3 py-2">
              <span
                className={cn(
                  'grid h-7 shrink-0 place-items-center rounded-md px-1.5 text-[10.5px] font-extrabold',
                  form.self ? 'bg-ink-100 text-ink-600' : 'bg-hq-50 text-hq-700 ring-1 ring-hq-200',
                )}
                title={`${item.no}번 지표의 ${idx + 1}번째 서류`}
              >
                {item.no}-{idx + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-bold text-ink-900">{orgFormTitle(form, state)}</span>
                <span className="block truncate text-[10.5px] text-ink-400">
                  {form.self ? '자체 서식' : `공단서식 ${form.no}`} · {form.target}
                  {writtenNo.has(form.no) ? ' · 서류함에 있음' : ''}
                </span>
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                {writtenNo.has(form.no) ? (
                  <ActBtn tone="edit" onClick={() => onWrite(form)} title="이미 쓴 서류를 고칩니다">
                    <Icon.pen className="h-4 w-4" /> 수정
                  </ActBtn>
                ) : (
                  <ActBtn tone="write" onClick={() => onWrite(form)} title="이 서류를 새로 씁니다">
                    <Icon.plus className="h-4 w-4" /> 작성
                  </ActBtn>
                )}
                <ActBtn tone="print" onClick={() => onIssue(form)} title="공단서식 양식으로 미리 보고 인쇄합니다">
                  <Icon.print className="h-4 w-4" /> 출력
                </ActBtn>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 bg-ink-50/60 px-3 py-2">
          <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-[3px] text-[11px] font-bold text-ink-600 ring-1 ring-ink-200">
            <Icon.doc className="h-3.5 w-3.5 text-amber-600" /> 파일 첨부 {files.length}건
          </span>
          <span className="text-[11px] text-ink-500">
            {item.no === 5 ? '[작성]·[수정] 창 또는 직원 5-5 자가 문진에서 첨부합니다' : '[작성]·[수정] 창 맨 위에서 첨부합니다'}
          </span>
          <button
            type="button"
            onClick={onLedger}
            title={item.menuKey ? `${menuText(item.menuKey, item.menu)} 화면으로 이동` : '서류함으로 이동'}
            className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-500 hover:text-brand-700"
          >
            <Icon.history className="h-3.5 w-3.5" />
            {ledgerLabel || '서류함'} <Icon.chevron className="h-3 w-3" />
          </button>
        </div>
      </div>
      ) : null}

      {/* 현장·면담 지표의 머리 — 서류 카드 대신 이 한 줄만 */}
      {isField ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-manual-200 bg-manual-50/60 px-3 py-2">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-manual-600 text-white">
            <Icon.check className="h-3.5 w-3.5" />
          </span>
          <span className="text-[12.5px] font-extrabold text-ink-800">현장·면담 확인</span>
          <span className="text-[11px] text-ink-600">{manual.period} · 서류가 아니라 눈으로 보고 물어서 확인하는 지표입니다</span>
          <span className="ml-auto rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-manual-700 ring-1 ring-manual-200">
            확인 {sub.done}/{sub.total}
          </span>
        </div>
      ) : null}

      {/* 운영위원 개인별 서명 등록 — 3번 운영위원회 */}
      {item.no === 3 ? <CommitteeSignPanel /> : null}

      {/* 6번 직원권익향상 — 고충처리 3요소(지침·대장·현장 확인) */}
      {item.no === 6 ? <GrievanceTriple itemNo={item.no} onWrite={onWrite} onIssue={onIssue} onLedger={onLedger} /> : null}

      {/* 7번 직원인권보호 ③ — 1-1-3 직원 인권보호 안내·서약서와 실시간 연동 */}
      {item.no === 7 ? <StaffRightsNotice itemNo={item.no} /> : null}

      {/* 11번 재난상황대응 — 매뉴얼·훈련일지·현장 시연 3요소 */}
      {item.no === 11 ? <DisasterTriple itemNo={item.no} onWrite={onWrite} onIssue={onIssue} /> : null}

      {/* 12번 시설안전 — 12-1 소방 / 12-2 전기·가스 / 12-3 법정점검·부적합 조치 */}
      {item.no === 12 ? <FacilitySafety itemNo={item.no} onWrite={onWrite} onIssue={onIssue} /> : null}

      {/* 34번 간호 및 의료서비스 — 보관 확인(10·65) · 의료적 조치 · 연계기록지(94) */}
      {item.no === 34 ? <MedicalService itemNo={item.no} onWrite={onWrite} onIssue={onIssue} /> : null}

      {/* 35번 체중관리 — 3-1 확인 · 급감 조치 · 특수 체중계 */}
      {item.no === 35 ? <WeightManage /> : null}

      {/* 36번 백신 접종률 — 어르신·직원 접종률 자동 집계 */}
      {item.no === 36 ? <VaccineSummary onWrite={onWrite} /> : null}

      {/* 37번 욕창 회복관리 — 욕창 치유율 산출표(자동 채움) */}
      {item.no === 37 ? <WoundHeal itemNo={item.no} onWrite={onWrite} /> : null}

      {/* 40번 서비스 만족도 유선조사 — 공단이 직접 조사하는 지표라 기관 서류가 없다 */}
      {item.no === 40 ? (
        <div className="overflow-hidden rounded-xl border border-ink-300 bg-white shadow-card" data-nodoc-item="40">
          <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 bg-ink-50/80 px-3 py-2">
            <span className="grid h-5 w-5 place-items-center rounded-md bg-ink-500 text-white">
              <Icon.alert className="h-3.5 w-3.5" />
            </span>
            <span className="text-[12.5px] font-extrabold text-ink-800">기관 서류 없음 — 공단 유선 조사</span>
            <span className="ml-auto rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-ink-600 ring-1 ring-ink-200">{manual.period}</span>
          </div>
          <div className="px-3 py-2.5 text-[11.5px] leading-relaxed text-ink-700">
            공단이 <b>보호자에게 직접 전화</b>해 친절도·청결도·전반 만족도를 묻는 지표입니다. 기관이 작성·출력하거나 보관할 서류는 없습니다.
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-ink-500">
              <span className="rounded bg-ink-100 px-1.5 py-[1px] font-bold text-ink-600">평가위원이 보는 것</span>
              <span>평소 보호자 상담·안내(1-4 상담일지)와 정보 게시(7-8)가 유선 응답에 그대로 나타납니다.</span>
            </div>
          </div>
        </div>
      ) : null}

      {/* ② 판정 요약 */}
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-[11.5px]">
        <Icon.alert className="mt-[2px] h-3.5 w-3.5 shrink-0 text-ink-400" />
        <span className="min-w-0 flex-1 basis-[calc(100%-1.5rem)] break-keep font-semibold text-ink-700 sm:basis-0">{st.note}</span>
        {st.due && st.verdict !== '충족' ? (
          <span className="num rounded bg-warn-50 px-1.5 py-[1px] text-[10.5px] font-bold text-warn-700 ring-1 ring-warn-200">
            다음 기한 {fmtKo(st.due)}
          </span>
        ) : null}
        <span className="rounded bg-ink-100 px-1.5 py-[1px] text-[10.5px] font-bold text-ink-600">{manual.period}</span>
      </div>

      {/* ②-1 미완료 어르신 */}
      {per ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-0.5">
          {missing.length ? (
            <>
              <span className="text-[11px] font-bold text-danger-600">미완료 {missing.length}명</span>
              {missing.slice(0, 8).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onJump(r.id)}
                  title={`${r.name} · ${item.title} 기록 화면으로 이동`}
                  className="rounded-lg border border-danger-200 bg-danger-50 px-2 py-[2px] text-[11px] font-bold text-danger-700 transition hover:bg-danger-100"
                >
                  {r.name} · {item.title} <Icon.chevron className="inline h-3 w-3 align-[-1px]" />
                </button>
              ))}
              {missing.length > 8 ? (
                <button onClick={() => onJump()} className="rounded-lg border border-ink-200 bg-white px-2 py-[2px] text-[11px] font-bold text-ink-500">
                  외 {missing.length - 8}명 →
                </button>
              ) : null}
            </>
          ) : (
            <span className="text-[11px] font-semibold text-brand-700">대상 어르신 모두 완료</span>
          )}
        </div>
      ) : null}

      {/* ③ 하위 점검 — 고치고 [저장]. 현장·면담 지표는 여기가 곧 체크리스트다 */}
      <div className="mt-2 overflow-hidden rounded-xl border border-ink-300 bg-white shadow-card">
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 bg-ink-50/80 px-3 py-2">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-brand-50 text-brand-700">
            <Icon.check className="h-3.5 w-3.5" />
          </span>
          <span className="text-[12.5px] font-extrabold text-ink-800">{isField ? '현장·면담에서 확인할 세부사항' : '하위 점검'}</span>
          <span className="text-[11px] text-ink-500">누르면 확인(녹색) — 다시 누르면 해제</span>
          <span className="rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-ink-600 ring-1 ring-ink-200">
            {doneDraft + naDraft}/{sub.total}
          </span>
          {dirty ? (
            <span className="rounded bg-warn-50 px-1.5 py-[1px] text-[10.5px] font-bold text-warn-700 ring-1 ring-warn-200">저장 안 됨</span>
          ) : null}
          <div className="ml-auto flex items-center gap-1.5">
            {dirty ? (
              <button type="button" onClick={resetSubs} className="h-8 rounded-lg border border-ink-300 bg-white px-2.5 text-[11.5px] font-bold text-ink-600 hover:bg-ink-50">
                되돌리기
              </button>
            ) : null}
            <ActBtn tone="save" small onClick={saveSubs} title="점검 결과를 저장합니다" dim={!dirty}>
              <Icon.save className="h-3.5 w-3.5" /> 저장
            </ActBtn>
          </div>
        </div>
        <div className="divide-y divide-ink-100">
          {sub.list.map((s, i) => {
            const now = stateOf(i)
            /* 8번 ④·⑤ — 그 줄 오른쪽에 바로 [작성]/[수정] (MYBOX 실서식: 인권지킴이·친환경 ESG) */
            const qiNo = item.no === 8 ? QI_FORM[s.m] : undefined
            const qiForm = qiNo ? formOf(qiNo) : undefined
            const qiLatest = qiNo ? (state.evalFormDocs ?? []).filter((d) => d.formNo === qiNo).sort((a, b) => b.at.localeCompare(a.at))[0] : undefined
            const check = (
              <button
                type="button"
                onClick={() => toggle(i)}
                title="누르면 확인(녹색) — 다시 누르면 해제"
                className={cn('flex min-w-0 flex-1 items-start gap-2.5 px-3 py-2 text-left transition hover:bg-brand-50/40', qiForm && 'pr-1')}
              >
                <span className={cn('mt-[1px] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border text-[11px] font-bold', SUB_STYLE[now].box)}>
                  {now === '확인' ? '✓' : now === '해당 없음' ? '–' : ''}
                </span>
                <span className="num mt-[1px] w-4 shrink-0 text-[11.5px] font-bold text-ink-400">{s.m}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block break-keep text-[12px] leading-relaxed', now === '확인' ? 'text-ink-800' : 'text-ink-600')}>{s.t}</span>
                  {qiForm ? (
                    <span className={cn('mt-[2px] block text-[10px] font-semibold', qiLatest ? 'text-brand-700' : 'text-ink-400')}>
                      {qiLatest ? `최근 기록 ${qiLatest.at.slice(0, 10).replace(/-/g, '.')} · ${qiLatest.author}` : '아직 기록 없음 — 오른쪽 [작성]으로 계획·결과를 남기세요'}
                    </span>
                  ) : null}
                </span>
                <span className={cn('shrink-0 rounded-md border px-1.5 py-[1px] text-[10px] font-bold', SUB_STYLE[now].chip)}>{now}</span>
              </button>
            )
            if (!qiForm) {
              return <div key={i}>{check}</div>
            }
            return (
              <div key={i} className="flex items-stretch" data-qi-row={s.m}>
                {check}
                <span className="flex shrink-0 items-center gap-1 pr-3">
                  <ActBtn
                    tone={qiLatest ? 'edit' : 'write'}
                    onClick={() => onWrite(qiForm)}
                    title={qiLatest ? `${qiForm.title} — 지난 기록을 고칩니다` : `${qiForm.title} — 새로 작성합니다`}
                  >
                    {qiLatest ? '수정' : '작성'}
                  </ActBtn>
                </span>
              </div>
            )
          })}
        </div>
        {item.no === 8 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 bg-amber-50/40 px-3 py-1 text-[10.5px] text-ink-500">
            <span className="rounded bg-white px-1.5 py-[1px] font-bold text-ink-600 ring-1 ring-ink-200">증빙 첨부 {files.length}건</span>
            <span>영수증·증빙사진은 ④·⑤ [작성] 창 맨 위 파일 첨부로 올립니다</span>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-ink-100 bg-ink-50/50 px-3 py-1.5 text-[10.5px] text-ink-500">
          {allDraft ? (
            <span className={kickBlocked ? 'font-bold text-danger-600' : 'font-bold text-brand-700'}>
              {kickBlocked ? `모두 확인했지만 감점 방지 킥 ${kickBlocked}건이 남아 충족이 아닙니다.` : '모두 확인 — [저장]을 누르면 이 지표가 충족으로 올라갑니다.'}
            </span>
          ) : (
            <span>
              {sub.total - doneDraft - naDraft}개 남으면 이 지표는 <b className="text-ink-600">자체 확인 완료</b>로 바뀝니다.
            </span>
          )}
        </div>
      </div>

      {/* ③-1 서식 체크 칸을 항목마다 따로 — 급여제공지침 13개 / 고충처리 비치·운영 */}
      {checkGroup ? <EvalCheckList itemNo={item.no} formNo={checkGroup.formNo} title={checkGroup.title} hint={checkGroup.hint} /> : null}

      {/* ④ 감점 방지 킥 */}
      {kicks.length ? (
        <div className="mt-2 overflow-hidden rounded-xl border border-warn-200 bg-white shadow-card">
          <div className="flex flex-wrap items-center gap-2 border-b border-warn-100 bg-warn-50/70 px-3 py-2">
            <span className="grid h-5 w-5 place-items-center rounded-md bg-warn-500 text-white">
              <Icon.alert className="h-3.5 w-3.5" />
            </span>
            <span className="text-[12.5px] font-extrabold text-ink-800">감점 방지 킥</span>
            {kickBlocked ? (
              <span className="rounded bg-danger-50 px-1.5 py-[1px] text-[10px] font-bold text-danger-700 ring-1 ring-danger-200">충족 차단 {kickBlocked}</span>
            ) : null}
            {kickOpen ? <span className="rounded bg-white px-1.5 py-[1px] text-[10px] font-bold text-ink-500 ring-1 ring-ink-200">미확인 {kickOpen}</span> : null}
            <span className="ml-auto hidden text-[10px] text-ink-500 sm:inline">평가위원이 실제로 지적하는 감점 함정</span>
          </div>
          <div className="divide-y divide-ink-100">
            {kicks.map(({ kick, state: ks, reason }) => (
              <div
                key={kick.id}
                className={cn('flex flex-wrap items-start gap-x-2 gap-y-1 px-3 py-1.5', ks === '위험' || ks === '불인정' ? 'bg-danger-50/30' : ks === '주의' ? 'bg-warn-50/30' : 'bg-white')}
              >
                <button
                  type="button"
                  onClick={() => (kick.kind === 'auto' ? onKickGo(kick) : toggleKick(kick))}
                  title={kick.kind === 'auto' ? '자동 판정 — 기록을 고치면 다시 계산합니다. 눌러서 해당 칸으로 이동' : kick.basis ?? kick.reason}
                  className={cn('mt-[1px] shrink-0 rounded border px-1.5 py-[1px] text-[9.5px] font-bold', KICK_STYLE[ks])}
                >
                  {KICK_LABEL[ks]}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-semibold text-ink-800">
                    {kick.label}
                    <span className="ml-1 text-[9.5px] font-bold text-ink-400">{kick.kind === 'auto' ? '자동 판정' : kick.kind === 'field' ? '직접 확인' : '서식 칸'}</span>
                  </div>
                  {reason ? <div className="break-keep text-[10.5px] font-medium text-danger-700">{reason}</div> : null}
                  {!reason && ks === '미확인' ? <div className="text-[10px] text-ink-400">눌러서 확인하면 녹색 체크로 남습니다 — 다시 누르면 해제.</div> : null}
                </div>
                {kick.kind !== 'auto' ? (
                  <button
                    type="button"
                    onClick={() => markRisk(kick)}
                    title="아직 보강이 필요할 때만 남기는 작은 표시"
                    className={cn(
                      'shrink-0 rounded px-1 py-[1px] text-[9.5px] font-bold underline-offset-2 hover:underline',
                      ks === '위험' ? 'text-danger-600' : 'text-ink-400',
                    )}
                  >
                    {ks === '위험' ? '보강 표시 해제' : '보강 필요'}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onKickGo(kick)}
                  className="shrink-0 rounded border border-ink-200 bg-white px-1.5 py-[1px] text-[10px] font-bold text-ink-600 hover:border-brand-300 hover:text-brand-700"
                >
                  칸으로 <Icon.chevron className="inline h-2.5 w-2.5" />
                </button>
                <span className={cn('shrink-0 rounded px-1 py-[1px] text-[9px] font-bold', kick.severity === '불인정' ? 'bg-danger-100 text-danger-700' : kick.severity === '감점' ? 'bg-warn-100 text-warn-700' : 'bg-ink-100 text-ink-500')}>
                  {kick.severity}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* ⑤ 평가자가 확인하는 것 — 매뉴얼 원문 (현장·면담 지표는 위 체크리스트가 같은 내용이라 생략) */}
      {!isField ? (
      <div className="mt-2 overflow-hidden rounded-xl border border-ink-200 bg-white">
        <div className="border-b border-ink-100 bg-ink-50/60 px-3 py-1.5 text-[11.5px] font-extrabold text-ink-700">평가자가 확인하는 것</div>
        <div className="px-3 py-2 text-[11.5px] leading-relaxed text-ink-700">
          {manual.lead ? <b className="text-ink-900">{manual.lead} </b> : null}
          {manual.subs.map((s) => (
            <span key={s.m}>
              <b className="text-brand-700">{s.m}</b> {s.t}{' '}
            </span>
          ))}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-ink-100 pt-1.5 text-[10.5px] text-ink-500">
            <span className="font-bold text-ink-600">서류</span>
            <span>{manual.docs}</span>
            {manual.ambiguous ? (
              <span className="rounded bg-manual-100 px-1.5 py-[1px] text-[10px] font-bold text-manual-700" title={manual.ambiguous}>
                해석 주의
              </span>
            ) : null}
            <span className="text-ink-300">·</span>
            <span>{manual.ledger}</span>
          </div>
          {manual.tip ? (
            <div className="mt-1.5 rounded-lg border border-manual-200 bg-manual-50 px-2 py-1 text-[10.5px] leading-relaxed text-manual-800">
              {manual.tip}
            </div>
          ) : null}
        </div>
      </div>
      ) : null}

    </div>
  )
}
