import { useMemo } from 'react'
import { useStore } from '../lib/store'
import { PageHead } from '../components/PageHead'
import { Badge, Banner, Btn, Card, CardHead, Icon, Stat } from '../components/ui'
import { PrintPage } from '../components/PrintDocs'
import { addDays, dowIdx, fmtKo, startOfWeek, todayISO, weekDates } from '../lib/date'
import type { NurseWeek } from '../lib/types'
import { cn } from '../lib/cn'

/* ────────────────────────────────────────────────────────────
 * 12-9 욕창예방 · 욕창간호 기록조회 — 수급자별 추이 시각화
 *  · 3-2에서 주 단위로 남긴 욕창 단계·부위·도구와 체위변경 체크를 모아
 *    최근 8주 단계 변화(선)와 체위변경 이행률(막대)을 그린다.
 *  · 조회 전용 화면이며, 입력·수정은 12-8 욕창예방 관리에서 한다.
 * ──────────────────────────────────────────────────────────── */

const TIMES = ['08', '10', '12', '14', '16', '18', '20', '22']
const LEVEL: Record<string, number> = {
  없음: 0,
  '1단계(발적)': 1,
  '2단계(부분결손)': 2,
  '3단계(전층결손)': 3,
  '4단계(심부조직손상)': 4,
  '심부조직손상 의심': 4,
}
const SHORT: Record<number, string> = { 0: '없음', 1: '1단계', 2: '2단계', 3: '3단계', 4: '4단계' }
const WEEKS = 8

