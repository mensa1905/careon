import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { Badge, Btn, Card, Icon, Inp, Modal } from '../components/ui'
import { type EvalPrepItem, type EvalArea } from '../data/evalPrep'
import { EVAL_SETS, SET_ORDER, EVAL_SOURCE_NOTE, setSummary } from '../data/evalSets'
import { computeEvalStatus, summarize, activeEvalSet, orgFacilityTypes, matrixItemsOf, type EvalStatus, type Verdict } from '../lib/evalStatus'
import { EvalBadge, STATUS_LABEL, STATUS_STYLE, STATUS_DOT } from '../components/EvalBadge'
import { fmtKo, fmtKoFull, nowStamp, todayISO } from '../lib/date'
import { PrintPage, PrintSection, PrintTable } from '../components/PrintDocs'
import { cn } from '../lib/cn'
import { PageHead } from '../components/PageHead'
import { DocPreviewModal, type PreviewDoc } from '../components/DocPreview'
import { evidenceDocsFor } from '../lib/evidenceDocs'
import { EvalRegisterModal } from '../components/EvalRegisterModal'
import { EVAL_VIEW_EVENT, evalTermOf, evalViewHash, evalViewUntilLabel, startEvalView, termOfYears, termText, type EvalTerm } from '../lib/evalView'
import { hasRole, meOf } from '../lib/permissions'

type Filter = 'short' | 'field' | 'all'
type View = 'manual' | 'list' | 'matrix'

const BAR_FILL: Record<Verdict, string> = {
  충족: 'bg-brand-500',
  부족: 'bg-danger-400',
  주의: 'bg-warn-400',
  '진행 중': 'bg-manual-400',
  '현장 확인': 'bg-ink-300',
}

const TONE: Record<Verdict, 'brand' | 'danger' | 'warn' | 'gray'> = {
  충족: 'brand',
  부족: 'danger',
  주의: 'warn',
  '진행 중': 'gray',
  '현장 확인': 'gray',
}

/* ───────── 상태 표시 ───────── */
function StatusPill({ st }: { st: EvalStatus }) {
  if (st.verdict === '충족')
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-bold text-brand-700">
        <Icon.check className="h-3.5 w-3.5" />
        충족
      </span>
    )
  if (st.verdict === '부족')
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-danger-50 px-2 py-[2px] text-[11.5px] font-bold text-danger-600">
        <span className="h-1.5 w-1.5 rounded-full bg-danger-500" />
        부족 {st.count}
      </span>
    )
  if (st.verdict === '주의')
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-warn-50 px-2 py-[2px] text-[11.5px] font-bold text-warn-600">
        <span className="h-1.5 w-1.5 rounded-full bg-warn-500" />
        주의 {st.count}
      </span>
    )
  return <span className="text-[11.5px] font-semibold text-ink-400">{st.verdict}</span>
}

function AreaChip({ area }: { area: string }) {
  return <span className="rounded-md bg-ink-100 px-1.5 py-[1px] text-[10.5px] font-bold text-ink-500">{area}</span>
}

/* ───────── 카드 행동 버튼 — 실제 일하는 순서 3단계로 고정 ─────────
 *  ① 작성 · 평가 자료 등록 → ② 자가 점검 → ③ 미리보기 · 출력
 *  화면 열기·증빙 올리기·기록 남기기는 ① 안으로 합쳤다.
 */
function StepActions({
  check,
  onRegister,
  onCheck,
  onPreview,
  extra,
}: {
  check?: { date: string; verdict: string }
  onRegister: () => void
  onCheck: () => void
  onPreview: () => void
  extra?: ReactNode
}) {
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-0.5 rounded-xl border border-manual-200 bg-white p-1.5">
      <Btn size="xs" variant="primary" onClick={onRegister} className="!px-1.5" title="기록 남기기 · 기존 내용 수정 · 파일 첨부를 한 창에서">
        <span className="num grid h-4 w-4 place-items-center rounded-full bg-white/25 text-[9.5px] font-extrabold">1</span>
        작성 · 평가 자료 등록
      </Btn>
      <Icon.chevron className="h-3 w-3 shrink-0 text-manual-300" />
      <Btn
        size="xs"
        onClick={onCheck}
        title={check ? `자가 점검 완료 — ${check.date} · ${check.verdict}` : '기록을 채운 뒤 스스로 점검합니다'}
        className={cn('!px-1.5', check && '!border-brand-300 !bg-brand-50 !text-brand-800')}
      >
        <span className="num grid h-4 w-4 place-items-center rounded-full bg-ink-100 text-[9.5px] font-extrabold text-ink-600">2</span>
        자가 점검{check ? ' 완료' : ''}
      </Btn>
      <Icon.chevron className="h-3 w-3 shrink-0 text-manual-300" />
      <Btn size="xs" onClick={onPreview} className="!px-1.5" title="맨 마지막에 공단 제출용으로 확인·출력합니다">
        <span className="num grid h-4 w-4 place-items-center rounded-full bg-ink-100 text-[9.5px] font-extrabold text-ink-600">3</span>
        미리보기 · 출력
      </Btn>
      {extra}
    </div>
  )
}

/* ───────── 지표별 진행 상황 — 진행률 바 + 미완료 대상(클릭 이동) ───────── */
function EvalProgress({ item, st }: { item: EvalPrepItem; st: EvalStatus }) {
  const { state, go, setRid, setFlash } = useStore()
  const jumpTo = (rid?: string) => {
    if (rid) setRid(rid)
    if (item.menuKey) go(item.menuKey)
    else setFlash('이 지표는 해당 화면이 없어 보관함 증빙으로 확인합니다.')
  }
  const ids = st.per ? state.residents.filter((r) => st.per?.[r.id] !== undefined).map((r) => r.id) : []
  const missIds = ids.filter((id) => !st.per?.[id])
  const doneN = st.done ?? ids.filter((id) => st.per?.[id]).length
  const needN = st.need ?? ids.length
  const pct = needN > 0 ? Math.min(100, Math.round((doneN / needN) * 100)) : st.verdict === '현장 확인' ? 100 : 0
  return (
    <div className="px-3 pb-2.5">
      <div className="flex items-center gap-2">
        <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-manual-100">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              st.verdict === '충족' ? 'bg-brand-500' : st.verdict === '부족' ? 'bg-danger-400' : st.verdict === '주의' ? 'bg-warn-400' : 'bg-manual-400',
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className={cn('shrink-0 text-[10.5px] font-bold text-manual-700', !st.per && 'num')}>
          {st.verdict === '현장 확인'
            ? st.checked
              ? '자가 점검 완료'
              : '자가 점검 전'
            : st.per
              ? `${needN}명 중 ${doneN}명 완료 · ${pct}%`
              : needN
                ? `${doneN}/${needN}건 · ${pct}%`
                : '—'}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {st.per ? (
          missIds.length ? (
            <>
              <span className="text-[10.5px] font-bold text-danger-600">미완료 {missIds.length}명</span>
              {missIds.map((id) => {
                const r = state.residents.find((x) => x.id === id)
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => jumpTo(id)}
                    title={`${id} ${item.menu} 화면으로 이동`}
                    className="rounded border border-danger-200 bg-danger-50 px-1.5 py-[1px] text-[10.5px] font-bold text-danger-700 transition hover:bg-danger-100"
                  >
                    {r?.name ?? id} →
                  </button>
                )
              })}
            </>
          ) : (
            <span className="text-[10.5px] font-semibold text-brand-700">대상 {ids.length}명 모두 완료</span>
          )
        ) : st.count ? (
          <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-ink-500" title={st.note}>
            남은 것 {st.count}건 · {st.note}
          </span>
        ) : (
          <span className="min-w-0 flex-1 truncate text-[10.5px] text-ink-500" title={st.note}>
            {st.note}
          </span>
        )}
      </div>
    </div>
  )
}

