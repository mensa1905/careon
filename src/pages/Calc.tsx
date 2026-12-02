import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { PageHead } from '../components/PageHead'
import { Badge, Banner, Btn, Card, CardHead, Field, Icon, Inp, Pick, Stat } from '../components/ui'
import { PrintPage } from '../components/PrintDocs'
import { COPAY_RATES, feeBreakdown, GRADE_FEES, won } from '../data/fees'
import { fmtKoFull, todayISO } from '../lib/date'

/* ────────────────────────────────────────────────────────────
 * 7-10 본인부담금 간편계산기
 *  · 등급별 일당 수가 × 급여일수 × 본인부담률(감경 포함) + 비급여
 *  · 월 납부액·공단부담금·일평균 부담을 즉시 계산, 산출 내역서 A4 출력
 * ──────────────────────────────────────────────────────────── */

export function CalcPage() {
  const { state, printDoc, go } = useStore()
  const today = todayISO()
  const [grade, setGrade] = useState('3등급')
  const [days, setDays] = useState('30')
  const [rate, setRate] = useState('20')
  const [extra, setExtra] = useState('0')
  const [dailyOverride, setDailyOverride] = useState('')
  const [paid, setPaid] = useState('0')

  const fee = GRADE_FEES.find((g) => g.grade === grade) ?? GRADE_FEES[2]
  const daily = dailyOverride ? Number(dailyOverride) || 0 : fee.daily
  const calc = useMemo(() => feeBreakdown({ daily, days, copayRate: rate, extra }), [daily, days, rate, extra])
  const balance = Number(paid) || 0
  const due = calc.copay + calc.extra - balance
  const perDay = Number(days) ? Math.round((calc.copay + calc.extra) / Number(days)) : 0

  const print = () =>
    printDoc(
      <PrintPage title="본인부담금 산출 내역서" sub={`${state.orgInfo.name} · ${fmtKoFull(today)}`}>
        <table className="w-full border-collapse text-[9.5px]">
          <tbody>
            <tr>
              <th className="w-[96px] border border-neutral-500 bg-neutral-100 px-2 py-1.5 text-left">대상</th>
              <td className="border border-neutral-500 px-2 py-1.5">수급자 (가상) · {grade} · {days}일</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-2 py-1.5 text-left">적용 수가</th>
              <td className="border border-neutral-500 px-2 py-1.5">
                일당 {won(daily)} × {days}일 = {won(calc.total)}
              </td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-2 py-1.5 text-left">본인부담률</th>
              <td className="border border-neutral-500 px-2 py-1.5">{rate}% · {won(calc.copay)}</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-2 py-1.5 text-left">공단부담금</th>
              <td className="border border-neutral-500 px-2 py-1.5">{won(calc.benefit)}</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-2 py-1.5 text-left">비급여</th>
              <td className="border border-neutral-500 px-2 py-1.5">{won(calc.extra)}</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-2 py-1.5 text-left">월 납부액</th>
              <td className="border border-neutral-500 px-2 py-1.5 font-bold">{won(calc.copay + calc.extra)} (일평균 {won(perDay)})</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-2 py-1.5 text-left">납부·잔액</th>
              <td className="border border-neutral-500 px-2 py-1.5">납부 {won(balance)} · 잔액 {won(Math.max(0, due))}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-[8.6px] leading-relaxed text-neutral-600">
          본 계산은 2026년 시설급여 수가(가상)를 기준으로 한 참고 금액이며, 실제 청구·납부 금액은 공단 청구 결과와 기관 회계 기준에 따라 확정됩니다.
        </p>
      </PrintPage>,
    )

  return (
    <>
      <PageHead
        no="7-10"
        title="본인부담금 간편계산기"
        desc="등급별 수가와 급여일수, 본인부담률(감경 포함), 비급여를 넣으면 월 납부액과 공단부담금을 바로 계산합니다."
        actions={
          <>
            <Btn onClick={print}>
              <Icon.print className="h-4 w-4" /> 산출 내역서
            </Btn>
          </>
        }
      />

      <div className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="월 급여비용" value={Math.round(calc.total / 10000)} unit="만원" />
        <Stat label="본인부담금" value={Math.round(calc.copay / 10000)} unit="만원" tone="warn" />
        <Stat label="공단부담금" value={Math.round(calc.benefit / 10000)} unit="만원" tone="brand" />
        <Stat label="월 납부액" value={Math.round((calc.copay + calc.extra) / 10000)} unit="만원" tone="blue" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card>
          <CardHead title="계산 조건" sub="값을 바꾸면 오른쪽에 바로 반영" icon={<Icon.grid />} />
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            <Field label="인정등급">
              <Pick
                value={grade}
                ariaLabel="인정등급"
                onPick={(v) => {
                  setGrade(v)
                  setDailyOverride('')
                }}
                options={GRADE_FEES.map((g) => ({ value: g.grade, label: g.grade, hint: `일당 ${won(g.daily)}` }))}
              />
            </Field>
            <Field label="일당 수가" hint="직접 입력하면 등급 수가 대신 적용됩니다.">
              <Inp value={dailyOverride || String(daily)} onChange={(v) => setDailyOverride(v.replace(/[^\d]/g, ''))} />
            </Field>
            <Field label="급여일수 (월)">
              <Inp value={days} onChange={(v) => setDays(v.replace(/[^\d]/g, ''))} />
            </Field>
            <Field label="본인부담률" hint="감경 0·6·12% · 일반 20% · 초과 40·60%">
              <div className="flex flex-wrap gap-1">
                {COPAY_RATES.map((r) => (
                  <button
                    key={r}
                    onClick={() => setRate(r)}
                    className={`rounded-lg border px-2.5 py-1 text-[12px] font-semibold transition ${
                      rate === r ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-ink-200 bg-white text-ink-500 hover:border-brand-300'
                    }`}
                  >
                    {r}%
                  </button>
                ))}
              </div>
            </Field>
            <Field label="비급여 (상급침실료 등, 월)">
              <Inp value={extra} onChange={(v) => setExtra(v.replace(/[^\d]/g, ''))} />
            </Field>
            <Field label="기납부액">
              <Inp value={paid} onChange={(v) => setPaid(v.replace(/[^\d]/g, ''))} />
            </Field>
            <div className="sm:col-span-2 rounded-xl bg-ink-50 px-3 py-2 text-[11.5px] leading-relaxed text-ink-500">
              수급자 <b className="text-ink-700">{state.residents[0]?.name ?? '어1'}</b> 기준 예시입니다. 실제 계약서 금액은 1-1 입소 계약서의 일일 수가·본인부담률과
              같아야 하며, 계약서를 저장하면 이 계산기가 자동으로 채워진 값으로 확인할 수 있습니다.
            </div>
          </div>

          <CardHead title="등급별 비교" sub="30일 · 본인부담 20% 기준" icon={<Icon.history />} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-ink-200 bg-ink-50/70 text-left text-[11.5px] text-ink-500">
                  <th className="px-3 py-2 font-semibold">등급</th>
                  <th className="px-3 py-2 font-semibold">일당 수가</th>
                  <th className="px-3 py-2 font-semibold">월 급여비용</th>
                  <th className="px-3 py-2 font-semibold">본인부담 20%</th>
                  <th className="px-3 py-2 font-semibold">일평균</th>
                </tr>
              </thead>
              <tbody>
                {GRADE_FEES.map((g) => {
                  const c = feeBreakdown({ daily: g.daily, days: 30, copayRate: 20 })
                  return (
                    <tr key={g.grade} className={`border-b border-ink-100 ${g.grade === grade ? 'bg-brand-50/50' : ''}`}>
                      <td className="px-3 py-1.5 font-semibold text-ink-800">{g.grade}</td>
                      <td className="num px-3 py-1.5 text-ink-700">{won(g.daily)}</td>
                      <td className="num px-3 py-1.5 text-ink-700">{won(c.total)}</td>
                      <td className="num px-3 py-1.5 font-bold text-warn-700">{won(c.copay)}</td>
                      <td className="num px-3 py-1.5 text-ink-500">{won(c.copay / 30)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHead title="계산 결과" sub={`${grade} · ${days}일 · 본인부담 ${rate}%`} icon={<Icon.check />} />
            <div className="space-y-2 p-4">
              {calc.lines.map((l) => (
                <div key={l.label} className="flex items-start justify-between gap-2 border-b border-dashed border-ink-100 pb-1.5 last:border-0">
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-ink-600">{l.label}</div>
                    <div className="text-[10.5px] text-ink-400">{l.hint}</div>
                  </div>
                  <div className="num shrink-0 text-[13px] font-bold text-ink-800">{won(l.amount)}</div>
                </div>
              ))}
              <div className="rounded-xl bg-brand-50 px-3 py-3">
                <div className="text-[11.5px] font-semibold text-brand-800">수급자 부담 합계</div>
                <div className="num mt-0.5 text-[22px] font-extrabold text-brand-700">{won(calc.copay + calc.extra)}</div>
                <div className="mt-0.5 text-[10.5px] text-brand-800/70">일평균 {won(perDay)} · 잔액 {won(Math.max(0, due))}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Btn size="sm" onClick={print}>
                  <Icon.print className="h-3.5 w-3.5" /> 내역서 출력
                </Btn>
                <Btn size="sm" onClick={() => go('m-9-1')}>
                  <Icon.home className="h-3.5 w-3.5" /> 기관 직인
                </Btn>
              </div>
              <p className="text-[10.5px] leading-relaxed text-ink-400">
                산출 내역서에는 9-1에서 등록한 기관 직인이 자동 날인됩니다. 감경(0·6·12%)은 소득·재산 기준에 따라 공단 결정을 따릅니다.
              </p>
            </div>
          </Card>

          <Banner tone="blue">
            본인부담금은 <b>월 급여비용 × 본인부담률</b>로 계산하고, 상급침실료 같은 비급여는 별도로 더합니다. 미납이 생기면 7-3 미납관리에 등록해
            독촉·분납 이력을 남겨 주세요.
          </Banner>
        </div>
      </div>
    </>
  )
}
