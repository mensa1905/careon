import { Fragment, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { PageHead } from '../components/PageHead'
import { Badge, Btn, Card, Icon, Stat } from '../components/ui'
import { DocToolbar } from '../components/DocMode'
import { EditFooterBar, FormGate, useEditGate, useResetEditOn } from '../components/EditGate'
import { docAction } from '../lib/permissions'
import { PrintPage } from '../components/PrintDocs'
import { RecordSign } from '../components/RecordSign'
import { cn } from '../lib/cn'
import { DOW, dowIdx, todayISO } from '../lib/date'
import { autoOnToday, MED_DEFAULT_TIME, MED_GROUPS, MED_SLOTS, medPlanOf, monthRows, type MedSlotKey } from '../lib/medPlan'
import type { MedSlotVal } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 3-2 투약기록 — 2026년 간호기록지 「[평가지표-28] 투약 및 약품관리」 원본 양식
 *  · 상단: 처방전 첨부/보기 + 상세 투약정보(시간대별 기본 개수·시간)
 *  · 본문: 1일~말일 투약기록 (1~10 / 11~20 / 21~31 세 구간)
 *      아침·점심·저녁 식사 전/후 · 취침 시 · 필요 시  →  개수 / 투약시간 / 제공자
 *  · 기본 처방을 한 번 등록하면 재원일 전체가 자동으로 채워지고 개수가 자동 합산된다.
 *  · 특별한 사안이 있는 날만 고치면(0=미복용) 그날만 예외로 다시 계산된다.
 *  · [자동 카운팅: 켜짐/중지] · [이 날 이후 중지] · [예외 지우기]로 통제한다.
 * ──────────────────────────────────────────────────────────── */

const SEGMENTS = [
  { key: 1, label: '1~10일', from: 1, to: 10 },
  { key: 2, label: '11~20일', from: 11, to: 20 },
  { key: 3, label: '21~31일', from: 21, to: 31 },
]

export function NurseMedPage() {
  const { state, rid, update, setFlash, printDoc } = useStore()
  const resident = state.residents.find((r) => r.id === rid) ?? state.residents[0]
  const today = todayISO()
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }))
  const [seg, setSeg] = useState(() => (Number(today.slice(8)) > 20 ? 3 : Number(today.slice(8)) > 10 ? 2 : 1))
  const [stopAt, setStopAt] = useState(today)
  const gate = useEditGate()
  const editing = gate.editing
  const ymText = `${ym.y}-${String(ym.m).padStart(2, '0')}`
  useResetEditOn(`${rid}|${ymText}`, editing, gate.cancel)

  const data = useMemo(() => monthRows(state, rid, ymText, today), [state, rid, ymText, today])
  const plan = medPlanOf(state, rid)
  const autoOn = autoOnToday(plan, today)
  const rows = data.rows
  const days = SEGMENTS.find((s) => s.key === seg) ?? SEGMENTS[0]
  const visible = rows.filter((r) => Number(r.date.slice(8)) >= days.from && Number(r.date.slice(8)) <= days.to)
  const segTotal = visible.reduce(
    (a, r) => ({ n: a.n + r.n, doses: a.doses + r.doses, ex: a.ex + (r.exception ? 1 : 0) }),
    { n: 0, doses: 0, ex: 0 },
  )
  const hasData = Object.keys(data.month.days ?? {}).length > 0 || !!data.month.note.trim() || Object.keys(plan.slots ?? {}).length > 0
  const acc = docAction(state, 'nurse-med', hasData, resident?.staffId)
  const me = state.staff.find((s) => s.id === state.session?.userId)
  const staffName = (id?: string) => state.staff.find((s) => s.id === id)?.name ?? ''
  const daySign = (d: string) => state.docSigns?.[`nurse-med|${rid}|${d}|staff`]

  const touch = () => {
    if (!editing) {
      if (!acc.canWrite && !acc.canEdit) {
        setFlash(acc.lockReason)
        return false
      }
      gate.begin()
      setFlash('수정 모드로 바뀌었습니다 — 개수를 고치면 그날만 예외로 계산됩니다.')
    }
    return true
  }

  /** 상세 투약정보(기본 개수·시간) 수정 */
  const setPlan = (key: MedSlotKey, patch: { count?: string; time?: string }) => {
    if (!touch()) return
    update((s) => {
      const cur = s.medPlans?.[rid] ?? { slots: {}, memo: '' }
      if (!s.medPlans) s.medPlans = {}
      s.medPlans[rid] = {
        ...cur,
        slots: { ...cur.slots, [key]: { count: cur.slots?.[key]?.count ?? '', time: cur.slots?.[key]?.time ?? '', ...patch } },
        updatedAt: new Date().toISOString(),
      }
    })
  }
  const setPlanMeta = (patch: { memo?: string; autoOff?: boolean; autoStopFrom?: string; autoReason?: string }) => {
    if (!touch()) return
    update((s) => {
      const cur = s.medPlans?.[rid] ?? { slots: {}, memo: '' }
      if (!s.medPlans) s.medPlans = {}
      s.medPlans[rid] = { ...cur, ...patch, updatedAt: new Date().toISOString() }
    })
  }
  /** 그날 한 칸(예외값) */
  const setCell = (date: string, key: MedSlotKey, patch: MedSlotVal) => {
    if (!touch()) return
    update((s) => {
      const k = `${rid}|${ymText}`
      const cur = s.medMonths?.[k] ?? { days: {}, note: '' }
      const day = date.slice(8)
      const row = { ...(cur.days?.[day] ?? {}) }
      row[key] = { ...(row[key] ?? {}), ...patch, by: patch.by ?? me?.id ?? '' }
      if (!s.medMonths) s.medMonths = {}
      s.medMonths[k] = { ...cur, days: { ...cur.days, [day]: row } }
    })
  }
  const clearDay = (date: string) => {
    if (!touch()) return
    update((s) => {
      const k = `${rid}|${ymText}`
      const cur = s.medMonths?.[k] ?? { days: {}, note: '' }
      const next = { ...cur.days }
      delete next[date.slice(8)]
      if (!s.medMonths) s.medMonths = {}
      s.medMonths[k] = { ...cur, days: next }
    })
    setFlash(`${Number(date.slice(8))}일 예외값을 지우고 자동값으로 돌렸습니다.`)
  }
  const clearFrom = (date: string) => {
    if (!touch()) return
    update((s) => {
      const k = `${rid}|${ymText}`
      const cur = s.medMonths?.[k] ?? { days: {}, note: '' }
      const next: Record<string, Record<string, MedSlotVal>> = {}
      Object.entries(cur.days ?? {}).forEach(([d, v]) => {
        if (Number(d) < Number(date.slice(8))) next[d] = v
      })
      if (!s.medMonths) s.medMonths = {}
      s.medMonths[k] = { ...cur, days: next }
    })
    setFlash(`${Number(date.slice(8))}일 이후 예외값을 모두 지웠습니다. 이 구간은 기본 처방으로 다시 계산됩니다.`)
  }
  const setNote = (v: string) => {
    if (!touch()) return
    update((s) => {
      const k = `${rid}|${ymText}`
      const cur = s.medMonths?.[k] ?? { days: {}, note: '' }
      if (!s.medMonths) s.medMonths = {}
      s.medMonths[k] = { ...cur, note: v }
    })
  }

  /* 처방전 첨부 */
  const fileRef = useRef<HTMLInputElement>(null)
  const attach = (f: File | undefined) => {
    if (!f) return
    if (!touch()) return
    const reader = new FileReader()
    reader.onload = () => {
      update((s) => {
        const cur = s.medPlans?.[rid] ?? { slots: {}, memo: '' }
        if (!s.medPlans) s.medPlans = {}
        s.medPlans[rid] = { ...cur, rx: { name: f.name, type: f.type, size: f.size, dataUrl: String(reader.result), at: new Date().toISOString() }, updatedAt: new Date().toISOString() }
      })
      setFlash('처방전을 첨부했습니다.')
    }
    reader.readAsDataURL(f)
  }

  const monthLabel = `${ym.y}년 ${ym.m}월`
  const doPrint = () => {
    const printSegs = SEGMENTS.map((s) => ({
      ...s,
      rows: rows.filter((r) => Number(r.date.slice(8)) >= s.from && Number(r.date.slice(8)) <= Math.min(s.to, data.total.days)),
    }))
    printDoc(
      <>
        {printSegs.map((s) => (
          <PrintPage
            key={`pm-${s.key}`}
            title={`(${ym.m}월) 투약기록`}
            sub={`${resident.name} · ${resident.grade} · ${s.label} · [평가지표-28] 투약 및 약품관리`}
            wide
            approval="none"
          >
            <table className="w-full border-collapse text-[7.5px]">
              <tbody>
                <tr>
                  <th className="w-[64px] border border-neutral-500 bg-neutral-100 px-1 py-[1px] text-left font-bold">수급자명</th>
                  <td className="w-[70px] border border-neutral-500 px-1 py-[1px]">{resident.name}</td>
                  <th className="w-[52px] border border-neutral-500 bg-neutral-100 px-1 py-[1px] text-left font-bold">등급</th>
                  <td className="w-[52px] border border-neutral-500 px-1 py-[1px]">{resident.grade}</td>
                  <th className="w-[64px] border border-neutral-500 bg-neutral-100 px-1 py-[1px] text-left font-bold">기본 처방</th>
                  <td className="border border-neutral-500 px-1 py-[1px]">
                    {MED_SLOTS.filter((sl) => (plan.slots?.[sl.key]?.count ?? '').trim()).map((sl) => `${sl.group}${sl.label} ${plan.slots[sl.key].count}개`).join(' · ') || '미등록'}
                  </td>
                </tr>
                <tr>
                  <th className="border border-neutral-500 bg-neutral-100 px-1 py-[1px] text-left font-bold">자동 카운팅</th>
                  <td colSpan={5} className="border border-neutral-500 px-1 py-[1px]">
                    {s.rows.some((r) => autoOnToday(plan, r.date)) ? '적용(기본 처방으로 자동 계산)' : '중지(수동 입력)'}
                    {plan.autoReason ? ` · 사유: ${plan.autoReason}` : ''}
                  </td>
                </tr>
              </tbody>
            </table>
            <table className="mt-1 w-full table-fixed border-collapse text-[7px]">
              <thead>
                <tr>
                  <th colSpan={2} className="w-[104px] border border-neutral-500 bg-neutral-100 px-1 py-[1px] text-center font-bold">투약일 / 투약정보</th>
                  {s.rows.map((r) => (
                    <th key={`ph-${r.date}`} className="border border-neutral-500 bg-neutral-100 px-0 py-[1px] text-center font-bold">
                      {Number(r.date.slice(8))}일
                    </th>
                  ))}
                  <th className="w-[38px] border border-neutral-500 bg-neutral-100 px-0 py-[1px] text-center font-bold">합계</th>
                </tr>
              </thead>
              <tbody>
                {MED_GROUPS.map((g) => (
                  <>
                    {g.slots.map((sl, si) => {
                      const tot = s.rows.reduce((a, r) => a + (r.slots[sl.key]?.n ?? 0), 0)
                      return (
                        <>
                          <tr key={`pr-c-${sl.key}`}>
                            {si === 0 ? (
                              <td rowSpan={g.slots.length * 3} className="border border-neutral-500 bg-neutral-50 px-1 py-[1px] text-center text-[6.5px] font-bold leading-tight">
                                {g.label}
                              </td>
                            ) : null}
                            <th className="border border-neutral-500 bg-neutral-50 px-1 py-[1px] text-left text-[6.5px] font-medium">{sl.label || g.label}</th>
                            {s.rows.map((r) => (
                              <td key={`pc-${r.date}-${sl.key}`} className="border border-neutral-500 px-0 py-[1px] text-center">
                                {r.slots[sl.key]?.count ?? ''}
                              </td>
                            ))}
                            <td rowSpan={3} className="border border-neutral-500 px-0 py-[1px] text-center font-bold">{tot || ''}</td>
                          </tr>
                          <tr key={`pr-t-${sl.key}`}>
                            <th className="border border-neutral-500 bg-neutral-50 px-1 py-[1px] text-left text-[6px] font-medium">투약시간</th>
                            {s.rows.map((r) => (
                              <td key={`pt-${r.date}-${sl.key}`} className="num border border-neutral-500 px-0 py-[1px] text-center text-[6px]">
                                {r.slots[sl.key]?.time ?? ''}
                              </td>
                            ))}
                          </tr>
                          <tr key={`pr-b-${sl.key}`}>
                            <th className="border border-neutral-500 bg-neutral-50 px-1 py-[1px] text-left text-[6px] font-medium">제공자</th>
                            {s.rows.map((r) => {
                              const sig = daySign(r.date)
                              const name = r.slots[sl.key]?.by ? staffName(r.slots[sl.key].by) : sig?.name ?? ''
                              return (
                                <td key={`pb-${r.date}-${sl.key}`} className="border border-neutral-500 px-0 py-[1px] text-center text-[6px]">
                                  {r.slots[sl.key]?.n ? name : ''}
                                </td>
                              )
                            })}
                          </tr>
                        </>
                      )
                    })}
                  </>
                ))}
                <tr>
                  <th colSpan={2} className="border border-neutral-500 bg-neutral-100 px-1 py-[1px] text-left font-bold">일 합계(개)</th>
                  {s.rows.map((r) => (
                    <td key={`pd-${r.date}`} className="border border-neutral-500 px-0 py-[1px] text-center font-bold">{r.n || ''}</td>
                  ))}
                  <td className="border border-neutral-500 px-0 py-[1px] text-center font-bold">{s.rows.reduce((a, r) => a + r.n, 0)}</td>
                </tr>
                <tr>
                  <th colSpan={2} className="border border-neutral-500 bg-neutral-100 px-1 py-[1px] text-left font-bold">서명</th>
                  {s.rows.map((r) => {
                    const sig = daySign(r.date)
                    return (
                      <td key={`ps-${r.date}`} className="h-[14px] border border-neutral-500 px-0 py-0 text-center">
                        {sig ? <img src={sig.dataUrl} alt="서명" style={{ height: 10, margin: '0 auto' }} /> : null}
                      </td>
                    )
                  })}
                  <td className="border border-neutral-500" />
                </tr>
              </tbody>
            </table>
            <div className="mt-1 border border-neutral-500 px-1 py-[2px] text-[7px]">
              <b>[비고]</b> 의약품 폐기 정보 및 투약 시 특이사항 등을 기록해주세요. — {data.month.note || ''}
            </div>
          </PrintPage>
        ))}
      </>,
    )
  }

  return (
    <>
      <PageHead
        no="3-2"
        title="투약기록"
        sign={false}
        desc="2026년 간호기록지 「[평가지표-28] 투약 및 약품관리」 그대로입니다 — 상세 투약정보(시간대별 기본 개수·시간)를 한 번 등록하면 재원일 전체가 자동으로 채워지고, 1일~말일 투약 개수가 자동 합산됩니다. 특별한 사안이 있는 날만 고치면 그날만 예외로 다시 계산됩니다."
        actions={
          <Btn onClick={doPrint}>
            <Icon.print className="h-4 w-4" /> 투약기록 출력
          </Btn>
        }
      />

      <DocToolbar
        editing={editing}
        hasData={hasData}
        onEdit={() => {
          if (!acc.canWrite && !acc.canEdit) {
            setFlash(acc.lockReason)
            return
          }
          gate.begin()
        }}
        onSave={() => {
          gate.save()
          setFlash('투약기록을 저장했습니다.')
        }}
        onCancel={() => gate.cancel()}
        canWrite={acc.canWrite}
        canEdit={acc.canEdit}
        lockReason={acc.lockReason}
        meta={
          <>
            <span>{resident?.name} · {resident?.grade}</span>
            <span className="num">{monthLabel}</span>
          </>
        }
      />

      {/* 자동 카운팅 통제 */}
      <Card className="mb-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-ink-100 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setYm((v) => (v.m === 1 ? { y: v.y - 1, m: 12 } : { ...v, m: v.m - 1 }))}
              aria-label="이전 달"
              className="grid h-7 w-7 place-items-center rounded-lg border border-ink-200 text-ink-500 hover:bg-ink-50"
            >
              <Icon.chevron className="h-3.5 w-3.5 rotate-180" />
            </button>
            <span className="num px-1 text-[13px] font-bold text-ink-900">{monthLabel}</span>
            <button
              type="button"
              onClick={() => setYm((v) => (v.m === 12 ? { y: v.y + 1, m: 1 } : { ...v, m: v.m + 1 }))}
              aria-label="다음 달"
              className="grid h-7 w-7 place-items-center rounded-lg border border-ink-200 text-ink-500 hover:bg-ink-50"
            >
              <Icon.chevron className="h-3.5 w-3.5" />
            </button>
            <Btn size="sm" className="ml-1" onClick={() => setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) })}>
              이번 달
            </Btn>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-ink-50 p-0.5">
            {SEGMENTS.map((s) => (
              <button
                key={`sg-${s.key}`}
                type="button"
                onClick={() => setSeg(s.key)}
                className={cn('rounded-md px-2.5 py-1 text-[11.5px] font-bold transition', seg === s.key ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-800')}
              >
                {s.label}
              </button>
            ))}
          </div>
          {autoOn ? (
            <button
              type="button"
              onClick={() => setPlanMeta({ autoOff: true, autoReason: plan.autoReason || '자동 카운팅 중지(수동 입력)' })}
              title="기본 처방으로 자동 채우던 것을 멈추고 손으로 적은값만 집계합니다"
              className="rounded-lg border border-brand-300 bg-brand-50 px-2 py-1 text-[11px] font-bold text-brand-800 transition hover:bg-brand-100"
            >
              자동 카운팅: 켜짐 · 누르면 중지
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPlanMeta({ autoOff: false, autoStopFrom: '' })}
              title="기본 처방으로 다시 자동 채움·자동 합산합니다"
              className="rounded-lg border border-danger-300 bg-danger-50 px-2 py-1 text-[11px] font-bold text-danger-700 transition hover:bg-danger-100"
            >
              자동 카운팅: 중지됨 · 누르면 재개
            </button>
          )}
          <span className="flex items-center gap-1 text-[10.5px] font-semibold text-ink-500">
            <input
              type="date"
              value={stopAt}
              onChange={(e) => setStopAt(e.target.value)}
              aria-label="자동 카운팅 중지 시작일"
              className="h-[26px] rounded-md border border-ink-200 px-1 text-[10.5px]"
            />
            <button
              type="button"
              onClick={() => {
                if (!stopAt) return
                setPlanMeta({ autoStopFrom: stopAt, autoOff: false })
                setFlash(`${stopAt}부터 자동 카운팅을 멈췄습니다 — 그날부터는 손으로 적은 값만 집계합니다.`)
              }}
              className="rounded-md border border-ink-200 bg-white px-1.5 py-[3px] font-bold text-ink-600 hover:border-brand-300 hover:text-brand-700"
            >
              이 날 이후 중지
            </button>
            <button
              type="button"
              onClick={() => clearFrom(stopAt)}
              title="이 날 이후의 예외값을 지우고 기본 처방으로 다시 계산합니다"
              className="rounded-md border border-ink-200 bg-white px-1.5 py-[3px] font-bold text-ink-600 hover:border-brand-300 hover:text-brand-700"
            >
              예외 일괄 초기화
            </button>
          </span>
        </div>

        {!autoOn || plan.autoStopFrom ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-danger-200 bg-danger-50/70 px-3 py-1.5 text-[11.5px] text-danger-800 sm:px-4">
            <Icon.alert className="h-3.5 w-3.5" />
            <b className="font-bold">
              {plan.autoOff ? '자동 카운팅 중지됨 (수동 입력 모드)' : `자동 카운팅 중지 — ${plan.autoStopFrom} 이후(수동 입력 모드)`}
            </b>
            <span className="text-danger-700/90">{plan.autoReason || '사유: 특이사항으로 자동 계산을 멈췄습니다.'}</span>
            <button
              type="button"
              onClick={() => setPlanMeta({ autoOff: false, autoStopFrom: '' })}
              className="ml-auto rounded-md border border-danger-300 bg-white px-1.5 py-[2px] text-[10.5px] font-bold text-danger-700 hover:bg-danger-100"
            >
              다시 켜기
            </button>
          </div>
        ) : null}

        {/* 카운팅 요약 */}
        <div className="grid grid-cols-2 gap-2 border-b border-ink-100 px-3 py-2.5 sm:grid-cols-4 sm:px-4">
          <Stat label="이달 총 투약 건수" value={data.total.doses} unit="건" tone="blue" />
          <Stat label="이달 총 투약 개수" value={data.total.n} unit="개" tone="brand" />
          <Stat label="예외(미복용·변경)" value={data.total.exceptionDays} unit="일" tone={data.total.exceptionDays ? 'warn' : 'gray'} />
          <Stat label={`${days.label} 구간`} value={segTotal.n} unit="개" tone="gray" />
        </div>

        {/* 상세 투약정보 */}
        <div className="border-b border-ink-100 px-3 py-2.5 sm:px-4">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-bold text-ink-800">상세 투약정보</span>
            <span className="rounded bg-ink-100 px-1.5 py-[1px] text-[9.5px] font-bold text-ink-500">[평가지표-28] 투약 및 약품관리</span>
            <span className="text-[10.5px] text-ink-400">여기에 기본 개수·시간을 한 번 적으면 아래 1일~말일이 자동으로 채워집니다.</span>
            <span className="ml-auto flex items-center gap-1">
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,image/*"
                className="hidden"
                aria-label="처방전 파일"
                onChange={(e) => {
                  attach(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <Btn size="sm" onClick={() => fileRef.current?.click()}>
                <Icon.doc className="h-3.5 w-3.5" /> 처방전 {plan.rx ? '교체' : '첨부'}
              </Btn>
              {plan.rx ? (
                <a href={plan.rx.dataUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-brand-300 bg-brand-50 px-2 py-1 text-[11px] font-bold text-brand-700 hover:bg-brand-100">
                  처방전 보기
                </a>
              ) : (
                <Badge tone="warn">처방전 미첨부</Badge>
              )}
            </span>
          </div>
          <FormGate editing={editing} hint={false}>
            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {MED_SLOTS.map((sl) => {
                const v = plan.slots?.[sl.key]
                return (
                  <div key={`plan-${sl.key}`} className="flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2 py-1.5">
                    <span className="min-w-0 flex-1 text-[11px] font-bold text-ink-700">
                      {sl.group} <span className="font-medium text-ink-500">{sl.label}</span>
                    </span>
                    <input
                      value={v?.count ?? ''}
                      readOnly={!editing}
                      onChange={(e) => setPlan(sl.key, { count: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })}
                      inputMode="numeric"
                      placeholder="0"
                      aria-label={`${sl.group} ${sl.label} 기본 개수`}
                      className="num h-[26px] w-[36px] rounded-md border border-ink-200 px-1 text-center text-[11.5px] font-bold read-only:border-transparent read-only:bg-transparent"
                    />
                    <span className="text-[10px] text-ink-400">개</span>
                    <input
                      value={v?.time ?? ''}
                      readOnly={!editing}
                      onChange={(e) => setPlan(sl.key, { time: e.target.value.slice(0, 5) })}
                      placeholder={MED_DEFAULT_TIME[sl.key] || '--:--'}
                      aria-label={`${sl.group} ${sl.label} 기본 시간`}
                      className="num h-[26px] w-[46px] rounded-md border border-ink-200 px-1 text-center text-[11px] read-only:border-transparent read-only:bg-transparent"
                    />
                  </div>
                )
              })}
            </div>
            <input
              value={plan.memo}
              readOnly={!editing}
              onChange={(e) => setPlanMeta({ memo: e.target.value })}
              placeholder="예) 아침 3개(혈압약 1·당뇨약 1·소화제 1), 점심 2개 — 처방 변경 2026.12.01"
              aria-label="상세 투약정보 메모"
              className="mt-1.5 h-[30px] w-full rounded-lg border border-ink-200 px-2 text-[11.5px] read-only:border-transparent read-only:bg-ink-50/50"
            />
          </FormGate>
        </div>

        {/* 투약기록 표 */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] table-fixed border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-ink-50 text-ink-500">
                <th colSpan={2} className="w-[104px] border border-ink-200 px-1 py-1 text-center font-bold">투약일 / 투약정보</th>
                {visible.map((r) => (
                  <th
                    key={`h-${r.date}`}
                    className={cn('border border-ink-200 px-0 py-1 text-center font-bold', r.date === today && 'bg-brand-50 text-brand-700')}
                  >
                    <span className="num text-[11px]">{Number(r.date.slice(8))}일</span>
                    <span className="ml-[1px] text-[9px] font-medium">{DOW[dowIdx(r.date)]}</span>
                  </th>
                ))}
                <th className="w-[46px] border border-ink-200 px-0 py-1 text-center text-[9.5px] font-bold">합계</th>
              </tr>
            </thead>
            <tbody>
              {MED_GROUPS.map((g) => (
                <FragmentGroup key={`g-${g.key}`} group={g} visible={visible} plan={plan} editing={editing} onCell={setCell} staffName={staffName} today={today} daySign={daySign} />
              ))}
              <tr>
                <th colSpan={2} className="border border-ink-200 bg-ink-50/60 px-2 py-1 text-left text-[10.5px] font-bold text-ink-600">일 합계(개)</th>
                {visible.map((r) => (
                  <td key={`dt-${r.date}`} className={cn('num border border-ink-200 px-0 py-1 text-center font-bold', r.n ? 'text-ink-900' : 'text-ink-300')}>
                    {r.n || '·'}
                  </td>
                ))}
                <td className="num border border-ink-200 px-0 py-1 text-center font-bold text-brand-700">{segTotal.n}</td>
              </tr>
              <tr>
                <th colSpan={2} className="border border-ink-200 bg-ink-50/60 px-2 py-1 text-left text-[10.5px] font-bold text-ink-600">서명</th>
                {visible.map((r) => (
                  <td key={`sg-${r.date}`} className={cn('border border-ink-200 px-0 py-0.5 text-center', r.date === today && 'bg-brand-50/30')}>
                    <RecordSign
                      screen="nurse-med"
                      docKey="nurse-med"
                      docNo="3-2"
                      docTitle="투약기록"
                      scope={`${rid}|${r.date}`}
                      snapshot={`투약기록 · ${resident?.name ?? rid} · ${r.date} · ${r.n}개`}
                      compact
                    />
                  </td>
                ))}
                <td className="border border-ink-200" />
              </tr>
            </tbody>
          </table>
        </div>

        {/* 비고 */}
        <div className="border-t border-ink-100 px-3 py-2.5 sm:px-4">
          <div className="mb-1 flex items-center gap-1.5">
            <span className="text-[12px] font-bold text-ink-800">[비고]</span>
            <span className="text-[10.5px] text-ink-400">의약품 폐기 정보 및 투약 시 특이사항 등을 기록해주세요.</span>
          </div>
          <FormGate editing={editing} hint={false}>
            <textarea
              value={data.month.note}
              readOnly={!editing}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="예) 12/02 어지럼으로 아침 투약 1회 보류(의사 확인). 12/10 유효기간 경과 약품 3정 폐기 — 폐기대장 기록."
              aria-label="투약 비고"
              className="w-full rounded-lg border border-ink-200 px-2 py-1.5 text-[11.5px] leading-relaxed read-only:border-transparent read-only:bg-ink-50/50"
            />
          </FormGate>
        </div>

        <div className="border-t border-ink-100 px-3 py-2 text-[11px] leading-relaxed text-ink-400">
          · 자동 카운팅은 재원일(입소일~오늘)만 채웁니다. 퇴소·외출 등 특별한 사안이 있는 날은 그 칸을 눌러 개수를 고치면(0=미복용) 그날만 예외로 다시 계산됩니다.
          <br />· 개수를 고친 칸에는 <b className="text-warn-700">예외</b> 표시가 붙고, 이달 예외 일수에 잡힙니다. [예외 일괄 초기화]로 그 날 이후를 기본 처방으로 되돌릴 수 있습니다.
        </div>
      </Card>

      <EditFooterBar
        editing={editing}
        onSave={() => {
          gate.save()
          setFlash('투약기록을 저장했습니다.')
        }}
        onCancel={() => gate.cancel()}
        summary={`${resident?.name} · ${monthLabel} · ${days.label} · ${segTotal.n}개`}
      />
    </>
  )
}

