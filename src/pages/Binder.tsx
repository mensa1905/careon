import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { PageHead } from '../components/PageHead'
import { Badge, Btn, Card, CardHead, Icon } from '../components/ui'
import { DocPreviewModal, type PreviewDoc } from '../components/DocPreview'
import { PrintPage, PrintSection, PrintTable } from '../components/PrintDocs'
import { ageOf, fmtKoFull, todayISO } from '../lib/date'
import { cn } from '../lib/cn'
import type { AppState, Resident } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 1-0 수급자 개인 편철 — 어르신 한 분 = 서류철 한 권
 *  · 요양원 표준 편철 순서(기본정보 → 기초평가 → 계획·결과 → 상담·외출·통신문·연간 → 제공현황)
 *  · 각 항목은 원래 서식(1-1·1-3·1-3-1 …)의 실제 저장 데이터를 그대로 읽어 요약한다.
 *  · [개인 편철 일괄 출력]은 표지 + 목차별 서류를 한 번에 미리보기·인쇄(기관 직인)한다.
 *  · 수급자 목록(오른쪽 패널)에서 어르신을 바꾸면 이 화면도 즉시 그 어르신 편철로 바뀐다.
 * ──────────────────────────────────────────────────────────── */

type ItemState = '완료' | '미비' | '해당없음'

interface BItem {
  key: string
  /** 연결 서식 번호 — 1-1, 1-3 … */
  no: string
  title: string
  state: ItemState
  /** 상태 사유 한 줄 */
  note: string
  /** 요약 항목 (라벨, 값) */
  facts: [string, string][]
  screen: string
  action: '수정' | '작성' | '보기'
}

interface BSection {
  id: string
  mark: string
  title: string
  sub: string
  items: BItem[]
  /** 섹션 대표 서식(첫 항목) */
  screen: string
}

interface Supply {
  key: string
  no: string
  title: string
  count: number
  unit: string
  last: string
  detail: string
  screen: string
}

interface Binder {
  r: Resident
  sections: BSection[]
  items: BItem[]
  supply: Supply[]
  done: number
  applicable: number
  pct: number
  caution: string[]
}

const STATE_STYLE: Record<ItemState, { badge: string; dot: string; label: string }> = {
  완료: { badge: 'border-brand-200 bg-brand-50 text-brand-700', dot: 'bg-brand-500', label: '완료' },
  미비: { badge: 'border-warn-200 bg-warn-50 text-warn-800', dot: 'bg-warn-500', label: '미비' },
  해당없음: { badge: 'border-ink-200 bg-ink-100 text-ink-500', dot: 'bg-ink-300', label: '해당없음' },
}

function sumOf(rec: Record<string, number> | undefined): number {
  return rec ? Object.values(rec).reduce((a, b) => a + (Number(b) || 0), 0) : 0
}

function monthOf(iso: string): string {
  return iso.slice(0, 7)
}

