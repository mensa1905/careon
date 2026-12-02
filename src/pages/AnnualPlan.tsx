import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { PageHead } from '../components/PageHead'
import { AIBtn, Area, Badge, Banner, Btn, Card, CardHead, Field, Icon, Stat } from '../components/ui'
import { AIDialog } from '../components/AIDialog'
import { DocPreviewModal, type PreviewDoc } from '../components/DocPreview'
import { PrintPage, PrintTable } from '../components/PrintDocs'
import { polish } from '../lib/ai'
import { access } from '../lib/permissions'
import { todayISO } from '../lib/date'

/* ────────────────────────────────────────────────────────────
 * 8-3 연간 일정계획
 *  · 12개월 중점 계획을 적고, 교육·회의·점검·프로그램·상담 실적을 자동 집계
 *  · 연간 일정계획표를 A4 한 장으로 출력
 * ──────────────────────────────────────────────────────────── */

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1))

function countCheckDays(state: ReturnType<typeof useStore>['state'], screen: string, month: string) {
  const sheet = state.checklists?.[`${screen}|${month}`]
  if (!sheet) return 0
  const days = new Set<string>()
  Object.entries(sheet.cells).forEach(([k, v]) => {
    if (!v) return
    days.add(k.split('|')[1])
  })
  return days.size
}