export function EvalPrepPage() {
  const { state, update, go, setRid, printDoc, setFlash } = useStore()
  const [filter, setFilter] = useState<Filter>('short')
  const [view, setView] = useState<View>('manual')
  const [openNo, setOpenNo] = useState<number | null>(null)
  const [manualQ, setManualQ] = useState('')
  const [manualArea, setManualArea] = useState<'전체' | EvalArea>('전체')
  const [openCards, setOpenCards] = useState<number[]>([1])
  const [statusFilter, setStatusFilter] = useState<Verdict | null>(null)
  const [printMenu, setPrintMenu] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [pastOpen, setPastOpen] = useState(false)
  const [targetOpen, setTargetOpen] = useState(false)
  const [targetDraft, setTargetDraft] = useState(state.evalTarget)

  /* 자가 점검 */
  const [checkNo, setCheckNo] = useState<number | null>(null)
  const [checkDate, setCheckDate] = useState(todayISO())
  const [checkVerdict, setCheckVerdict] = useState<'잘 됨' | '고칠 것 있음'>('잘 됨')
  const [checkMemo, setCheckMemo] = useState('')

  /* 작성 · 평가 자료 등록 — 기록 남기기·기존 내용 수정·파일 첨부를 한 창에서 */
  const [regNo, setRegNo] = useState<number | null>(null)
  /** 지표별 증빙 서류 미리보기 */
  const [proof, setProof] = useState<PreviewDoc[] | null>(null)
  const openProof = (item: EvalPrepItem) => setProof(evidenceDocsFor(state, item))

  /* 평가 대상 기간(3년) · 공단 평가자 열람 모드 */
  const term = evalTermOf(state)
  const me = meOf(state)
  const isRep = hasRole(me, '대표')
  const [startOpen, setStartOpen] = useState(false)
  const [autoLogout, setAutoLogout] = useState(true)
  const [termEdit, setTermEdit] = useState(false)

  const today = todayISO()
  const set = activeEvalSet(state)
  const items = set.items
  const areas = set.areas
  const matrixItems = matrixItemsOf(items)
  const orgTypes = orgFacilityTypes(state)
  const isOrgSet = orgTypes.includes(set.key)
  const status = useMemo(() => computeEvalStatus(state, today, items), [state, today, items])
  const sum = useMemo(() => summarize(status, items), [status, items])

  const lists = useMemo(() => {
    const short = items.filter((i) => ['부족', '주의'].includes(status[i.no].verdict))
    const field = items.filter((i) => status[i.no].verdict === '현장 확인')
    return { short, field, all: items }
  }, [status, items])

  const shown = (filter === 'short' ? lists.short : filter === 'field' ? lists.field : lists.all).filter(
    (i) => !statusFilter || status[i.no].verdict === statusFilter,
  )
  const dday = Math.round(
    (new Date(state.evalTarget).getTime() - new Date(today).getTime()) / 86400000,
  )

  /* 준비 현황 — 5개 상태를 세로로 한 줄씩 두고, 누른 줄 바로 아래에 그 상태 지표가 붙는다 */
  const statusRows = useMemo(() => {
    const base = [
      { v: '충족' as Verdict, label: '완료', n: sum.done, pct: sum.pct, sub: `지표 ${sum.done}/${sum.total} · 배점 ${sum.pointDone}/${sum.pointTotal}점` },
      { v: '부족' as Verdict, label: '부족', n: sum.short, pct: Math.round((sum.short / sum.total) * 100), sub: '기한 경과·건수 부족' },
      { v: '주의' as Verdict, label: '주의', n: sum.warn, pct: Math.round((sum.warn / sum.total) * 100), sub: '기한 7일 이내' },
      { v: '진행 중' as Verdict, label: '진행', n: sum.going, pct: Math.round((sum.going / sum.total) * 100), sub: '이번 기간 남음' },
      { v: '현장 확인' as Verdict, label: '현장확인', n: sum.field, pct: Math.round((sum.field / sum.total) * 100), sub: `자가 점검 ${sum.fieldDone}/${sum.field}` },
    ]
    return base.map((c) => ({
      ...c,
      items: items.filter(
        (i) => status[i.no].verdict === c.v || (c.v === '충족' && status[i.no].verdict === '현장 확인' && status[i.no].checked),
      ),
    }))
  }, [sum, status])

  const rowsForPrint = (kind: '확인표만' | '증빙 묶음') => {
    update((d) => {
      d.evalPrints = [
        { id: `p${Date.now()}`, at: nowStamp(), kind, by: d.settings.author },
        ...d.evalPrints,
      ].slice(0, 30)
    })
    const rows = items.map((i) => {
      const st = status[i.no]
      return [
        String(i.no),
        i.title,
        i.cycle,
        i.how,
        String(i.point),
        st.verdict + (st.count && (st.verdict === '부족' || st.verdict === '주의') ? ` ${st.count}` : ''),
        st.note,
        kind === '증빙 묶음' ? `${i.docs}${st.per ? ` · ${Object.values(st.per).filter((v) => !v).length}명 미완료` : ''}` : i.menu,
      ]
    })
    printDoc(
      <PrintPage
        title="2025년 장기요양기관 평가 매뉴얼 확인표"
        sub={`아름다운요양원(${set.label}) · ${items.length}지표 ${sum.pointTotal}점 · 출력일 ${fmtKoFull(today)} · ${kind === '증빙 묶음' ? '증빙 목록 포함' : '확인표'}`}
      >
        <PrintSection title="준비 현황">
          전체 {sum.total}지표 중 충족 {sum.done} · 부족 {sum.short} · 주의 {sum.warn} · 진행 중 {sum.going} · 현장 확인{' '}
          {sum.field} · 준비율 {sum.pct}% ({sum.pointDone}/{sum.pointTotal}점)
        </PrintSection>
        <PrintSection title="지표별 확인 결과">
          <PrintTable
            head={['번호', '지표', '주기', '확인방법', '배점', '판정', '근거·사유', kind === '증빙 묶음' ? '증빙' : '화면']}
            rows={rows}
          />
        </PrintSection>
        <PrintSection title="확인 필요">
          <PrintTable
            head={['번호', '지표', '판정', '사유']}
            rows={items.filter((i) => ['부족', '주의'].includes(status[i.no].verdict)).map((i) => [
              String(i.no),
              i.title,
              status[i.no].verdict,
              status[i.no].note,
            ])}
          />
        </PrintSection>
      </PrintPage>,
    )
    setPrintMenu(false)
    setFlash(kind === '증빙 묶음' ? '확인표와 증빙 목록을 출력하고 출력 기록에 남겼습니다.' : '확인표를 출력하고 출력 기록에 남겼습니다.')
  }

  /** 평가 대상 기간 — 시작일이 끝일보다 뒤면 서로 맞바꿔 저장한다 */
  const setTermPart = (k: 'from' | 'to', v: string) => {
    if (!v) return
    update((d) => {
      const t = evalTermOf(d)
      const next: EvalTerm = k === 'from' ? { from: v, to: t.to } : { from: t.from, to: v }
      d.evalTerm = next.from <= next.to ? next : { from: next.to, to: next.from }
    })
  }

  const beginView = () => {
    const s = startEvalView(state, me?.name ?? '대표', autoLogout)
    if (autoLogout) {
      update((d) => {
        d.session = { userId: d.session?.userId ?? '' }
      })
    }
    setStartOpen(false)
    /* 새 기록을 쌓지 않고 지금 화면을 열람 화면으로 바꾼다 — 뒤로가기로 업무 화면이 새지 않게 */
    window.history.replaceState(null, '', evalViewHash(s.id))
    window.dispatchEvent(new Event(EVAL_VIEW_EVENT))
  }

  const saveCheck = () => {
    if (checkNo === null) return
    update((d) => {
      d.evalChecks[String(checkNo)] = {
        date: checkDate,
        verdict: checkVerdict,
        memo: checkMemo,
        author: d.settings.author,
        savedAt: nowStamp(),
      }
    })
    setCheckNo(null)
    setCheckMemo('')
    setFlash('현장 확인 자가 점검을 남겼습니다.')
  }

  const openCheck = (no: number) => {
    const saved = state.evalChecks[String(no)]
    setCheckNo(no)
    setCheckDate(saved?.date ?? todayISO())
    setCheckVerdict(saved?.verdict ?? '잘 됨')
    setCheckMemo(saved?.memo ?? '')
  }

  const jump = (item: EvalPrepItem, rid?: string) => {
    if (rid) setRid(rid)
    if (item.menuKey) go(item.menuKey)
    else setFlash('이 지표는 해당 화면이 없어 보관함 증빙으로 확인합니다.')
  }

  const checkItem = checkNo !== null ? items.find((i) => i.no === checkNo) : undefined
  const regItem = regNo !== null ? items.find((i) => i.no === regNo) : undefined

  return (
    <>
      <PageHead
        no="10-11"
        title="평가 매뉴얼"
        desc={
          <>
            {set.source} <b className="num text-ink-700">{items.length}지표·{sum.pointTotal}점</b>
            <br />
            지표별 <b>평가 기준·배점·필수 증빙</b>을 펼쳐 보고, 현재 기록으로 충족·부족을 자동 판정해 해당 화면으로 바로 이동합니다.
          </>
        }
        actions={
          <>
            <button
              onClick={() => {
                setTargetDraft(state.evalTarget)
                setTargetOpen(true)
              }}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 text-[12px] font-semibold text-ink-600 transition hover:bg-ink-50"
            >
              <Icon.clock className="h-3.5 w-3.5 text-ink-400" />
              평가 예정일 {fmtKo(state.evalTarget)}
              <span className={cn('num rounded px-1 text-[11px] font-bold', dday < 0 ? 'bg-danger-50 text-danger-600' : 'bg-brand-50 text-brand-700')}>
                {dday < 0 ? `D+${-dday}` : dday === 0 ? 'D-day' : `D-${dday}`}
              </span>
            </button>
            <div className="relative">
              <Btn variant="primary" onClick={() => setPrintMenu((v) => !v)}>
                <Icon.print className="h-4 w-4" /> 출력
                <Icon.chevronDown className="h-3.5 w-3.5" />
              </Btn>
              {printMenu ? (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setPrintMenu(false)} />
                  <div className="absolute right-0 z-40 mt-1 w-[214px] overflow-hidden rounded-xl border border-ink-200 bg-white py-1 shadow-lift">
                    <button
                      onClick={() => rowsForPrint('확인표만')}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] font-semibold text-ink-700 hover:bg-ink-50"
                    >
                      <Icon.doc className="h-4 w-4 text-ink-400" /> 확인표만 출력
                    </button>
                    <button
                      onClick={() => rowsForPrint('증빙 묶음')}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] font-semibold text-ink-700 hover:bg-ink-50"
                    >
                      <Icon.print className="h-4 w-4 text-ink-400" /> 증빙 함께 묶어 출력
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </>
        }
      />

      {/* 평가 대상 기간(3년) + 공단 평가자 열람 모드 — 대표(원장)만 시작한다 */}
      <Card className="mb-3 border-ink-200">
        <div className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-2">
          <span className="text-[12px] font-bold text-ink-800">평가 대상 기간</span>
          <span className="num rounded-md bg-ink-100 px-2 py-[3px] text-[11.5px] font-bold text-ink-700">{termText(term)}</span>
          <span className="text-[11px] text-ink-400">3년 단위</span>
          <div className="flex items-center gap-1">
            {[2023, 2024, 2025].map((y) => {
              const t = termOfYears(y)
              const on = term.from === t.from && term.to === t.to
              return (
                <button
                  key={y}
                  type="button"
                  onClick={() => {
                    update((d) => {
                      d.evalTerm = t
                    })
                  }}
                  className={cn(
                    'num rounded-lg border px-2 py-[3px] text-[11px] font-bold transition',
                    on ? 'border-ink-700 bg-ink-700 text-white' : 'border-ink-200 bg-white text-ink-600 hover:border-ink-400',
                  )}
                >
                  {y}~{y + 2}
                </button>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => setTermEdit((v) => !v)}
            className="rounded-lg border border-ink-200 px-2 py-1 text-[11px] font-semibold text-ink-600 hover:border-ink-400"
          >
            {termEdit ? '기간 접기' : '직접 입력'}
          </button>
          {termEdit ? (
            <>
              <label className="flex items-center gap-1 text-[11px] text-ink-500">
                시작
                <input
                  type="date"
                  value={term.from}
                  onChange={(e) => setTermPart('from', e.target.value)}
                  className="num rounded-lg border border-ink-200 px-1.5 py-1 text-[11.5px] text-ink-700 focus:border-ink-500 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-1 text-[11px] text-ink-500">
                끝
                <input
                  type="date"
                  value={term.to}
                  onChange={(e) => setTermPart('to', e.target.value)}
                  className="num rounded-lg border border-ink-200 px-1.5 py-1 text-[11.5px] text-ink-700 focus:border-ink-500 focus:outline-none"
                />
              </label>
            </>
          ) : null}
          </div>
          {isRep ? (
            <button
              type="button"
              onClick={() => setStartOpen(true)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#1F3A5F] px-3 py-1.5 text-[12px] font-bold text-white shadow-sm transition hover:bg-[#172d4b]"
            >
              <Icon.user className="h-3.5 w-3.5" />
              공단 평가자 열람 모드 시작
            </button>
          ) : (
            <span className="shrink-0 text-[10.5px] text-ink-400">열람 모드는 대표(원장) 계정에서 시작합니다</span>
          )}
        </div>
        <div className="border-t border-ink-100 px-4 py-1.5 text-[10.5px] leading-relaxed text-ink-400">
          이 기간에 <b className="text-ink-600">확정·완료된 지표</b>만 평가자 열람 화면에 나옵니다. 열람 모드는 시작한 날 18:00까지 유지되며, 대표가 로그아웃해도 닫히지 않습니다.
        </div>
      </Card>

      {/* 기관 유형 — 유형을 바꾸면 그 기관의 평가지표 세트가 그대로 열린다 */}
      <Card className="mb-3 border-brand-200">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-brand-200 bg-brand-50/50 px-4 py-2">
          <span className="text-[11.5px] font-bold text-brand-800">기관 유형별 평가지표</span>
          <span className="text-[11px] text-brand-700/90">
            유형을 누르면 그 기관의 평가 세트가 바로 열립니다. 병설 기관은 두 세트를 함께 봅니다.
          </span>
          <span className="ml-auto rounded-md bg-white px-2 py-[2px] text-[10.5px] font-bold text-brand-700 ring-1 ring-brand-200">
            {set.group} · {set.note}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 px-3 py-2.5">
          {SET_ORDER.map((k) => {
            const s = EVAL_SETS[k]
            const on = s.key === set.key
            const mine = orgTypes.includes(k)
            return (
              <button
                key={k}
                type="button"
                onClick={() => {
                  update((d) => {
                    d.evalSet = k
                  })
                  setStatusFilter(null)
                  setOpenCards([])
                  setOpenNo(null)
                }}
                title={`${s.label} ${setSummary(s)} — ${s.source}`}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition',
                  on ? 'border-brand-600 bg-brand-600 text-white shadow-sm' : 'border-ink-200 bg-white text-ink-600 hover:border-brand-300 hover:text-brand-700',
                )}
              >
                <span>{s.label}</span>
                <span className={cn('num text-[10px] font-bold', on ? 'text-white/80' : 'text-ink-400')}>{setSummary(s)}</span>
                {mine ? (
                  <span className={cn('rounded px-1 py-[1px] text-[9.5px] font-extrabold', on ? 'bg-white/20 text-white' : 'bg-brand-50 text-brand-700')}>
                    이 기관
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
        {!isOrgSet ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-warn-200 bg-warn-50 px-4 py-2 text-[11.5px] text-warn-800">
            <Icon.alert className="h-3.5 w-3.5" />
            <span>
              지금은 <b>{set.label}</b> 세트를 미리 보는 중입니다. 이 기관의 유형은{' '}
              <b>{orgTypes.length ? orgTypes.join('·') : '미정'}</b>입니다.
            </span>
            <button
              type="button"
              onClick={() => {
                update((d) => {
                  d.evalSet = undefined
                })
                setStatusFilter(null)
              }}
              className="ml-auto rounded-md border border-warn-300 bg-white px-2 py-[2px] text-[11px] font-bold text-warn-800 hover:bg-warn-100"
            >
              이 기관 세트로 돌아가기
            </button>
          </div>
        ) : null}
        <div className="border-t border-brand-100 px-4 py-1.5 text-[10px] text-ink-400">
          {EVAL_SOURCE_NOTE} · 지표별 판정은 이 기관의 기록·화면을 그대로 읽어 계산합니다.
        </div>
      </Card>

      {/* 준비 현황 — 상태 줄을 누르면 '그 줄 바로 아래'에 지표·진행률·이동 버튼이 펼쳐진다 */}
      <Card className="mb-3 border-manual-200">
        <div className="flex flex-wrap items-center gap-2 border-b border-manual-200 bg-manual-50/60 px-4 py-2">
          <span className="text-[11.5px] font-bold text-manual-700">준비 현황</span>
          <span className="text-[11px] text-manual-500">
            상태를 누르면 <b className="text-manual-700">그 줄 바로 아래</b>에 지표·진행률·이동 버튼이 펼쳐집니다.
          </span>
          <span className="num ml-auto text-[11px] font-bold text-manual-700">
            {sum.pct}%
            <span className="ml-1 font-semibold text-manual-500">
              · {sum.pointDone}/{sum.pointTotal}점
            </span>
          </span>
        </div>
        <div className="divide-y divide-manual-200">
          {statusRows.map((c) => {
            const active = statusFilter === c.v
            return (
              <div key={c.v} className={cn('transition', active && 'bg-white')}>
                <button
                  type="button"
                  aria-expanded={active}
                  onClick={() => {
                    setStatusFilter(active ? null : c.v)
                    setView('manual')
                    if (!active) setFilter('all')
                  }}
                  title={`${c.label} ${c.n}지표 (${c.pct}%) — 누르면 이 줄 바로 아래에 ${c.label} 지표가 펼쳐집니다`}
                  className={cn(
                    'flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 text-left transition',
                    active ? 'bg-white' : 'hover:bg-white/70',
                  )}
                >
                  <span className="flex w-[96px] shrink-0 items-center gap-1.5 whitespace-nowrap">
                    <span className={cn('h-2 w-2 rounded-full', STATUS_DOT[c.v])} />
                    <span className="text-[12px] font-bold text-ink-800">{c.label}</span>
                    <span className={cn('rounded px-1.5 py-[1px] text-[10px] font-bold', STATUS_STYLE[c.v])}>{c.pct}%</span>
                  </span>
                  <span className="flex shrink-0 items-baseline gap-1">
                    <span className="num text-[19px] font-extrabold leading-none text-ink-900">{c.n}</span>
                    <span className="text-[11px] font-semibold text-ink-400">지표</span>
                  </span>
                  <span className="flex min-w-[150px] flex-1 items-center gap-2">
                    <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-manual-100">
                      <span className={cn('block h-full rounded-full transition-all', BAR_FILL[c.v])} style={{ width: `${c.pct}%` }} />
                    </span>
                    <span className="shrink-0 text-[10.5px] font-semibold text-manual-600">{c.sub}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-manual-700">
                    {active ? '접기' : '펼치기'}
                    <Icon.chevronDown className={cn('h-3.5 w-3.5 text-manual-400 transition', active && 'rotate-180')} />
                  </span>
                </button>
                {active ? (
                  <div className="border-t border-manual-300 bg-manual-50/40">
                    <div className="flex flex-wrap items-center gap-2 px-4 pt-2.5">
                      <span className={cn('rounded-md border px-2 py-[2px] text-[11px] font-extrabold', STATUS_STYLE[c.v])}>{STATUS_LABEL[c.v]}</span>
                      <b className="text-[12.5px] text-ink-800">{c.items.length}지표</b>
                      <span className="text-[11px] text-ink-400">
                        {c.items.length
                          ? '진행률과 미완료 대상을 보고, 어르신 이름을 누르면 그 화면으로 이동합니다.'
                          : '이 상태로 남은 지표가 없습니다.'}
                      </span>
                      <button
                        onClick={() => setStatusFilter(null)}
                        className="ml-auto rounded-md border border-manual-300 bg-white px-2 py-[2px] text-[11px] font-bold text-manual-700 hover:bg-manual-50"
                      >
                        접기 ×
                      </button>
                    </div>
                    <div className="grid max-h-[46vh] gap-2 overflow-y-auto px-4 py-2.5 xl:grid-cols-2">
                      {c.items.map((item) => {
                        const st = status[item.no]
                        return (
                          <div key={item.no} className="min-w-0 overflow-hidden rounded-xl border border-manual-200 bg-white">
                            <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
                              <span className={cn('num grid h-6 w-6 shrink-0 place-items-center rounded-md border text-[11px] font-extrabold', STATUS_STYLE[st.verdict])}>{item.no}</span>
                              <b className="min-w-0 flex-1 truncate text-[12px] text-ink-900">{item.title}</b>
                              <span className="num rounded bg-ink-100 px-1.5 py-[1px] text-[10px] font-bold text-ink-600">{item.point}점</span>
                              <EvalBadge status={st} />
                              <button
                                onClick={() => {
                                  setOpenCards((prev) => (prev.includes(item.no) ? prev : [...prev, item.no]))
                                  setStatusFilter(null)
                                  setTimeout(() => document.getElementById(`eval-card-${item.no}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150)
                                }}
                                className="rounded border border-manual-300 bg-white px-1.5 py-[1px] text-[10px] font-bold text-manual-700 hover:bg-manual-50"
                              >
                                기준·증빙
                              </button>
                            </div>
                            <EvalProgress item={item} st={st} />
                          </div>
                        )
                      })}
                      {!c.items.length ? (
                        <div className="py-6 text-center text-[12px] text-ink-400 xl:col-span-2">
                          <b className="text-ink-600">{c.label}</b> 상태로 남은 지표가 없습니다. 모두 완료되었습니다.
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-manual-200 bg-manual-50/40 px-4 py-2.5 text-[11px] text-manual-700">
          {areas.map((a) => {
            const areaItems = items.filter((i) => i.area === a.area)
            const done = areaItems.filter(
              (i) => status[i.no].verdict === '충족' || (status[i.no].verdict === '현장 확인' && status[i.no].checked),
            ).length
            return (
              <span key={a.area} className="flex items-center gap-1.5">
                <b className="text-manual-800">{a.area}</b>
                <span className="text-manual-500">{a.point}점</span>
                <span className="num rounded bg-white px-1.5 py-[1px] font-bold text-manual-700 ring-1 ring-manual-200">
                  {done}/{areaItems.length}
                </span>
              </span>
            )
          })}
        </div>

        {/* 지표 상태 칩 — 번호 색으로 한눈에 */}
        <div className="border-t border-manual-200 px-4 py-2.5">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-manual-700">{items.length}지표 상태</span>
            {(['충족', '진행 중', '주의', '부족', '현장 확인'] as Verdict[]).map((v) => (
              <span key={v} className="flex items-center gap-1 text-[10.5px] text-ink-500">
                <span className={cn('h-1.5 w-1.5 rounded-full', STATUS_DOT[v])} />
                {STATUS_LABEL[v]}
              </span>
            ))}
            {statusFilter ? (
              <button onClick={() => setStatusFilter(null)} className="ml-auto rounded-md border border-manual-300 bg-white px-2 py-[2px] text-[10.5px] font-bold text-manual-700">
                {STATUS_LABEL[statusFilter]}만 보기 해제 ×
              </button>
            ) : (
              <span className="ml-auto text-[10.5px] text-ink-400">번호를 누르면 해당 지표가 펼쳐집니다</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {items.map((i) => {
              const st = status[i.no]
              const on = statusFilter === st.verdict
              return (
                <button
                  key={i.no}
                  onClick={() => {
                    setView('manual')
                    setFilter('all')
                    setStatusFilter(null)
                    setOpenCards((prev) => (prev.includes(i.no) ? prev : [...prev, i.no]))
                    setOpenNo(i.no)
                  }}
                  title={`${i.no}. ${i.title} — ${STATUS_LABEL[st.verdict]}${st.count ? ` ${st.count}` : ''} · ${st.note}`}
                  className={cn(
                    'num grid h-6 min-w-[26px] place-items-center rounded-md border px-1 text-[10.5px] font-bold transition hover:brightness-[0.97]',
                    STATUS_STYLE[st.verdict],
                    on && 'ring-2 ring-manual-400',
                  )}
                >
                  {i.no}
                </button>
              )
            })}
          </div>
        </div>
      </Card>

      {/* 필터 */}
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-ink-100 p-1">
          <button onClick={() => setFilter('short')} className={cn('tab inline-flex items-center gap-1.5', filter === 'short' && 'tab-active')}>
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-danger-500" />
            부족 {sum.short} · 주의 {sum.warn}
          </button>
          <button onClick={() => setFilter('field')} className={cn('tab inline-flex items-center gap-1.5', filter === 'field' && 'tab-active')}>
            <Icon.check className="h-3.5 w-3.5" />
            현장 확인 {sum.field}
          </button>
          <button onClick={() => setFilter('all')} className={cn('tab inline-flex items-center gap-1.5', filter === 'all' && 'tab-active')}>
            전체 {items.length}
          </button>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2 text-[11.5px] text-ink-500">
          <span className="hidden items-center gap-1 sm:flex">
            <span className="num rounded bg-ink-100 px-1 text-[10px] font-bold text-ink-500">1</span>작성·자료 등록
            <Icon.chevron className="h-3 w-3 text-ink-300" />
            <span className="num rounded bg-ink-100 px-1 text-[10px] font-bold text-ink-500">2</span>자가 점검
            <Icon.chevron className="h-3 w-3 text-ink-300" />
            <span className="num rounded bg-ink-100 px-1 text-[10px] font-bold text-ink-500">3</span>미리보기·출력
          </span>
          <span className="hidden text-ink-200 sm:inline">·</span>
          <button onClick={() => setPastOpen(true)} className="flex items-center gap-1 font-semibold text-ink-600 hover:text-brand-700">
            <Icon.history className="h-3.5 w-3.5" />
            지난 기간 빠진 것 (최근 3년)
          </button>
        </div>
      </div>

      {statusFilter ? (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-manual-300 bg-manual-50 px-3 py-2 text-[12px] text-manual-800">
          <span className="rounded-full border border-manual-300 bg-white px-2 py-[1px] text-[11px] font-bold">{STATUS_LABEL[statusFilter]}</span>
          <span>지표 {items.filter((i) => status[i.no].verdict === statusFilter).length}건만 표시 중입니다. 사유를 확인하고 화면으로 이동하세요.</span>
          <button onClick={() => setStatusFilter(null)} className="ml-auto rounded-md border border-manual-300 bg-white px-2 py-[2px] text-[11px] font-bold text-manual-700">
            전체 보기
          </button>
        </div>
      ) : null}

      <div className="mb-2 text-[10.5px] leading-relaxed text-ink-400">
        ‘진행 중’은 이번 기간이 아직 남았다는 뜻입니다(충족으로 세지 않음). 기한이 지나면 <b className="text-danger-600">부족</b>, 7일 전부터는{' '}
        <b className="text-warn-600">주의</b>이며, 기한은 ‘마지막 작성일 + 주기’로 계산합니다.
      </div>

      {/* 현장 확인 지표 점검 */}
      {filter !== 'short' && lists.field.length ? (
        <Card className="mb-3">
          <div className="border-b border-ink-100 px-4 py-3">
            <div className="text-[13px] font-bold text-ink-800">현장 확인 지표 점검</div>
            <div className="mt-0.5 text-[11.5px] text-ink-500">
              앱 기록으로 볼 수 없는 지표를 우리 기관이 직접 점검하고 남깁니다. 평가자의 현장 확인을 대신하지 않습니다.
            </div>
          </div>
          <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {lists.field.map((item) => {
              const saved = state.evalChecks[String(item.no)]
              return (
                <button
                  key={item.no}
                  onClick={() => openCheck(item.no)}
                  className="flex items-center gap-2 rounded-xl border border-ink-200 px-3 py-2.5 text-left transition hover:border-brand-300 hover:bg-brand-50/30"
                >
                  <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-md bg-ink-100 text-[11px] font-bold text-ink-600">
                    {item.no}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-ink-800">{item.title}</span>
                    <span className="block truncate text-[11px] text-ink-400">
                      {saved ? `최근 점검 ${fmtKo(saved.date)} · ${saved.verdict}` : '점검 기록 없음'}
                    </span>
                  </span>
                  <Icon.chevron className="h-4 w-4 shrink-0 text-ink-300" />
                </button>
              )
            })}
          </div>
        </Card>
      ) : null}

      {/* 목록 / 어르신별 */}
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-2.5">
          <div className="text-[13px] font-bold text-ink-800">
            {view === 'manual' ? '평가 매뉴얼 보기' : view === 'matrix' ? '어르신별 준비 현황' : filter === 'all' ? '전체 지표' : filter === 'field' ? '현장 확인 지표' : '부족·주의 지표'}
          </div>
          <span className={cn('num rounded-md px-1.5 py-[1px] text-[10.5px] font-bold', view === 'manual' ? 'bg-manual-100 text-manual-700' : 'bg-ink-100 text-ink-500')}>
            {view === 'matrix' ? `${matrixItems.length}지표 × ${state.residents.length}명` : view === 'manual' ? `${items.length}지표 · ${sum.pointTotal}점` : shown.length}
          </span>
          <div className={cn('ml-auto flex items-center gap-1 rounded-lg p-0.5', view === 'manual' ? 'bg-manual-100' : 'bg-ink-100')}>
            <button onClick={() => setView('manual')} className={cn('tab !px-2.5 !py-1', view === 'manual' && 'tab-active !bg-manual-700 !text-white')}>
              매뉴얼 보기
            </button>
            <button onClick={() => setView('list')} className={cn('tab !px-2.5 !py-1', view === 'list' && 'tab-active')}>
              지표별
            </button>
            <button onClick={() => setView('matrix')} className={cn('tab !px-2.5 !py-1', view === 'matrix' && 'tab-active')}>
              어르신별
            </button>
          </div>
        </div>

        {view === 'manual' ? (
          <div className="bg-manual-50/30 p-3">
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <div className="relative">
                <Icon.search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-manual-400" />
                <input
                  value={manualQ}
                  onChange={(e) => setManualQ(e.target.value)}
                  placeholder="지표명·키워드 검색"
                  className="w-[190px] rounded-lg border border-manual-200 bg-white py-1.5 pl-8 pr-2 text-[12px] focus:border-manual-500 focus:outline-none"
                />
              </div>
              {(['전체', ...areas.map((a) => a.area)] as const).map((a) => (
                <button
                  key={a}
                  onClick={() => setManualArea(a as '전체' | EvalArea)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition',
                    manualArea === a ? 'border-manual-700 bg-manual-700 text-white' : 'border-manual-200 bg-white text-manual-600 hover:border-manual-400',
                  )}
                >
                  {a}
                </button>
              ))}
              <div className="ml-auto flex gap-1.5">
                <Btn size="xs" onClick={() => setOpenCards(items.map((i) => i.no))}>모두 펼치기</Btn>
                <Btn size="xs" onClick={() => setOpenCards([])}>모두 접기</Btn>
              </div>
            </div>

            {areas.map((area) => {
              const list = items.filter((i) => i.area === area.area)
                .filter((i) => manualArea === '전체' || i.area === manualArea)
                .filter(
                  (i) =>
                    !statusFilter ||
                    status[i.no].verdict === statusFilter ||
                    (statusFilter === '충족' && status[i.no].verdict === '현장 확인' && status[i.no].checked),
                )
                .filter((i) => (manualQ.trim() ? `${i.no} ${i.title} ${i.sub} ${i.check} ${i.docs}`.includes(manualQ.trim()) : true))
              if (!list.length) return null
              const done = list.filter((i) => status[i.no].verdict === '충족' || (status[i.no].verdict === '현장 확인' && status[i.no].checked)).length
              return (
                <section key={area.area} className="mb-3 last:mb-0">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2 px-0.5">
                    <span className="rounded-md bg-manual-700 px-2 py-0.5 text-[11.5px] font-bold text-white">{area.area}</span>
                    <span className="text-[11.5px] font-semibold text-manual-700">{area.point}점 · {list.length}지표</span>
                    <span className="text-[11px] text-manual-500">충족 {done}/{list.length}</span>
                  </div>
                  <div className="grid gap-2 xl:grid-cols-2">
                    {list.map((item) => {
                      const st = status[item.no]
                      const open = openCards.includes(item.no)
                      return (
                        <div id={`eval-card-${item.no}`} key={item.no} className={cn('overflow-hidden rounded-xl border bg-white transition', open ? 'border-manual-400 shadow-sm' : 'border-manual-200 hover:border-manual-300')}>
                          <button
                            onClick={() => setOpenCards((prev) => (prev.includes(item.no) ? prev.filter((n) => n !== item.no) : [...prev, item.no]))}
                            className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left"
                          >
                            <span className={cn('num grid h-7 w-7 shrink-0 place-items-center rounded-lg border text-[12px] font-extrabold', STATUS_STYLE[st.verdict])}>{item.no}</span>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1.5">
                                <b className="text-[12.5px] text-ink-900">{item.title}</b>
                                <span className="rounded bg-manual-50 px-1.5 py-[1px] text-[10px] font-bold text-manual-600">{item.sub}</span>
                                <span className="num rounded bg-ink-100 px-1.5 py-[1px] text-[10px] font-bold text-ink-600">{item.point}점</span>
                              </span>
                              <span className="mt-0.5 block truncate text-[11px] text-ink-500">{item.check}</span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-1">
                              <EvalBadge status={st} />
                              <Icon.chevronDown className={cn('h-3.5 w-3.5 text-manual-400 transition', open && 'rotate-180')} />
                            </span>
                          </button>
                          <EvalProgress item={item} st={st} />
                          {open ? (
                            <div className="border-t border-manual-100 bg-manual-50/30 px-3 py-2.5">
                              <div className="grid gap-2 sm:grid-cols-3">
                                <div className="sm:col-span-2 rounded-lg border border-manual-200 bg-white px-2.5 py-2">
                                  <div className="text-[10px] font-bold text-manual-500">평가 기준</div>
                                  <div className="mt-0.5 text-[11.5px] leading-relaxed text-ink-800">{item.check}</div>
                                </div>
                                <div className="rounded-lg border border-manual-200 bg-white px-2.5 py-2">
                                  <div className="text-[10px] font-bold text-manual-500">배점 · 주기 · 확인방법</div>
                                  <div className="mt-0.5 text-[11.5px] leading-relaxed text-ink-800">
                                    <b className="num">{item.point}점</b> · {item.cycle}
                                    <br />
                                    {item.how}
                                  </div>
                                </div>
                                <div className="sm:col-span-2 rounded-lg border border-manual-200 bg-white px-2.5 py-2">
                                  <div className="text-[10px] font-bold text-manual-500">필수 증빙 서류</div>
                                  <div className="mt-0.5 text-[11.5px] leading-relaxed text-ink-800">{item.docs}</div>
                                </div>
                                <div className="rounded-lg border border-manual-200 bg-white px-2.5 py-2">
                                  <div className="text-[10px] font-bold text-manual-500">현재 판정</div>
                                  <div className="mt-0.5 text-[11.5px] leading-relaxed text-ink-700">{st.note}</div>
                                  <div className="mt-0.5 text-[10.5px] text-ink-400">{st.formula ?? '기록 기반 자동 판정'}</div>
                                </div>
                              </div>
                              <StepActions
                                check={state.evalChecks[String(item.no)]}
                                onRegister={() => setRegNo(item.no)}
                                onCheck={() => openCheck(item.no)}
                                onPreview={() => openProof(item)}
                              />
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
        ) : view === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="border-b border-ink-200 text-left text-[11.5px] text-ink-500">
                  <th className="w-[52px] px-3 py-2 font-semibold">번호</th>
                  <th className="px-2 py-2 font-semibold">지표 · 주기</th>
                  <th className="w-[104px] px-2 py-2 font-semibold">배점</th>
                  <th className="w-[150px] px-3 py-2 font-semibold">상태</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-10 text-center text-[12.5px] text-ink-400">
                      해당하는 지표가 없습니다. {items.length}지표가 모두 충족입니다.
                    </td>
                  </tr>
                ) : null}
                {shown.map((item) => {
                  const st = status[item.no]
                  const open = openNo === item.no
                  const check = state.evalChecks[String(item.no)]
                  return (
                    <Fragment key={item.no}>
                      <tr
                        onClick={() => setOpenNo(open ? null : item.no)}
                        className={cn(
                          'cursor-pointer border-b border-ink-100 transition',
                          open ? 'bg-brand-50/40' : 'hover:bg-ink-50/70',
                        )}
                      >
                        <td className="num px-3 py-2.5 align-top text-[12.5px] font-bold text-ink-700">{item.no}</td>
                        <td className="px-2 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[12.5px] font-semibold text-ink-800">{item.title}</span>
                            <AreaChip area={item.sub} />
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-400">
                            <span>⊙ {item.cycle}</span>
                            {st.last ? <span>· 최근 작성 {fmtKo(st.last)}</span> : null}
                            {st.due && st.verdict !== '충족' ? <span>· 다음 기한 {fmtKo(st.due)}</span> : null}
                            {check ? <span className="text-brand-600">· 자가 점검 {fmtKo(check.date)}</span> : null}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 align-top text-[11.5px] text-ink-500">
                          <span className="num font-bold text-ink-700">{item.point}</span>점 · {item.how}
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <EvalBadge status={st} />
                        </td>
                      </tr>
                      {open ? (
                        <tr className="border-b border-ink-200 bg-brand-50/20">
                          <td colSpan={4} className="px-4 py-3">
                            <div className="text-[12.5px] font-semibold text-ink-800">{st.note}</div>

                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              <div className="rounded-lg border border-ink-100 bg-white px-3 py-2">
                                <div className="text-[10.5px] font-bold text-ink-400">평가자가 확인하는 것</div>
                                <div className="mt-0.5 text-[12px] leading-relaxed text-ink-700">{item.check}</div>
                              </div>
                              <div className="rounded-lg border border-ink-100 bg-white px-3 py-2">
                                <div className="text-[10.5px] font-bold text-ink-400">서류 · 근거</div>
                                <div className="mt-0.5 text-[12px] leading-relaxed text-ink-700">
                                  {item.docs}
                                  <span className="text-ink-300"> · </span>
                                  <span className="text-ink-500">{st.formula ?? '기록 기반 자동 판정'}</span>
                                </div>
                              </div>
                            </div>

                            {st.per ? (
                              <div className="mt-2 rounded-lg border border-ink-100 bg-white px-3 py-2">
                                <div className="text-[10.5px] font-bold text-ink-400">어르신별 (클릭하면 해당 화면으로 이동)</div>
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {state.residents
                                    .filter((r) => st.per?.[r.id] !== undefined)
                                    .map((r) => {
                                      const ok = st.per?.[r.id]
                                      return (
                                        <button
                                          key={r.id}
                                          onClick={() => jump(item, r.id)}
                                          className={cn(
                                            'rounded-md px-1.5 py-[2px] text-[11px] font-bold transition',
                                            ok
                                              ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                                              : 'bg-danger-50 text-danger-600 hover:bg-danger-100',
                                          )}
                                        >
                                          {r.id} {ok ? '✓' : '미완료'}
                                        </button>
                                      )
                                    })}
                                </div>
                              </div>
                            ) : null}

                            <StepActions
                              check={check}
                              onRegister={() => setRegNo(item.no)}
                              onCheck={() => openCheck(item.no)}
                              onPreview={() => openProof(item)}
                              extra={
                                <Btn size="sm" onClick={() => setOpenNo(null)} className="ml-auto">
                                  닫기
                                </Btn>
                              }
                            />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-center">
              <thead>
                <tr className="border-b border-ink-200 text-[11.5px] text-ink-500">
                  <th className="w-[46px] px-2 py-2 text-left font-semibold">번호</th>
                  <th className="px-2 py-2 text-left font-semibold">지표</th>
                  {state.residents.map((r) => (
                    <th key={r.id} className="w-[52px] px-1 py-2 font-semibold">
                      {r.id}
                    </th>
                  ))}
                  <th className="w-[70px] px-2 py-2 font-semibold">완료</th>
                </tr>
              </thead>
              <tbody>
                {matrixItems.map((item) => {
                  const st = status[item.no]
                  const per = st.per ?? {}
                  const ids = state.residents
                  const done = ids.filter((r) => per[r.id]).length
                  return (
                    <tr key={item.no} className="border-b border-ink-100">
                      <td className="num px-2 py-2 text-left text-[12px] font-bold text-ink-700">{item.no}</td>
                      <td className="px-2 py-2 text-left">
                        <button onClick={() => { setView('list'); setFilter('all'); setOpenNo(item.no) }} className="text-[12px] font-semibold text-ink-800 hover:text-brand-700">
                          {item.title}
                        </button>
                        <div className="text-[10.5px] text-ink-400">{item.cycle}</div>
                      </td>
                      {ids.map((r) => {
                        const v = per[r.id]
                        return (
                          <td key={r.id} className="px-1 py-2">
                            <button
                              onClick={() => jump(item, r.id)}
                              title={`${r.id} · ${v === undefined ? '대상 아님' : v ? '완료' : '미완료'} · ${item.menu}`}
                              className={cn(
                                'grid h-6 w-6 place-items-center rounded-md text-[11px] font-bold transition',
                                v === undefined
                                  ? 'bg-ink-50 text-ink-300'
                                  : v
                                    ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                                    : 'bg-danger-50 text-danger-600 hover:bg-danger-100',
                              )}
                            >
                              {v === undefined ? '·' : v ? '✓' : '—'}
                            </button>
                          </td>
                        )
                      })}
                      <td className="num px-2 py-2 text-[11.5px] font-bold text-ink-600">
                        {done}/{ids.length}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 출력 기록 */}
        <div className="border-t border-ink-100">
          <button onClick={() => setLogOpen((v) => !v)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left">
            <span className="text-[12.5px] font-bold text-ink-700">출력 기록</span>
            <span className="text-[11px] text-ink-400">
              평가 매뉴얼 확인표·증빙 묶음 출력, 변경 이력 CSV 내보내기 — 누가·언제
            </span>
            <Icon.chevronDown className={cn('ml-auto h-4 w-4 text-ink-400 transition', logOpen && 'rotate-180')} />
          </button>
          {logOpen ? (
            <div className="border-t border-ink-100 px-4 py-2">
              {state.evalPrints.length === 0 ? (
                <div className="py-3 text-center text-[11.5px] text-ink-400">아직 출력 기록이 없습니다.</div>
              ) : (
                <ul className="divide-y divide-ink-100">
                  {state.evalPrints.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 py-1.5 text-[11.5px]">
                      <span className="num text-ink-400">{p.at}</span>
                      <Badge tone={p.kind === '증빙 묶음' ? 'brand' : 'gray'}>{p.kind}</Badge>
                      <span className="text-ink-500">{p.by}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </Card>

      {/* 자가 점검 모달 */}
      <Modal
        open={checkNo !== null}
        onClose={() => setCheckNo(null)}
        title={checkItem ? `${checkItem.no} ${checkItem.title} 자가 점검` : '자가 점검'}
        sub={checkItem ? `${checkItem.how} · ${checkItem.cycle}` : undefined}
        size="sm"
        footer={
          <>
            <Btn onClick={() => setCheckNo(null)}>닫기</Btn>
            <Btn variant="primary" onClick={saveCheck}>
              저장
            </Btn>
          </>
        }
      >
        {checkItem ? (
          <div className="space-y-3">
            <div className="rounded-lg bg-ink-50 px-3 py-2">
              <div className="text-[10.5px] font-bold text-ink-400">평가자가 확인하는 것</div>
              <div className="mt-0.5 text-[12px] leading-relaxed text-ink-700">{checkItem.check}</div>
            </div>
            <div>
              <div className="mb-1 text-[11.5px] font-semibold text-ink-600">점검한 날</div>
              <Inp value={checkDate} onChange={setCheckDate} type="date" />
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-ink-100 p-1">
              {(['잘 됨', '고칠 것 있음'] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setCheckVerdict(v)}
                  className={cn('tab flex-1 justify-center', checkVerdict === v && 'tab-active')}
                >
                  {v}
                </button>
              ))}
            </div>
            <div>
              <textarea
                value={checkMemo}
                onChange={(e) => setCheckMemo(e.target.value.slice(0, 500))}
                placeholder="메모 (본 것 · 물어본 것)"
                className="h-24 w-full resize-none rounded-lg border border-ink-200 px-3 py-2 text-[12.5px] placeholder:text-ink-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
              <div className="text-right text-[10.5px] text-ink-400">{checkMemo.length}/500</div>
            </div>
            <p className="text-[11px] leading-relaxed text-ink-400">
              평가자의 현장 확인을 대신하지 않습니다. 우리 기관이 스스로 본 기록으로만 남아요.
            </p>
          </div>
        ) : null}
      </Modal>

      {/* 작성 · 평가 자료 등록 — ① 기록 남기기 ② 기존 내용 수정 ③ 파일·자료 첨부 */}
      <EvalRegisterModal open={regNo !== null} item={regItem} onClose={() => setRegNo(null)} />

      {/* 지표 증빙 미리보기·출력 */}
      <DocPreviewModal
        open={proof !== null}
        onClose={() => setProof(null)}
        docs={proof ?? []}
        title="지표 증빙 미리보기"
        sub="이 지표를 판정하는 연동 기록·자가 점검·보관 서류를 한 장으로 확인하고 인쇄하거나 PDF로 저장하세요."
      />

      {/* 공단 평가자 열람 모드 시작 — 대표(원장)만 */}
      <Modal
        open={startOpen}
        onClose={() => setStartOpen(false)}
        title="공단 평가자 열람 모드"
        sub="평가자가 지표를 하나씩 눌러 보는 제출용 화면을 엽니다."
        size="sm"
        footer={
          <>
            <Btn onClick={() => setStartOpen(false)}>취소</Btn>
            <Btn variant="primary" onClick={beginView}>
              <Icon.user className="h-4 w-4" /> 열람 모드 시작
            </Btn>
          </>
        }
      >
        <div className="space-y-2.5">
          <div className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2 text-[12px] leading-relaxed text-ink-700">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-ink-500">기관</span>
              <b>{state.orgs?.find((o) => o.id === state.activeOrg)?.name ?? '아름다운요양원'}</b>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-ink-500">평가 대상 기간</span>
              <b className="num">{termText(term)}</b>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-ink-500">열람 가능</span>
              <b>지금 ~ {evalViewUntilLabel()}</b>
            </div>
          </div>
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-ink-200 px-3 py-2">
            <input
              type="checkbox"
              checked={autoLogout}
              onChange={(e) => setAutoLogout(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-brand-600"
            />
            <span className="text-[11.5px] leading-relaxed text-ink-600">
              <b className="text-ink-800">시작과 함께 로그아웃</b> — 평가자에게 화면을 넘길 때 권장합니다. 로그아웃해도 열람 화면은 18:00까지 그대로 유지됩니다.
            </span>
          </label>
          <ul className="space-y-1 rounded-lg bg-white px-3 py-2 text-[11px] leading-relaxed text-ink-500 ring-1 ring-ink-100">
            <li>· 업무 메뉴·계정 전환·수정/삭제·자가 점검·내부 메모는 보이지 않습니다.</li>
            <li>· 이 기간에 확정·완료된 지표와 최종 서류 미리보기·출력만 제공합니다.</li>
            <li>· 종료는 대표(원장) 비밀번호로만 할 수 있습니다.</li>
          </ul>
        </div>
      </Modal>

      {/* 평가 예정일 */}
      <Modal
        open={targetOpen}
        onClose={() => setTargetOpen(false)}
        title="평가 예정일"
        sub="예정일이 지나면 준비 현황에 남은 날을 표시합니다."
        size="sm"
        footer={
          <>
            <Btn onClick={() => setTargetOpen(false)}>닫기</Btn>
            <Btn
              variant="primary"
              onClick={() => {
                update((d) => {
                  d.evalTarget = targetDraft
                })
                setTargetOpen(false)
                setFlash('평가 예정일을 저장했습니다.')
              }}
            >
              저장
            </Btn>
          </>
        }
      >
        <Inp value={targetDraft} onChange={setTargetDraft} type="date" />
      </Modal>

      {/* 지난 기간 빠진 것 */}
      <Modal
        open={pastOpen}
        onClose={() => setPastOpen(false)}
        title="지난 기간 빠진 것 (최근 3년)"
        sub="기한이 지난 지표를 최근 작성일과 함께 모았습니다."
        size="lg"
        footer={<Btn onClick={() => setPastOpen(false)}>닫기</Btn>}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="border-b border-ink-200 text-[11.5px] text-ink-500">
                <th className="px-2 py-2 font-semibold">번호</th>
                <th className="px-2 py-2 font-semibold">지표</th>
                <th className="px-2 py-2 font-semibold">주기</th>
                <th className="px-2 py-2 font-semibold">최근 작성</th>
                <th className="px-2 py-2 font-semibold">기한</th>
                <th className="px-2 py-2 font-semibold">사유</th>
              </tr>
            </thead>
            <tbody>
              {items.filter((i) => status[i.no].verdict === '부족').map((i) => (
                <tr key={i.no} className="border-b border-ink-100">
                  <td className="num px-2 py-1.5 text-[12px] font-bold text-ink-700">{i.no}</td>
                  <td className="px-2 py-1.5 text-[12px] font-semibold text-ink-800">{i.title}</td>
                  <td className="px-2 py-1.5 text-[11.5px] text-ink-500">{i.cycle}</td>
                  <td className="px-2 py-1.5 text-[11.5px] text-ink-600">{status[i.no].last ? fmtKo(status[i.no].last!) : '없음'}</td>
                  <td className={cn('px-2 py-1.5 text-[11.5px]', status[i.no].due ? 'text-danger-600' : 'text-ink-400')}>
                    {status[i.no].due ? fmtKo(status[i.no].due!) : '기한 지남'}
                  </td>
                  <td className="px-2 py-1.5 text-[11.5px] text-ink-600">{status[i.no].note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </>
  )
}