/* ── 구분(아침·점심·저녁·취침·필요시) 한 덩어리: 개수 / 시간 / 제공자 3줄 ── */
function FragmentGroup({
  group,
  visible,
  plan,
  editing,
  onCell,
  staffName,
  today,
  daySign,
}: {
  group: (typeof MED_GROUPS)[number]
  visible: { date: string; slots: Record<string, { count: string; n: number; time: string; by: string; manual: boolean; auto: boolean }> }[]
  plan: ReturnType<typeof medPlanOf>
  editing: boolean
  onCell: (date: string, key: MedSlotKey, patch: MedSlotVal) => void
  staffName: (id?: string) => string
  today: string
  daySign: (d: string) => { name?: string } | undefined
}) {
  return (
    <>
      {group.slots.map((sl, si) => {
        const tot = visible.reduce((a, r) => a + (r.slots[sl.key]?.n ?? 0), 0)
        return (
          <Fragment key={`row-${sl.key}`}>
            <tr key={`c-${sl.key}`} className={si === 0 ? 'border-t-2 border-ink-200' : undefined}>
              {si === 0 ? (
                <td rowSpan={group.slots.length * 3} className="border border-ink-200 bg-ink-50/70 px-1 py-1 text-center text-[10.5px] font-bold leading-tight text-ink-600">
                  {group.label}
                </td>
              ) : null}
              <th className="border border-ink-200 bg-ink-50/40 px-1.5 py-[3px] text-left text-[10px] font-semibold text-ink-600">{sl.label || group.label}</th>
              {visible.map((r) => {
                const cell = r.slots[sl.key]
                return (
                  <td key={`cc-${r.date}-${sl.key}`} className={cn('border border-ink-200 px-0 py-0', r.date === today && 'bg-brand-50/30')}>
                    <div className="flex items-center justify-center">
                      <input
                        value={cell.count}
                        readOnly={!editing}
                        onChange={(e) => onCell(r.date, sl.key, { c: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })}
                        inputMode="numeric"
                        aria-label={`${Number(r.date.slice(8))}일 ${group.label} ${sl.label} 개수`}
                        placeholder="·"
                        className={cn(
                          'num h-[26px] w-[34px] rounded-[5px] border bg-white px-0 text-center text-[11.5px] font-bold read-only:border-transparent read-only:bg-transparent',
                          cell.manual ? 'border-warn-400 text-warn-800' : 'border-ink-200 text-ink-900',
                        )}
                      />
                    </div>
                  </td>
                )
              })}
              <td rowSpan={3} className="num border border-ink-200 px-0 py-1 text-center text-[11px] font-bold text-brand-700">{tot || ''}</td>
            </tr>
            <tr key={`t-${sl.key}`}>
              <th className="border border-ink-200 bg-ink-50/40 px-1.5 py-[2px] text-left text-[9px] font-medium text-ink-500">투약시간</th>
              {visible.map((r) => {
                const cell = r.slots[sl.key]
                return (
                  <td key={`ct-${r.date}-${sl.key}`} className="border border-ink-200 px-0 py-0">
                    <input
                      value={cell.time}
                      readOnly={!editing}
                      onChange={(e) => onCell(r.date, sl.key, { t: e.target.value.slice(0, 5) })}
                      aria-label={`${Number(r.date.slice(8))}일 ${group.label} ${sl.label} 투약시간`}
                      placeholder="--:--"
                      className={cn(
                        'num h-[22px] w-full rounded-[5px] border border-transparent bg-transparent px-0 text-center text-[9.5px] read-only:bg-transparent',
                        cell.manual ? 'text-warn-700' : 'text-ink-600',
                      )}
                    />
                  </td>
                )
              })}
            </tr>
            <tr key={`b-${sl.key}`}>
              <th className="border border-ink-200 bg-ink-50/40 px-1.5 py-[2px] text-left text-[9px] font-medium text-ink-500">제공자</th>
              {visible.map((r) => {
                const cell = r.slots[sl.key]
                const name = cell.by ? staffName(cell.by) : daySign(r.date)?.name ?? ''
                return (
                  <td key={`cb-${r.date}-${sl.key}`} className="border border-ink-200 px-0 py-[2px] text-center text-[9px] text-ink-600">
                    <span className="block max-w-full truncate">{cell.n ? name : ''}</span>
                  </td>
                )
              })}
            </tr>
          </Fragment>
        )
      })}
    </>
  )
}