/** 어르신 한 분의 편철 — 화면과 인쇄가 같은 계산을 쓴다 */
function binderOf(state: AppState, rid: string, today: string): Binder {
  const r = state.residents.find((x) => x.id === rid) ?? state.residents[0]
  const year = today.slice(0, 4)
  const ym = monthOf(today)

  /* ── 1. 기본정보·입소계약 ── */
  const contract = state.contracts?.[r.id]
  const docsOk = (r.docs ?? []).filter((d) => d.state === '제공').length
  const docsTotal = (r.docs ?? []).length
  const basicOk = !!(r.name && r.birth && r.certNo && r.admitDate && r.certFrom && r.guardian?.phone)
  const signOk = !!(contract?.guardianSigned && contract?.residentSigned)

  const itemBasic: BItem = {
    key: 'basic',
    no: '1-1',
    title: '기본정보 · 입소계약서',
    state: basicOk ? '완료' : '미비',
    note: basicOk ? '인정번호·인정기간·입소일·보호자 연락처가 모두 등록됨' : '기본정보 가운데 비어 있는 항목이 있음',
    facts: [
      ['인정번호', r.certNo || '—'],
      ['인정기간', `${r.certFrom || '—'} ~ ${r.certTo || '—'}`],
      ['입소일', r.admitDate || '—'],
      ['보호자', r.guardian?.name ? `${r.guardian.name}(${r.guardian.relation}) ${r.guardian.phone}` : '—'],
    ],
    screen: 'basic',
    action: '수정',
  }

  const itemContract: BItem = {
    key: 'contract',
    no: '1-1',
    title: '표준약관 · 입소시 제공문서 · 동의서',
    state: contract && signOk && docsTotal > 0 && docsOk === docsTotal ? '완료' : '미비',
    note: !contract
      ? '표준약관(이용계약서)이 작성되지 않음'
      : !signOk
        ? '표준약관 서명(수급자·보호자) 회수 대기'
        : docsTotal === 0
          ? '입소시 제공문서 목록이 비어 있음 — 1-1 제공문서 탭에서 등록'
          : docsOk < docsTotal
            ? `제공문서 ${docsOk}/${docsTotal}종만 '제공'으로 확인됨`
            : `계약 ${contract.no} · 수급자·보호자 서명 완료`,
    facts: [
      ['계약번호', contract?.no ?? '—'],
      ['계약기간', contract ? `${contract.from} ~ ${contract.to}` : '—'],
      ['본인부담률', contract ? `${contract.copayRate}%` : '—'],
      ['서명', contract ? `수급자 ${contract.residentSigned ? '완료' : '대기'} · 보호자 ${contract.guardianSigned ? '완료' : '대기'}` : '—'],
      ['제공문서', docsTotal ? `${docsOk}/${docsTotal}종 제공` : '—'],
    ],
    screen: 'basic',
    action: contract && signOk ? '보기' : '작성',
  }

  /* ── 2. 기초평가 ── */
  const assess = state.assessments?.[r.id]?.[0]
  const fall = sumOf(assess?.fall)
  const pressure = sumOf(assess?.pressure)
  const cog = sumOf(assess?.cognition)
  const needAreas = assess?.needs?.checks ? Object.values(assess.needs.checks).filter((v) => (v ?? []).length > 0).length : 0
  const assessOk = !!(assess && (fall > 0 || pressure > 0))
  const itemAssess: BItem = {
    key: 'assess',
    no: '1-3',
    title: '기초평가 (낙상 · 욕창 · 인지 · 욕구사정)',
    state: assessOk ? '완료' : '미비',
    note: assessOk
      ? `최근 ${assess.date} ${assess.reason} 평가 · ${Math.max(0, Math.floor((Date.parse(today) - Date.parse(assess.date)) / 86400000))}일 경과`
      : '기초평가 기록이 없음 — 1-3에서 작성',
    facts: [
      ['낙상(허헌식)', `${fall}점 ${fall >= 5 ? '· 고위험' : ''}`.trim()],
      ['욕창(Braden)', `${pressure}점 ${pressure <= 18 ? '· 체위변경 대상' : ''}`.trim()],
      ['인지(CIST)', `${cog}점`],
      ['욕구사정', `${needAreas}개 영역 필요`],
    ],
    screen: 'assess',
    action: assess ? '수정' : '작성',
  }

  /* ── 3. 급여제공계획 · 결과평가 ── */
  const plan = state.plans?.[r.id]
  const result = state.results?.[r.id]
  const planOk = !!(plan && (plan.items ?? []).length > 0)
  const itemPlan: BItem = {
    key: 'plan',
    no: '1-3-1',
    title: '급여제공계획서 (보호자 동의)',
    state: planOk ? '완료' : '미비',
    note: planOk
      ? plan.agreeDate
        ? `${plan.date} 작성 · ${plan.agreeDate} 보호자 동의(${plan.agreeBy})`
        : `${plan.date} 작성 · 보호자 동의 미확인`
      : '급여제공계획서가 없음 — 1-3-1에서 작성',
    facts: [
      ['적용기간', plan ? `${plan.from} ~ ${plan.to}` : '—'],
      ['급여항목', plan ? `${(plan.items ?? []).length}개` : '—'],
      ['총괄확인', plan?.supervisor ? plan.supervisor : '—'],
      ['변경사유', plan?.changeReason || '없음'],
    ],
    screen: 'plan',
    action: plan ? '수정' : '작성',
  }

  const verdicts = result?.rows ?? []
  const achieved = verdicts.filter((v) => v.verdict === '달성').length
  const partial = verdicts.filter((v) => v.verdict === '부분달성').length
  const resultOk = !!(result && verdicts.length > 0)
  const itemResult: BItem = {
    key: 'result',
    no: '1-3-2',
    title: '급여제공결과평가 (반기)',
    state: resultOk ? '완료' : '미비',
    note: resultOk
      ? `${result.date} 평가 · 계획 반영 ${result.reflected ? '완료' : '필요'}${result.confirmed ? ' · 확정' : ''}`
      : '결과평가 기록이 없음 — 1-3-2에서 작성',
    facts: [
      ['대상기간', result ? `${result.from} ~ ${result.to}` : '—'],
      ['평가항목', resultOk ? `${verdicts.length}개` : '—'],
      ['달성', resultOk ? `달성 ${achieved} · 부분달성 ${partial}` : '—'],
      ['재작성', result?.checks?.rewrite || '—'],
    ],
    screen: 'result',
    action: result ? '수정' : '작성',
  }

  /* ── 4. 상담 · 외출 · 가정통신문 · 연간 ── */
  const counsel = (state.counsel ?? []).filter((c) => c.rid === r.id).slice().sort((a, b) => b.date.localeCompare(a.date))
  const itemCounsel: BItem = {
    key: 'counsel',
    no: '1-4',
    title: '상담일지 · 면담일지',
    state: counsel.length ? '완료' : '미비',
    note: counsel.length
      ? `최근 ${counsel[0].date} ${counsel[0].kind}(${counsel[0].target}) · 올해 ${counsel.filter((c) => c.date.startsWith(year)).length}건`
      : '상담 기록이 없음 — 1-4에서 작성',
    facts: [
      ['최근 상담', counsel.length ? `${counsel[0].date}` : '—'],
      ['상담 건수', `전체 ${counsel.length}건`],
      ['급여 반영', counsel.length ? (counsel[0].reflected ? '반영됨' : '미반영') : '—'],
      ['담당', counsel.length ? state.staff.find((s) => s.id === counsel[0].staffId)?.name ?? counsel[0].staffId : '—'],
    ],
    screen: 'counsel',
    action: counsel.length ? '수정' : '작성',
  }

  const outings = (state.records?.['m-1-5'] ?? [])
    .filter((x) => x.rid === r.id)
    .slice()
    .sort((a, b) => String(b.values.outDate ?? '').localeCompare(String(a.values.outDate ?? '')))
  const openOuting = outings.find((o) => !o.values.backDate)
  const itemOuting: BItem = {
    key: 'outing',
    no: '1-5',
    title: '외출 · 외박 · 병원 입퇴원 대장',
    state: outings.length ? (openOuting ? '미비' : '완료') : '해당없음',
    note: openOuting
      ? `${openOuting.values.outDate} ${openOuting.values.kind} 중 — 귀원 확인 필요`
      : outings.length
        ? `최근 ${outings[0].values.outDate} ${outings[0].values.kind}(${outings[0].values.place || '—'})`
        : '외출·외박 기록 없음 (대장 해당 없음)',
    facts: [
      ['전체 건수', `${outings.length}건`],
      ['최근 외출', outings.length ? `${outings[0].values.outDate}` : '—'],
      ['현황', r.status],
      ['동의', outings.length ? outings[0].values.agree ?? '—' : '—'],
    ],
    screen: 'm-1-5',
    action: outings.length ? '수정' : '작성',
  }

  const letters = (state.letters ?? [])
    .filter((l) => l.scope === '전체' || (l.rids ?? []).includes(r.id))
    .slice()
    .sort((a, b) => b.month.localeCompare(a.month))
  const sentLetters = letters.filter((l) => l.sentAt)
  const personalLetter = letters.find((l) => l.personal?.[r.id])
  const itemLetter: BItem = {
    key: 'letter',
    no: '1-6',
    title: '가정통신문 (발송·수신 확인)',
    state: sentLetters.length ? '완료' : '미비',
    note: sentLetters.length
      ? `최근 ${sentLetters[0].month} 「${sentLetters[0].title}」 ${sentLetters[0].sentAt.slice(0, 10)} 발송`
      : '발송한 가정통신문이 없음 — 1-6에서 작성·발송',
    facts: [
      ['발송 건수', `${sentLetters.length}건`],
      ['개별 안내문', personalLetter ? personalLetter.month : '없음'],
      ['수신 확인', sentLetters.length ? `${(sentLetters[0].receipts ?? []).filter((x) => x.rid === r.id && x.confirmedAt).length ? '확인' : '미확인'}` : '—'],
      ['채널', sentLetters.length ? sentLetters[0].channel : '—'],
    ],
    screen: 'm-1-6',
    action: '보기',
  }

  const annual = state.annuals?.[`${year}|${r.id}`]
  const annualOk = !!(annual && annual.checkupDate && annual.rightsDate)
  const itemAnnual: BItem = {
    key: 'annual',
    no: '1-7',
    title: '연간 현황 (건강검진·예방접종·인권교육)',
    state: annualOk ? '완료' : '미비',
    note: !annual
      ? `${year}년 연간 현황이 없음 — 1-7에서 작성`
      : !annual.checkupDate
        ? '건강검진 미실시 — 1-7에서 보완'
        : annual.rightsDate
          ? `${year}년 건강검진 ${annual.checkupResult} · 인권교육 ${annual.rightsDate}`
          : '노인인권 교육일 미기록',
    facts: [
      ['건강검진', annual?.checkupDate ? `${annual.checkupDate} ${annual.checkupResult}` : '미실시'],
      ['독감접종', annual?.fluDate || '—'],
      ['폐렴접종', annual?.pneumoDate || '—'],
      ['인권교육', annual?.rightsDate ? `${annual.rightsDate} ${annual.rightsMethod}` : '—'],
    ],
    screen: 'm-1-7',
    action: annual ? '수정' : '작성',
  }

  /* ── 5. 제공 현황 (이번 달 기록) ── */
  const careDays = Object.keys(state.care ?? {}).filter((k) => k.startsWith(`${r.id}|${ym}`))
  const careLast = careDays.slice().sort().at(-1)?.split('|')[1] ?? ''
  const careTotal = careDays.reduce((n, k) => n + Object.values(state.care[k].marks ?? {}).filter((v) => v === '✓' || v === '●').length, 0)

  const nurseDays = Object.keys(state.nurse ?? {}).filter((k) => k.startsWith(`${r.id}|${ym}`))
  const nurseLast = nurseDays.slice().sort().at(-1)?.split('|')[1] ?? ''
  const meds = (state.meds ?? []).filter((m) => m.rid === r.id && (!m.to || m.to >= today))

  const therScheds = (state.therapyScheds ?? []).filter((s) => s.rid === r.id)
  const therRecords = therScheds.flatMap((s) =>
    Object.entries(state.therapyRecords ?? {})
      .filter(([k, v]) => k.startsWith(`${s.id}|`) && v.present === '제공')
      .map(([k, v]) => ({ date: k.split('|')[1], content: v.content, method: s.method })),
  )
  const therMonth = therRecords.filter((t) => t.date.startsWith(ym)).length
  const therLast = therRecords.map((t) => t.date).sort().at(-1) ?? ''

  const progLogs = Object.entries(state.programLogs ?? {})
    .filter(([, v]) => (v.participants ?? []).includes(r.id) && v.done)
    .map(([k, v]) => ({ date: k.split('|')[1], content: v.content }))
    .sort((a, b) => b.date.localeCompare(a.date))
  const progMonth = progLogs.filter((p) => p.date.startsWith(ym)).length

  const supply: Supply[] = [
    {
      key: 'care',
      no: '2-1',
      title: '요양급여 제공기록',
      count: careDays.length,
      unit: '일',
      last: careLast,
      detail: careDays.length ? `서비스 기록 ${careTotal.toLocaleString('ko-KR')}칸` : '이번 달 기록 없음',
      screen: 'care',
    },
    {
      key: 'nurse',
      no: '3-1',
      title: '간호급여 제공기록',
      count: nurseDays.length,
      unit: '일',
      last: nurseLast,
      detail: meds.length ? `현재 투약 ${meds.length}건` : nurseDays.length ? '활력·간호 기록' : '이번 달 기록 없음',
      screen: 'nurse',
    },
    {
      key: 'therapy',
      no: '4-1',
      title: '물리(작업)치료',
      count: therMonth,
      unit: '회',
      last: therLast,
      detail: therScheds.length ? `주간 일정 ${therScheds.length}회 (계획 4-2)` : '치료 일정 없음',
      screen: 'therRec',
    },
    {
      key: 'program',
      no: '5-1',
      title: '프로그램 참여',
      count: progMonth,
      unit: '회',
      last: progLogs[0]?.date ?? '',
      detail: progLogs.length ? `누적 ${progLogs.length}회 참여` : '참여 기록 없음',
      screen: 'progRec',
    },
  ]

  /* ── 주의사항 칩 ── */
  const caution: string[] = []
  if (r.posture !== '활동') caution.push(r.posture)
  if (r.disease?.includes('욕창') || pressure <= 18) caution.push('욕창 주의')
  if (r.foley) caution.push('유치도뇨')
  if (r.ltube) caution.push('L-tube')
  if (meds.length) caution.push(`투약 ${meds.length}건`)
  if (fall >= 5) caution.push('낙상 고위험')
  if (r.status === '외출중') caution.push('외출 중')

  const sections: BSection[] = [
    {
      id: 's1',
      mark: '①',
      title: '기본정보 · 입소계약 · 표준약관 · 동의서',
      sub: '1-1 수급자 정보관리 · 표준약관 탭 연동',
      items: [itemBasic, itemContract],
      screen: 'basic',
    },
    {
      id: 's2',
      mark: '②',
      title: '기초평가 (낙상 · 욕창 · 인지 · 욕구사정)',
      sub: '1-3 기초평가 관리 연동',
      items: [itemAssess],
      screen: 'assess',
    },
    {
      id: 's3',
      mark: '③',
      title: '급여제공계획 · 급여제공결과평가',
      sub: '1-3-1 계획 · 1-3-2 결과평가 연동',
      items: [itemPlan, itemResult],
      screen: 'plan',
    },
    {
      id: 's4',
      mark: '④',
      title: '상담 · 외출·외박 · 가정통신문 · 연간현황',
      sub: '1-4 · 1-5 · 1-6 · 1-7 연동',
      items: [itemCounsel, itemOuting, itemLetter, itemAnnual],
      screen: 'counsel',
    },
  ]

  const items = sections.flatMap((s) => s.items)
  const done = items.filter((i) => i.state === '완료').length
  const applicable = items.filter((i) => i.state !== '해당없음').length
  const pct = applicable ? Math.round((done / applicable) * 100) : 100

  return { r, sections, items, supply, done, applicable, pct, caution }
}