export function PressureTrendPage() {
  const { state, rid, setRid, go, printDoc, today } = useStore()
  const resident = state.residents.find((r) => r.id === rid) ?? state.residents[0]

  const weeks = useMemo(() => {
    const cur = startOfWeek(todayISO())
    return Array.from({ length: WEEKS }, (_, i) => addDays(cur, -7 * (WEEKS - 1 - i)))
  }, [])

  const series = weeks.map((w) => {
    const key = `${resident.id}|${w}`
    const week: NurseWeek | undefined = state.nurseWeek[key]
    const p = week?.pressure
    const stage = p?.stage ?? '없음'
    const days = weekDates(w).filter((d) => d <= todayISO())
    let done = 0
    days.forEach((d) => TIMES.forEach((t) => {
      if (week?.cells?.[d]?.[`pos_${t}`]) done += 1
    }))
    const goal = days.length * TIMES.length
    return {
      week: w,
      stage,
      level: LEVEL[stage] ?? 0,
      site: p?.site ?? '',
      tool: p?.tool ?? '',
      done,
      goal,
      rate: goal ? Math.round((done / goal) * 100) : 0,
      has: !!week,
    }
  })

  const risk = Object.values(state.assessments[resident.id]?.[0]?.pressure ?? {}).reduce((a, b) => a + b, 0)
  const riskLabel = risk <= 13 ? '고위험' : risk <= 18 ? '중위험' : '저위험'
  const riskTone = risk <= 13 ? 'danger' : risk <= 18 ? 'warn' : 'brand'
  const latest = series[series.length - 1]
  const avgRate = Math.round(series.reduce((a, s) => a + s.rate, 0) / series.length)
  const improved = series[0].level - latest.level
  const incidentWeeks = series.filter((s) => s.level > 0)

  /* ── 단계 추이 그래프 ── */
  const W = 680
  const H = 210
  const padL = 52
  const padR = 16
  const padT = 18
  const padB = 34
  const x = (i: number) => padL + (i * (W - padL - padR)) / (WEEKS - 1)
  const y = (lvl: number) => padT + ((4 - lvl) * (H - padT - padB)) / 4
  const line = series.map((s, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(s.level)}`).join(' ')
  const area = `${line} L${x(WEEKS - 1)},${y(0)} L${x(0)},${y(0)} Z`

  const print = () =>
    printDoc(
      <PrintPage title="욕창예방·욕창간호 추이 보고서" sub={`${resident.name} (${resident.grade}) · 최근 8주 · ${fmtKo(weeks[0])} ~ ${fmtKo(today)}`} seal={['org']}>
        <table className="w-full border-collapse text-[9px]">
          <tbody>
            <tr>
              <th className="w-[110px] border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">욕창 위험도</th>
              <td className="border border-neutral-500 px-1.5 py-1">
                {risk}점 · {riskLabel} (Braden 기준, 낮을수록 위험)
              </td>
              <th className="w-[90px] border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">최근 단계</th>
              <td className="border border-neutral-500 px-1.5 py-1">{latest.stage}</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">발생 부위·도구</th>
              <td className="border border-neutral-500 px-1.5 py-1">
                {(latest.site || '없음') + ' · ' + (latest.tool || '-')}
              </td>
              <th className="border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">체위변경 이행률</th>
              <td className="border border-neutral-500 px-1.5 py-1">
                평균 {avgRate}% · 최근 {latest.rate}%
              </td>
            </tr>
          </tbody>
        </table>
        <div className="mt-2">
          <table className="w-full border-collapse text-[9px]">
            <thead>
              <tr>
                {['주간', '욕창 단계', '발생 부위', '방지 도구', '체위변경', '이행률'].map((h) => (
                  <th key={h} className="border border-neutral-500 bg-neutral-100 px-1 py-1 text-left font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.week}>
                  <td className="num border border-neutral-500 px-1 py-1">{fmtKo(s.week)} ~</td>
                  <td className="border border-neutral-500 px-1 py-1">
                    {s.stage} {s.level ? '●' : ''}
                  </td>
                  <td className="border border-neutral-500 px-1 py-1">{s.site || '-'}</td>
                  <td className="border border-neutral-500 px-1 py-1">{s.tool || '-'}</td>
                  <td className="num border border-neutral-500 px-1 py-1">
                    {s.done}/{s.goal}회
                  </td>
                  <td className="num border border-neutral-500 px-1 py-1">{s.rate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 text-[9px] leading-relaxed">
          · 체위변경은 2시간 간격(08~22시) 8회를 기준으로 이행률을 계산했습니다.
          <br />· 욕창 단계 변화와 이행률은 12-8 욕창예방 관리의 주간 기록을 그대로 모은 값입니다.
          <br />· 이 보고서는 시제품 화면의 가상 데이터로 출력되었습니다.
        </div>
      </PrintPage>,
    )

  return (
    <>
      <PageHead
        no="12-9"
        title="욕창예방 · 욕창간호 기록조회"
        desc="수급자별 욕창 단계 변화와 체위변경 이행률을 최근 8주 추이로 확인합니다. 입력·수정은 12-8 욕창예방 관리에서 합니다."
        actions={
          <>
            <Btn onClick={() => go('m-3-2')}>
              <Icon.plus className="h-4 w-4" /> 12-8 욕창예방 관리
            </Btn>
            <Btn onClick={print}>
              <Icon.print className="h-4 w-4" /> 추이 보고서 출력
            </Btn>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-2 py-2">
        <span className="px-1 text-[11.5px] font-semibold text-ink-400">수급자</span>
        {state.residents
          .filter((r) => r.status !== '퇴소')
          .map((r) => (
            <button
              key={r.id}
              onClick={() => setRid(r.id)}
              className={cn(
                'rounded-md border px-2 py-[3px] text-[11.5px] font-semibold transition',
                r.id === resident.id ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-ink-200 bg-white text-ink-500 hover:border-brand-300',
              )}
            >
              {r.name}
              <span className="ml-1 text-[10px] font-normal text-ink-400">{r.grade}</span>
            </button>
          ))}
        <span className="ml-auto pr-1 text-[11.5px] text-ink-400">{resident.name} · {resident.room} · {resident.posture}</span>
      </div>

      <div className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="욕창 위험도" value={risk} unit={`점 · ${riskLabel}`} tone={riskTone} />
        <Stat label="최근 욕창 단계" value={latest.stage} tone={latest.level ? 'warn' : 'brand'} />
        <Stat label="체위변경 이행률" value={avgRate} unit="% (8주 평균)" tone={avgRate >= 90 ? 'brand' : 'warn'} />
        <Stat label="8주 변화" value={improved > 0 ? `-${improved}` : improved < 0 ? `+${-improved}` : '0'} unit="단계" tone={improved > 0 ? 'brand' : improved < 0 ? 'danger' : 'gray'} />
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="space-y-3">
          <Card>
            <CardHead
              title="욕창 단계 추이"
              sub={`${fmtKo(weeks[0])} ~ ${fmtKo(today)} · 주 1회 기록`}
              icon={<Icon.history />}
              right={<Badge tone={improved > 0 ? 'brand' : improved < 0 ? 'danger' : 'gray'}>{improved > 0 ? `${improved}단계 호전` : improved < 0 ? `${-improved}단계 악화` : '유지'}</Badge>}
            />
            <div className="p-3">
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="욕창 단계 추이 그래프">
                {[4, 3, 2, 1, 0].map((lvl) => (
                  <g key={lvl}>
                    <line x1={padL} x2={W - padR} y1={y(lvl)} y2={y(lvl)} stroke={lvl === 0 ? '#cbd5e1' : '#e5e7eb'} strokeWidth="1" strokeDasharray={lvl === 0 ? '' : '3 3'} />
                    <text x={padL - 8} y={y(lvl) + 4} textAnchor="end" fontSize="10" fill="#64748b">
                      {SHORT[lvl]}
                    </text>
                  </g>
                ))}
                <path d={area} fill="#03C75A" opacity="0.08" />
                <path d={line} fill="none" stroke="#03C75A" strokeWidth="2.4" strokeLinejoin="round" />
                {series.map((s, i) => (
                  <g key={s.week}>
                    <circle cx={x(i)} cy={y(s.level)} r={s.level ? 5 : 4} fill={s.level ? '#ef4444' : '#03C75A'} stroke="#fff" strokeWidth="1.5">
                      <title>{`${fmtKo(s.week)} · ${s.stage} · 이행률 ${s.rate}%`}</title>
                    </circle>
                    <text x={x(i)} y={H - 18} textAnchor="middle" fontSize="10" fill="#64748b">
                      {s.week.slice(5).replace('-', '/')}
                    </text>
                    {s.level ? (
                      <text x={x(i)} y={y(s.level) - 10} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#b91c1c">
                        {s.level}
                      </text>
                    ) : null}
                  </g>
                ))}
                <text x={padL} y={H - 3} fontSize="9" fill="#94a3b8">
                  주 시작일(월)
                </text>
              </svg>
            </div>
          </Card>

          <Card>
            <CardHead title="체위변경 이행률" sub="2시간 간격 8회 기준 · 주별" icon={<Icon.check />} right={<Badge tone={avgRate >= 90 ? 'brand' : 'warn'}>평균 {avgRate}%</Badge>} />
            <div className="p-4">
              <div className="flex h-[132px] items-end gap-2">
                {series.map((s) => (
                  <div key={s.week} className="group flex h-full min-w-0 flex-1 flex-col items-center gap-1">
                    <span className="num text-[10px] font-bold text-ink-500">{s.rate}%</span>
                    <div className="relative w-full flex-1 overflow-hidden rounded-md bg-ink-100">
                      <div
                        className={cn('absolute bottom-0 w-full rounded-t-md transition', s.rate >= 90 ? 'bg-brand-500' : s.rate >= 70 ? 'bg-brand-300' : 'bg-warn-400')}
                        style={{ height: `${s.rate}%` }}
                        title={`${fmtKo(s.week)} ${s.done}/${s.goal}회`}
                      />
                    </div>
                    <span className="num text-[9.5px] text-ink-400">{s.week.slice(5).replace('-', '/')}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-400">
                체위변경 체크가 없는 날은 이행률이 낮게 나옵니다. 90% 미만인 주는 3-2에서 빠진 시간대를 확인하세요.
              </p>
            </div>
          </Card>
        </div>

        <div className="space-y-3">
          <Card>
            <CardHead title="현재 상태" sub={`${resident.name} · ${resident.grade}`} icon={<Icon.user />} />
            <div className="space-y-2 p-4 text-[12px]">
              {[
                ['인정등급', resident.grade],
                ['욕창 위험도', `${risk}점 · ${riskLabel}`],
                ['최근 단계', latest.stage],
                ['발생 부위', latest.site || '없음'],
                ['방지 도구', latest.tool || '—'],
                ['자세', resident.posture],
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-2 border-b border-dashed border-ink-100 pb-1.5 last:border-0">
                  <span className="text-ink-400">{k}</span>
                  <b className="text-right text-ink-800">{v}</b>
                </div>
              ))}
              <p className="rounded-lg bg-ink-50 px-2.5 py-2 text-[11px] leading-relaxed text-ink-500">
                위험도는 기초평가(1-3) Braden 항목 합계입니다. 18점 이하는 2-7 욕창위험 수급자 명단에 함께 올라갑니다.
              </p>
            </div>
          </Card>

          <Card>
            <CardHead title="욕창 발생 이력" sub="8주 중 단계가 있던 주" icon={<Icon.alert />} right={<Badge tone={incidentWeeks.length ? 'warn' : 'brand'}>{incidentWeeks.length}주</Badge>} />
            <div className="p-3">
              {incidentWeeks.length ? (
                <div className="space-y-1.5">
                  {incidentWeeks.map((s) => (
                    <div key={s.week} className="flex items-center justify-between gap-2 rounded-lg border border-ink-100 px-2.5 py-1.5">
                      <div>
                        <div className="num text-[11.5px] font-semibold text-ink-700">{fmtKo(s.week)} ~</div>
                        <div className="text-[10.5px] text-ink-400">{s.site || '부위 미기록'} · {s.tool || '도구 없음'}</div>
                      </div>
                      <Badge tone="warn">{s.stage}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg bg-brand-50 px-3 py-6 text-center text-[12px] font-semibold text-brand-700">
                  최근 8주 동안 욕창이 발생하지 않았습니다.
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHead title="다음 할 일" icon={<Icon.chevron />} />
            <div className="grid gap-1.5 p-3">
              <Btn size="sm" onClick={() => go('m-3-2')}>
                <Icon.plus className="h-3.5 w-3.5" /> 3-2 체위변경 기록하기
              </Btn>
              <Btn size="sm" onClick={() => go('m-3-4')}>
                <Icon.user className="h-3.5 w-3.5" /> 3-4 위험 수급자 현황
              </Btn>
              <Btn size="sm" onClick={() => go('nurse')}>
                <Icon.doc className="h-3.5 w-3.5" /> 3-1 간호기록(상처 관리)
              </Btn>
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-3">
        <Banner tone="blue" icon={<Icon.alert className="mt-0.5 h-4 w-4" />}>
          이 화면은 3-2에서 기록한 주간 자료를 모아 보여 주는 조회 전용 화면입니다. 값이 비어 있으면 3-2에서 해당 주의 욕창 단계·체위변경을 먼저
          기록해 주세요. 모든 대상자는 가상(어1~어9)입니다.
        </Banner>
      </div>
    </>
  )
}