export function AnnualPlanPage() {
  const { state, update, setFlash, printDoc } = useStore()
  const plan = state.annualPlan ?? { months: {}, goal: '', author: '직2' }
  const [year, setYear] = useState(todayISO().slice(0, 4))
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(plan)
  const [ai, setAi] = useState(false)
  const [preview, setPreview] = useState<PreviewDoc[] | null>(null)

  const canEdit = access(state, 'm-8-3').canEdit

  const stats = useMemo(() => {
    const out: Record<string, { edu: number; meet: number; check: number; prog: number; counsel: number }> = {}
    MONTHS.forEach((m) => {
      const key = `${year}-${m.padStart(2, '0')}`
      out[m] = {
        edu: state.educations.filter((e) => e.date.startsWith(key)).length,
        meet: state.minutes.filter((e) => e.date.startsWith(key)).length,
        check: countCheckDays(state, 'm-6-2', key) + countCheckDays(state, 'm-6-3', key) + countCheckDays(state, 'm-6-3-1', key),
        prog: Object.entries(state.programLogs).filter(([k, log]) => log.done && k.split('|')[1]?.startsWith(key)).length,
        counsel: state.counsel.filter((c) => c.date.startsWith(key)).length,
      }
    })
    return out
  }, [state, year])

  const total = useMemo(
    () =>
      MONTHS.reduce(
        (a, m) => ({
          edu: a.edu + stats[m].edu,
          meet: a.meet + stats[m].meet,
          check: a.check + stats[m].check,
          prog: a.prog + stats[m].prog,
          counsel: a.counsel + stats[m].counsel,
        }),
        { edu: 0, meet: 0, check: 0, prog: 0, counsel: 0 },
      ),
    [stats],
  )

  const begin = () => {
    setDraft({
      months: { ...plan.months },
      goal: plan.goal,
      author: plan.author,
    })
    setEditing(true)
  }

  const save = () => {
    update((d) => {
      d.annualPlan = { months: { ...draft.months }, goal: draft.goal, author: draft.author }
    })
    setEditing(false)
    setFlash('연간 일정계획을 저장했습니다.')
  }

  const printDocPlan = () =>
    printDoc(
      <PrintPage title={`${year}년 연간 일정계획표`} sub={`${state.orgInfo.name} · 월별 중점 계획과 실적`} seal={['org']} wide>
        <div className="mb-2 rounded border border-neutral-400 px-2 py-1.5 text-[9.5px] leading-relaxed">
          <b>연간 운영 목표</b> {plan.goal || '—'}
        </div>
        <PrintTable
          head={['월', '중점 계획', '교육', '회의', '점검(일)', '프로그램', '상담']}
          widths={['5%', '50%', '8%', '8%', '9%', '10%', '10%']}
          rows={MONTHS.map((m) => [
            `${Number(m)}월`,
            plan.months[m] || '-',
            stats[m].edu,
            stats[m].meet,
            stats[m].check,
            stats[m].prog,
            stats[m].counsel,
          ]).concat([['합계', '', total.edu, total.meet, total.check, total.prog, total.counsel]])}
        />
        <div className="mt-2 text-[9px] leading-relaxed">
          교육·회의·점검·프로그램·상담 수치는 이 시제품에 저장된 기록에서 자동으로 집계한 값입니다. 월별 중점 계획은 8-3에서 직접 적습니다.
        </div>
      </PrintPage>,
    )

  const docs = (): PreviewDoc[] => [
    {
      name: `${year}년 연간 일정계획표`,
      hint: '월별 중점 계획과 자동 집계 실적을 한 장에 정리합니다.',
      node: (
        <PrintPage title={`${year}년 연간 일정계획표`} sub={`${state.orgInfo.name} · 월별 중점 계획과 실적`} seal={['org']} wide>
          <div className="mb-2 rounded border border-neutral-400 px-2 py-1.5 text-[9.5px] leading-relaxed">
            <b>연간 운영 목표</b> {plan.goal || '—'}
          </div>
          <PrintTable
            head={['월', '중점 계획', '교육', '회의', '점검(일)', '프로그램', '상담']}
            widths={['5%', '50%', '8%', '8%', '9%', '10%', '10%']}
            rows={MONTHS.map((m) => [`${Number(m)}월`, plan.months[m] || '-', stats[m].edu, stats[m].meet, stats[m].check, stats[m].prog, stats[m].counsel]).concat([
              ['합계', '', total.edu, total.meet, total.check, total.prog, total.counsel] as (string | number)[],
            ])}
          />
        </PrintPage>
      ),
    },
  ]

  return (
    <>
      <PageHead
        no="8-3"
        title="연간 일정계획"
        desc="월별 중점 계획을 세우고, 교육·회의·점검·프로그램·상담 실적을 자동으로 모아 연간 일정계획표로 출력합니다."
        actions={
          <>
            <Btn onClick={() => setPreview(docs())}>
              <Icon.doc className="h-4 w-4" /> 계획표 미리보기
            </Btn>
            {editing ? (
              <>
                <Btn onClick={() => setEditing(false)}>취소</Btn>
                <Btn variant="primary" onClick={save}>
                  <Icon.save className="h-4 w-4" /> 저장
                </Btn>
              </>
            ) : (
              <Btn variant="primary" onClick={begin} disabled={!canEdit} title={!canEdit ? '작성 권한이 없습니다.' : undefined}>
                <Icon.check className="h-4 w-4" /> {plan.goal ? '수정' : '작성하기'}
              </Btn>
            )}
          </>
        }
      />

      <div className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label={`${year}년 교육`} value={total.edu} unit="건" tone="brand" />
        <Stat label="회의" value={total.meet} unit="회" />
        <Stat label="점검" value={total.check} unit="일" />
        <Stat label="프로그램" value={total.prog} unit="회" tone="blue" />
        <Stat label="상담" value={total.counsel} unit="건" />
      </div>

      <Card className="mb-3">
        <CardHead
          title={`${year}년 연간 운영 목표`}
          sub="월별 계획의 기준"
          icon={<Icon.doc />}
          right={
            <div className="flex items-center gap-1.5">
              <input type="number" value={year} onChange={(e) => setYear(e.target.value.slice(0, 4))} className="w-[86px] rounded-lg border border-ink-200 px-2 py-1 text-[12px]" />
              {editing ? <AIBtn label="AI 다듬기" onClick={() => setAi(true)} /> : <Badge tone={plan.goal ? 'brand' : 'warn'}>{plan.goal ? '작성됨' : '미작성'}</Badge>}
            </div>
          }
        />
        <div className="px-4 py-3">
          {editing ? (
            <Area value={draft.goal} onChange={(v) => setDraft({ ...draft, goal: v })} rows={3} placeholder="예) 기록의 적시성과 개별 급여의 질을 높이고, 안전·인권 중심 운영을 유지한다." />
          ) : (
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-700">{plan.goal || '연간 운영 목표가 아직 없습니다. [작성하기]를 눌러 적어 주세요.'}</p>
          )}
        </div>
      </Card>

      <Card>
        <CardHead title="월별 중점 계획" sub="실적은 저장된 기록에서 자동 집계" icon={<Icon.grid />} />
        <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
          {MONTHS.map((m) => {
            const s = stats[m]
            const text = editing ? draft.months[m] ?? '' : plan.months[m] ?? ''
            const has = !!text.trim()
            return (
              <div key={m} className="rounded-xl border border-ink-200 bg-white p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="num text-[13px] font-extrabold text-ink-900">{m}월</span>
                  <div className="flex gap-1">
                    {s.edu ? <Badge tone="brand">교육 {s.edu}</Badge> : null}
                    {s.meet ? <Badge tone="blue">회의 {s.meet}</Badge> : null}
                    {s.check ? <Badge tone="gray">점검 {s.check}</Badge> : null}
                  </div>
                </div>
                {editing ? (
                  <Area value={text} onChange={(v) => setDraft({ ...draft, months: { ...draft.months, [m]: v } })} rows={3} placeholder="이달의 중점 계획" />
                ) : (
                  <p className={has ? 'whitespace-pre-line text-[12px] leading-relaxed text-ink-700' : 'text-[12px] text-ink-300'}>{text || '계획 없음'}</p>
                )}
                <div className="mt-1.5 flex flex-wrap gap-2 text-[10.5px] text-ink-400">
                  <span>프로그램 {s.prog}회</span>
                  <span>· 상담 {s.counsel}건</span>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <div className="mt-3">
        <Banner tone="gray">
          점검 일수는 6-2 일일점검·6-3 정기점검·6-3-1 감염병 관리에 값이 찍힌 날짜를 셉니다. 교육은 8-6 교육일지, 회의는 8-5 회의록, 프로그램은 5-1 일지, 상담은 1-4 상담일지에서 자동으로 모읍니다.
        </Banner>
      </div>

      <AIDialog
        open={ai}
        title="연간 목표 다듬기"
        before={draft.goal}
        after={polish(draft.goal, 'record')}
        onApply={(v) => {
          setDraft({ ...draft, goal: v })
          setAi(false)
        }}
        onClose={() => setAi(false)}
      />

      <DocPreviewModal
        open={preview !== null}
        onClose={() => setPreview(null)}
        docs={preview ?? []}
        title="연간 일정계획표 미리보기"
        sub="A4 가로 한 장으로 인쇄하거나 PDF로 저장할 수 있습니다."
      />
    </>
  )
}