/* ───────── 작은 표시 부품 ───────── */

function StateChip({ state }: { state: ItemState }) {
  const s = STATE_STYLE[state]
  return (
    <span className={cn('chip', s.badge)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', s.dot)} />
      {s.label}
    </span>
  )
}

function FactList({ facts }: { facts: [string, string][] }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
      {facts.map(([k, v]) => (
        <span key={k} className="flex items-baseline gap-1 text-[11.5px] text-ink-500">
          <span className="font-semibold text-ink-400">{k}</span>
          <span className="num font-semibold text-ink-700">{v}</span>
        </span>
      ))}
    </div>
  )
}

/* ───────── 화면 ───────── */

export function BinderPage() {
  const { state, rid, setRid, go } = useStore()
  const today = todayISO()
  const [preview, setPreview] = useState(false)
  const binder = useMemo(() => binderOf(state, rid, today), [state, rid, today])
  /* 수급자 칩에는 각 어르신의 완비율을 함께 보여 준다 — 서류가 빈 어르신을 한눈에 */
  const chips = useMemo(
    () =>
      state.residents
        .filter((x) => x.status !== '퇴소')
        .map((x) => {
          const b = binderOf(state, x.id, today)
          return { id: x.id, name: x.name, pct: b.pct, done: b.done, total: b.applicable }
        }),
    [state, today],
  )

  const r = binder.r
  const docs = useMemo(() => printDocs(state, binder, today), [state, binder, today])

  const scrollTo = (id: string) => {
    document.getElementById(`binder-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <PageHead
        no="1-0"
        title="수급자 개인 편철"
        desc="어르신 한 분의 서류를 평가 순서대로 한 권에 모았습니다. 오른쪽 수급자 목록에서 어르신을 바꾸면 이 편철도 바로 그 어르신 것으로 바뀝니다."
        sign={false}
        actions={
          <>
            <Btn variant="primary" onClick={() => setPreview(true)}>
              <Icon.print className="h-4 w-4" /> 개인 편철 일괄 출력
            </Btn>
          </>
        }
      />

      {/* 수급자 선택 — 칩을 누르면 그 어르신 편철로 즉시 전환 */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-2.5 py-2">
        <span className="mr-0.5 flex items-center gap-1 text-[11.5px] font-bold text-ink-400">
          <Icon.user className="h-3.5 w-3.5" /> 수급자
        </span>
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5">
          {chips.map((c) => (
            <button
              key={c.id}
              onClick={() => setRid(c.id)}
              title={`${c.name} 개인 편철 — ${c.done}/${c.total} 항목 완료`}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-[12px] font-bold transition',
                c.id === r.id
                  ? 'border-brand-400 bg-brand-50 text-brand-800 shadow-[inset_0_0_0_1px_rgba(5,148,112,0.15)]'
                  : 'border-ink-200 bg-white text-ink-600 hover:border-brand-200 hover:bg-ink-50',
              )}
            >
              {c.name}
              <span
                className={cn(
                  'num rounded px-1 text-[10px] font-extrabold',
                  c.pct === 100 ? 'bg-brand-100 text-brand-700' : 'bg-warn-50 text-warn-700',
                )}
              >
                {c.done}/{c.total}
              </span>
            </button>
          ))}
        </div>
        <span className="hidden shrink-0 text-[11px] text-ink-400 sm:inline">번호는 완료/대상 항목</span>
      </div>

      {/* 표지 — 인적사항 + 주의사항 + 완비율 */}
      <Card className="mb-4">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_288px]">
          <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-500 text-[15px] font-extrabold text-white">
                {r.name.replace('어', '')}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[19px] font-extrabold tracking-tight text-ink-900">{r.name}</span>
                  <Badge tone="blue">{r.grade}</Badge>
                  <Badge tone={r.status === '입소중' ? 'brand' : r.status === '외출중' ? 'warn' : 'gray'}>{r.status}</Badge>
                </div>
                <div className="mt-0.5 text-[12px] text-ink-500">
                  {r.birth} (만 {ageOf(r.birth)}세) · {r.gender} · {r.room} · 담당{' '}
                  {state.staff.find((s) => s.id === r.staffId)?.name ?? r.staffId}
                </div>
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <span className="chip border-ink-200 bg-white text-ink-600">인정 {r.certFrom} ~ {r.certTo}</span>
                <span className="chip border-ink-200 bg-white text-ink-600">입소 {r.admitDate}</span>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-ink-200 bg-ink-50/60 px-3 py-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-bold text-ink-500">
                <Icon.alert className="h-3.5 w-3.5 text-warn-500" /> 주요 주의사항
              </div>
              <div className="flex flex-wrap gap-1.5">
                {binder.caution.length ? (
                  binder.caution.map((c) => (
                    <span key={c} className="chip border-warn-200 bg-warn-50 text-warn-800">
                      {c}
                    </span>
                  ))
                ) : (
                  <span className="text-[11.5px] text-ink-400">특이 주의사항 없음</span>
                )}
              </div>
              <div className="mt-2 text-[11.5px] leading-relaxed text-ink-500">
                <b className="text-ink-700">질환</b> {r.disease || '—'}
                {r.note ? (
                  <>
                    {' '}
                    · <b className="text-ink-700">특이</b> {r.note}
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="border-t border-ink-200 bg-brand-50/40 p-4 sm:p-5 lg:border-l lg:border-t-0">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] font-bold text-ink-600">편철 완비율</span>
              <span className="num text-[24px] font-extrabold leading-none text-brand-700">{binder.pct}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-ink-200">
              <div
                className={cn('h-full rounded-full transition-all', binder.pct === 100 ? 'bg-brand-500' : 'bg-warn-400')}
                style={{ width: `${binder.pct}%` }}
              />
            </div>
            <div className="mt-2 text-[12.5px] font-bold text-ink-800">
              {binder.done}/{binder.applicable} 항목 완료
              {binder.done < binder.applicable ? (
                <span className="ml-1 font-semibold text-warn-700">· {binder.applicable - binder.done}건 보완 필요</span>
              ) : (
                <span className="ml-1 font-semibold text-brand-700">· 평가 제출 가능</span>
              )}
            </div>
            <div className="mt-1 text-[11px] text-ink-400">
              대상 항목 {binder.applicable}개 기준 · 외출·외박처럼 기록이 없어 해당 없는 항목은 빼고 셉니다.
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {(['완료', '미비', '해당없음'] as ItemState[]).map((s) => (
                <div key={s} className="rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-center">
                  <div className="num text-[15px] font-extrabold text-ink-800">
                    {binder.items.filter((i) => i.state === s).length}
                  </div>
                  <div className="text-[10.5px] font-semibold text-ink-400">{s}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* 목차 — 누르면 그 섹션으로 이동 */}
      <Card className="mb-4">
        <CardHead
          title="편철 목차"
          sub={`${r.name} · 표준 편철 ${binder.items.length}종 + 제공현황`}
          icon={<Icon.grid />}
          right={
            <span className="text-[11.5px] font-semibold text-ink-400">
              {binder.done}/{binder.applicable} 완료 · {fmtKoFull(today)} 기준
            </span>
          }
        />
        <div className="grid gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-2 xl:grid-cols-3">
          {binder.sections.flatMap((s) => s.items.map((it) => ({ ...it, mark: s.mark, sec: s.id }))).map((it) => (
            <button
              key={it.key}
              onClick={() => scrollTo(it.sec)}
              className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition hover:bg-ink-50"
              title={`${it.title} — ${it.state} (${it.note})`}
            >
              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', STATE_STYLE[it.state].dot)} />
              <span className="num w-[34px] shrink-0 text-[10.5px] font-bold text-ink-400">{it.no}</span>
              <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-ink-700">{it.title}</span>
              <span
                className={cn(
                  'shrink-0 rounded px-1 text-[10px] font-bold',
                  it.state === '완료'
                    ? 'bg-brand-50 text-brand-700'
                    : it.state === '미비'
                      ? 'bg-warn-50 text-warn-700'
                      : 'bg-ink-100 text-ink-400',
                )}
              >
                {it.state === '해당없음' ? '해당없음' : it.state}
              </span>
            </button>
          ))}
          <button
            onClick={() => scrollTo('s5')}
            className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition hover:bg-ink-50"
            title="요양·간호·물리치료·프로그램 제공 현황"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" />
            <span className="num w-[34px] shrink-0 text-[10.5px] font-bold text-ink-400">2-1~</span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-ink-700">요양·간호·치료·프로그램 제공 현황</span>
            <span className="shrink-0 rounded bg-ink-100 px-1 text-[10px] font-bold text-ink-500">연동</span>
          </button>
        </div>
      </Card>

      {/* 섹션 본문 */}
      <div className="grid gap-4">
        {binder.sections.map((sec) => (
          <Card key={sec.id} className="scroll-mt-3" >
            <div id={`binder-${sec.id}`} className="scroll-mt-3" />
            <CardHead
              title={
                <span className="flex items-center gap-1.5">
                  <span className="text-[13px] text-brand-600">{sec.mark}</span>
                  {sec.title}
                </span>
              }
              sub={sec.sub}
              icon={<Icon.doc />}
              right={
                <Btn size="sm" onClick={() => go(sec.screen)}>
                  해당 서식에서 보기
                  <Icon.chevron className="h-3.5 w-3.5" />
                </Btn>
              }
            />
            <div className="divide-y divide-ink-100">
              {sec.items.map((it) => (
                <div key={it.key} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="num rounded bg-ink-100 px-1.5 py-[1px] text-[10.5px] font-bold text-ink-500">{it.no}</span>
                      <span className="text-[13.5px] font-bold text-ink-900">{it.title}</span>
                      <StateChip state={it.state} />
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-relaxed text-ink-500">{it.note}</div>
                    <FactList facts={it.facts} />
                  </div>
                  <Btn
                    size="sm"
                    className="justify-self-start sm:justify-self-end"
                    onClick={() => {
                      setRid(r.id)
                      go(it.screen)
                    }}
                  >
                    <Icon.pen className="h-3.5 w-3.5" /> 해당 서식에서 {it.action}
                  </Btn>
                </div>
              ))}
            </div>
          </Card>
        ))}

        {/* ⑤ 제공 현황 */}
        <Card>
          <div id="binder-s5" className="scroll-mt-3" />
          <CardHead
            title={
              <span className="flex items-center gap-1.5">
                <span className="text-[13px] text-brand-600">⑤</span>
                요양 · 간호 · 물리치료 · 프로그램 제공 현황
              </span>
            }
            sub="2-1 · 3-1 · 4-1 · 5-1 기록 연동 · 이번 달 기준"
            icon={<Icon.history />}
            right={<span className="text-[11.5px] font-semibold text-ink-400">{today.slice(0, 7)}</span>}
          />
          <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-4">
            {binder.supply.map((s) => (
              <div key={s.key} className="rounded-xl border border-ink-200 bg-white p-3">
                <div className="flex items-center justify-between">
                  <span className="num rounded bg-ink-100 px-1.5 py-[1px] text-[10.5px] font-bold text-ink-500">{s.no}</span>
                  <span
                    className={cn(
                      'rounded px-1 py-[1px] text-[10px] font-bold',
                      s.count ? 'bg-brand-50 text-brand-700' : 'bg-warn-50 text-warn-700',
                    )}
                  >
                    {s.count ? '기록 있음' : '기록 없음'}
                  </span>
                </div>
                <div className="mt-1.5 text-[12.5px] font-bold text-ink-800">{s.title}</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="num text-[21px] font-extrabold leading-none text-ink-900">{s.count}</span>
                  <span className="text-[11.5px] font-semibold text-ink-400">{s.unit} / 이번 달</span>
                </div>
                <div className="mt-1 text-[11px] text-ink-500">{s.detail}</div>
                <div className="mt-1 text-[11px] text-ink-400">최근 {s.last || '—'}</div>
                <button
                  onClick={() => {
                    setRid(r.id)
                    go(s.screen)
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-ink-200 px-2 py-1 text-[11.5px] font-bold text-ink-600 transition hover:border-brand-300 hover:text-brand-700"
                >
                  기록 열기 <Icon.chevron className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="border-t border-ink-100 px-4 py-2.5 text-[11.5px] leading-relaxed text-ink-400">
            제공 기록은 날마다 쌓이는 대장이라 편철 완비율에는 넣지 않고, 이번 달 기록이 있는지만 보여 줍니다.
            평가 때는 <b className="text-ink-600">[개인 편철 일괄 출력]</b>으로 표지와 함께 한 번에 인쇄합니다.
          </div>
        </Card>
      </div>

      <DocPreviewModal
        open={preview}
        onClose={() => setPreview(false)}
        docs={docs}
        title={`${r.name} 개인 편철 일괄 출력`}
        sub={`표지 + 목차별 서류 ${docs.length}장 · 확인 후 인쇄하거나 PDF로 저장합니다.`}
      />
    </>
  )
}

/* ───────── 인쇄물 ───────── */

function printDocs(state: AppState, b: Binder, today: string): PreviewDoc[] {
  const r = b.r
  const contract = state.contracts?.[r.id]
  const assess = state.assessments?.[r.id]?.[0]
  const plan = state.plans?.[r.id]
  const result = state.results?.[r.id]
  const counsel = (state.counsel ?? []).filter((c) => c.rid === r.id).slice().sort((a, b2) => b2.date.localeCompare(a.date))
  const outings = (state.records?.['m-1-5'] ?? [])
    .filter((x) => x.rid === r.id)
    .slice()
    .sort((a, b2) => String(b2.values.outDate ?? '').localeCompare(String(a.values.outDate ?? '')))
  const letters = (state.letters ?? [])
    .filter((l) => l.scope === '전체' || (l.rids ?? []).includes(r.id))
    .slice()
    .sort((a, b2) => b2.month.localeCompare(a.month))
  const year = today.slice(0, 4)
  const annual = state.annuals?.[`${year}|${r.id}`]
  const head = `${r.name} · ${r.birth} · ${r.grade} · ${r.room} · 입소 ${r.admitDate}`

  const cover = (
    <PrintPage title="수급자 개인 편철" sub={`${b.done}/${b.applicable} 항목 완료 · 기준일 ${today}`} seal={['org']} sign={false}>
      <div className="rounded border-2 border-black px-4 py-3">
        <div className="text-center">
          <div className="text-[9px] tracking-[0.4em] text-neutral-600">개 인 편 철</div>
          <div className="mt-1 text-[26px] font-bold leading-tight">{r.name}</div>
          <div className="mt-0.5 text-[10px] text-neutral-600">
            {r.grade} · {r.room} · {r.status}
          </div>
        </div>
        <div className="mt-4">
          <PrintTable
            head={['성명', '생년월일', '인정등급', '인정번호', '인정기간']}
            rows={[[r.name, r.birth, r.grade, r.certNo, `${r.certFrom} ~ ${r.certTo}`]]}
          />
        </div>
        <div className="mt-1.5">
          <PrintTable
            head={['입소일', '생활실', '담당 직원', '보호자', '연락처']}
            rows={[
              [
                r.admitDate,
                r.room,
                state.staff.find((s) => s.id === r.staffId)?.name ?? r.staffId,
                `${r.guardian?.name ?? '—'}(${r.guardian?.relation ?? '—'})`,
                r.guardian?.phone ?? '—',
              ],
            ]}
          />
        </div>
        <div className="mt-1.5">
          <PrintTable head={['주요질환', '주의사항']} rows={[[r.disease || '—', b.caution.join(' · ') || '없음']]} />
        </div>
        <div className="mb-1 mt-4 text-[11px] font-bold">편철 목차</div>
        <PrintTable
          head={['번호', '편철 항목', '연결 서식', '상태', '확인']}
          widths={['8%', '46%', '14%', '14%', '18%']}
          rows={[
            ...b.items.map((it, i) => [String(i + 1), it.title, it.no, it.state, '']),
            ['', '요양·간호·물리치료·프로그램 제공 현황(이번 달)', '2-1 외', '연동', ''],
          ]}
        />
        <div className="mt-3 flex items-end justify-between">
          <div className="text-[10px] leading-relaxed">
            편철 완비율 <b>{b.done}/{b.applicable}</b> 항목 완료 ({b.pct}%) · 해당없음{' '}
            {b.items.filter((i) => i.state === '해당없음').length}건
            <br />
            작성일 {today} · 아름다운요양원
          </div>
          <div className="text-[10px]">
            <div className="flex gap-8 border-b border-black pb-6">담당자 서명</div>
            <div className="mt-1 text-center text-[8.5px] text-neutral-500">시설장 확인</div>
          </div>
        </div>
      </div>
    </PrintPage>
  )

  const basic = (
    <PrintPage title="수급자 기본정보 · 입소계약 확인서" sub={head} sign={false}>
      <PrintSection title="인적사항 · 급여 인정">
        <PrintTable
          head={['성명', '생년월일', '성별', '인정등급', '인정번호', '인정기간', '입소일', '생활실']}
          rows={[[r.name, r.birth, r.gender, r.grade, r.certNo, `${r.certFrom} ~ ${r.certTo}`, r.admitDate, r.room]]}
        />
      </PrintSection>
      <PrintSection title="건강 · 돌봄 특이사항">
        <PrintTable
          head={['주요질환', '자세', '관 관리', '식사형태', '기능별 식이', '배설', '치아']}
          rows={[
            [
              r.disease || '—',
              r.posture,
              [r.foley ? '유치도뇨' : '', r.ltube ? 'L-tube' : ''].filter(Boolean).join(' · ') || '없음',
              r.mealForm,
              r.dietKind,
              r.bowel,
              r.teeth,
            ],
          ]}
        />
        <p className="mt-1 whitespace-pre-wrap">{r.note || '—'}</p>
      </PrintSection>
      <PrintSection title="보호자 · 담당">
        <PrintTable
          head={['보호자', '관계', '연락처', '담당 직원']}
          rows={[[r.guardian?.name ?? '—', r.guardian?.relation ?? '—', r.guardian?.phone ?? '—', state.staff.find((s) => s.id === r.staffId)?.name ?? r.staffId]]}
        />
      </PrintSection>
      <PrintSection title="입소계약(표준약관) 요약">
        <PrintTable
          head={['계약번호', '계약기간', '급여종류', '본인부담률', '비급여', '수급자 서명', '보호자 서명']}
          rows={[
            [
              contract?.no ?? '미작성',
              contract ? `${contract.from} ~ ${contract.to}` : '—',
              contract?.serviceType ?? '—',
              contract ? `${contract.copayRate}%` : '—',
              contract?.extraFee && contract.extraFee !== '0' ? `${Number(contract.extraFee).toLocaleString('ko-KR')}원` : '없음',
              contract ? (contract.residentSigned ? '완료' : '대기') : '—',
              contract ? (contract.guardianSigned ? '완료' : '대기') : '—',
            ],
          ]}
        />
      </PrintSection>
    </PrintPage>
  )

  const contractDoc = (
    <PrintPage title="표준약관 · 입소시 제공문서 · 동의서" sub={head} sign={false}>
      <PrintSection title="제공문서 확인">
        <PrintTable
          head={['구분', '문서', '제공 상태', '확인']}
          rows={(r.docs ?? []).map((d) => ['입소시 제공문서', d.label, d.state, d.state === '제공' ? '제공 완료' : '미비'])}
        />
      </PrintSection>
      <PrintSection title="동의 · 서명">
        <PrintTable
          head={['문서', '서명자', '서명 상태', '일자']}
          rows={[
            ['장기요양급여 이용계약서(표준약관)', `${r.name}`, contract?.residentSigned ? '서명 완료' : '미서명', contract?.date ?? '—'],
            ['장기요양급여 이용계약서(표준약관)', `${r.guardian?.name ?? '보호자'}(${r.guardian?.relation ?? '—'})`, contract?.guardianSigned ? '서명 완료' : '미서명', contract?.date ?? '—'],
            ['개인정보 수집·이용 동의서', `${r.guardian?.name ?? '보호자'}`, (r.docs ?? []).find((d) => d.key === 'privacy')?.state === '제공' ? '동의 완료' : '확인 필요', r.admitDate],
          ]}
        />
      </PrintSection>
      <p className="mt-2 text-[9.5px] leading-relaxed text-neutral-600">
        ※ 서명 원본은 10-12 전자서명·보호자 서명에 보관되어 있으며, 이 장은 편철 확인용 요약입니다.
      </p>
    </PrintPage>
  )

  const assessDoc = (
    <PrintPage title="기초평가 기록 확인서" sub={`${head} · 최근 평가 ${assess?.date ?? '없음'}`} sign={false}>
      {assess ? (
        <>
          <PrintSection title="평가 개요">
            <PrintTable
              head={['평가연도', '평가일', '구분', '작성자', '낙상(허헌식)', '욕창(Braden)', '인지(CIST)']}
              rows={[
                [
                  String(assess.year),
                  assess.date,
                  assess.reason,
                  assess.author,
                  `${sumOf(assess.fall)}점`,
                  `${sumOf(assess.pressure)}점`,
                  `${sumOf(assess.cognition)}점`,
                ],
              ]}
            />
          </PrintSection>
          <PrintSection title="욕구사정 영역별 판단">
            <PrintTable
              head={['영역', '필요 판정', '판단근거']}
              rows={Object.entries(assess.needs?.checks ?? {}).map(([k, v]) => [k, (v ?? []).length ? (v ?? []).join(', ') : '해당 없음', assess.needs?.basis?.[k] ?? ''])}
            />
          </PrintSection>
          {assess.summary ? <PrintSection title="종합 소견">{assess.summary}</PrintSection> : null}
        </>
      ) : (
        <p className="text-[11px]">기초평가 기록이 없습니다.</p>
      )}
    </PrintPage>
  )

  const planDoc = (
    <PrintPage title="급여제공계획서 확인" sub={`${head} · ${plan ? `${plan.from} ~ ${plan.to}` : '미작성'}`} wide sign={false}>
      {plan ? (
        <>
          <PrintSection title="계획 개요">
            <PrintTable
              head={['작성일', '적용기간', '변경사유', '총괄확인자', '보호자 동의', '동의일']}
              rows={[[plan.date, `${plan.from} ~ ${plan.to}`, plan.changeReason || '해당 없음', plan.supervisor, `${plan.agreeBy || '—'}(${plan.agreeRel || '—'})`, plan.agreeDate || '미확인']]}
            />
          </PrintSection>
          <PrintSection title="목표 · 종합의견">
            <div className="whitespace-pre-wrap">{plan.goal || '—'}</div>
            <div className="mt-1 whitespace-pre-wrap">{plan.opinion || '—'}</div>
          </PrintSection>
          <PrintSection title="필요영역별 제공계획">
            <PrintTable
              head={['필요영역', '급여항목', '장기요양 필요내용', '세부제공내용', '주기', '횟수', '시간(분)']}
              widths={['16%', '12%', '20%', '32%', '8%', '5%', '7%']}
              rows={(plan.items ?? []).map((i) => [i.area, i.group, i.need, i.detail, i.cycle, i.count, i.minutes])}
            />
          </PrintSection>
        </>
      ) : (
        <p className="text-[11px]">급여제공계획서가 없습니다.</p>
      )}
    </PrintPage>
  )

  const resultDoc = (
    <PrintPage title="급여제공결과평가 확인서" sub={`${head} · ${result ? `${result.from} ~ ${result.to}` : '미작성'}`} wide sign={false}>
      {result ? (
        <>
          <PrintSection title="평가 개요">
            <PrintTable
              head={['평가일', '대상기간', '계획 수립일', '작성자', '계획 반영', '확정']}
              rows={[[result.date, `${result.from} ~ ${result.to}`, result.planDate, result.author, result.reflected ? `반영(${result.reflectedDate || '—'})` : '미반영', result.confirmed ? '확정' : '미확정']]}
            />
          </PrintSection>
          <PrintSection title="항목별 평가">
            <PrintTable
              head={['필요영역', '계획', '평가 결과', '판정']}
              widths={['16%', '30%', '42%', '12%']}
              rows={(result.rows ?? []).map((row) => [row.area, row.plan, row.result, row.verdict])}
            />
          </PrintSection>
          <PrintSection title="총평">{result.opinion || '—'}</PrintSection>
          <PrintSection title="체크사항">
            <PrintTable
              head={['기능상태에 맞는 급여', '욕구 반영', '상태 변화', '계획 재작성']}
              rows={[[(result.checks?.services ?? []).join(', '), result.checks?.needReflected ?? '—', result.checks?.stateChange ?? '—', result.checks?.rewrite ?? '—']]}
            />
          </PrintSection>
        </>
      ) : (
        <p className="text-[11px]">급여제공결과평가 기록이 없습니다.</p>
      )}
    </PrintPage>
  )

  const counselDoc = (
    <PrintPage title="상담일지 · 면담일지 목록" sub={`${head} · ${counsel.length}건`} sign={false}>
      <PrintTable
        head={['일자', '시간', '구분', '대상', '방법', '상담내용', '조치내용', '급여반영']}
        widths={['10%', '9%', '8%', '8%', '8%', '29%', '22%', '6%']}
        rows={counsel.slice(0, 20).map((c) => [
          c.date,
          c.unavailable ? '—' : `${c.start}~${c.end}`,
          c.kind,
          `${c.target}(${c.relation})`,
          c.method,
          c.content,
          c.action,
          c.reflected ? '반영' : '—',
        ])}
      />
      {!counsel.length ? <p className="mt-2 text-[11px]">상담 기록이 없습니다.</p> : null}
      <p className="mt-2 text-[9px] text-neutral-600">※ 최근 20건까지 수록. 전체 기록은 1-4 상담일지에서 확인합니다.</p>
    </PrintPage>
  )

  const outingDoc = (
    <PrintPage title="외출 · 외박 · 병원 입퇴원 대장" sub={`${head} · ${outings.length}건`} sign={false}>
      <PrintTable
        head={['구분', '외출일', '출발', '복귀일', '복귀', '목적', '장소·병원', '보호자 동의']}
        widths={['11%', '11%', '8%', '11%', '8%', '22%', '16%', '13%']}
        rows={outings.slice(0, 20).map((o) => [
          o.values.kind ?? '',
          o.values.outDate ?? '',
          o.values.outTime ?? '',
          o.values.backDate || '미복귀',
          o.values.backTime || '—',
          o.values.purpose ?? '',
          o.values.place || o.values.hospital || '—',
          o.values.agree ?? '—',
        ])}
      />
      {!outings.length ? <p className="mt-2 text-[11px]">외출·외박 기록이 없습니다(대장 해당 없음).</p> : null}
    </PrintPage>
  )

  const letterDoc = (
    <PrintPage title="가정통신문 발송 · 개별 안내 확인" sub={`${head} · 발송 ${letters.filter((l) => l.sentAt).length}건`} sign={false}>
      <PrintTable
        head={['발송월', '제목', '발송일시', '채널', '수신 확인', '개별 안내']}
        widths={['10%', '34%', '16%', '14%', '12%', '14%']}
        rows={letters.slice(0, 12).map((l) => {
          const rc = (l.receipts ?? []).find((x) => x.rid === r.id)
          return [
            l.month,
            l.title,
            l.sentAt || '미발송',
            l.channel,
            rc?.confirmedAt ? '확인' : l.sentAt ? '미확인' : '—',
            l.personal?.[r.id] ?? '—',
          ]
        })}
      />
      {!letters.length ? <p className="mt-2 text-[11px]">가정통신문 기록이 없습니다.</p> : null}
    </PrintPage>
  )

  const annualDoc = (
    <PrintPage title="수급자 연간 현황 (건강검진 · 예방접종 · 인권교육)" sub={`${head} · ${year}년`} sign={false}>
      <PrintTable
        head={['건강검진일', '검진기관', '결과', '독감접종', '폐렴접종', '코로나19', '인권교육일', '교육방법']}
        rows={[
          [
            annual?.checkupDate || '미실시',
            annual?.checkupPlace || '—',
            annual?.checkupResult || '—',
            annual?.fluDate || '—',
            annual?.pneumoDate || '—',
            annual?.covidDate || '—',
            annual?.rightsDate || '—',
            annual?.rightsMethod || '—',
          ],
        ]}
      />
      {annual?.memo ? <p className="mt-2 text-[10px]">비고: {annual.memo}</p> : null}
      <p className="mt-2 text-[9px] text-neutral-600">※ 검진 결과지는 1-7 수급자 연간 현황에 원본이 보관되어 있습니다.</p>
    </PrintPage>
  )

  const supplyDoc = (
    <PrintPage title="요양 · 간호 · 물리치료 · 프로그램 제공 현황" sub={`${head} · ${today.slice(0, 7)} 기준`} wide sign={false}>
      <PrintTable
        head={['구분', '연결 서식', '이번 달 기록', '최근 기록일', '내용']}
        widths={['24%', '12%', '14%', '16%', '34%']}
        rows={b.supply.map((s) => [s.title, s.no, `${s.count}${s.unit}`, s.last || '—', s.detail])}
      />
      <p className="mt-2 text-[9px] leading-relaxed text-neutral-600">
        ※ 제공 기록은 일자별 대장으로, 상세 내용은 2-1 요양급여제공 기록·3-1 간호급여 제공기록·4-1 물리(작업)치료 제공기록·5-1 프로그램
        제공기록에서 확인합니다.
      </p>
    </PrintPage>
  )

  return [
    { name: '표지·목차', node: cover, hint: '수급자 인적사항과 편철 목차·완비율이 담긴 표지입니다.' },
    { name: '기본정보·입소계약', node: basic, hint: '1-1 수급자 정보관리·표준약관 탭의 저장 내용을 옮긴 확인서입니다.' },
    { name: '표준약관·동의서', node: contractDoc, hint: '제공문서 상태와 수급자·보호자 서명 상태를 확인합니다.' },
    { name: '기초평가', node: assessDoc, hint: '1-3 기초평가의 최근 회차 점수와 욕구사정 영역별 판단입니다.' },
    { name: '급여제공계획', node: planDoc, hint: '1-3-1 급여제공계획서의 필요영역·목표·보호자 동의입니다.' },
    { name: '급여제공결과평가', node: resultDoc, hint: '1-3-2 반기 결과평가의 항목별 판정과 총평입니다.' },
    { name: '상담일지', node: counselDoc, hint: '1-4 상담일지 최근 20건입니다.' },
    { name: '외출·외박 대장', node: outingDoc, hint: '1-5 외출·외박·병원 입퇴원 기록입니다.' },
    { name: '가정통신문', node: letterDoc, hint: '1-6 발송 이력과 이 어르신 개별 안내 문구입니다.' },
    { name: '연간 현황', node: annualDoc, hint: '1-7 건강검진·예방접종·인권교육 현황입니다.' },
    { name: '제공 현황', node: supplyDoc, hint: '2-1·3-1·4-1·5-1 이번 달 제공 기록 요약입니다.' },
  ]
}
