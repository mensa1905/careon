import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { PageHead } from '../components/PageHead'
import { Badge, Banner, Btn, Card, CardHead, Field, Icon, Inp, Modal, Pick, Stat } from '../components/ui'
import { PrintPage, PrintTable } from '../components/PrintDocs'
import { billKey, dueOf, monthLabel, seedCms, settleState, shiftMonth } from '../data/billing'
import { navOf } from '../data/catalog'
import { won } from '../data/fees'
import { fmtKo, todayISO } from '../lib/date'
import { cn } from '../lib/cn'
import type { BillRow, CmsAccount } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 9 본인부담금관리 — 청구 → 수납 → 미납·독촉 → CMS → 결산 자료
 *  · 입소 계약서(1-1)의 일일 수가·일수·본인부담률·비급여로 그 달 청구액을 계산한다.
 *  · 청구서를 발행하면 그 달 금액을 원장(state.billing)에 고정해 두고,
 *    수납·독촉·자동이체는 그 원장 한 장을 계속 고쳐 쓴다.
 *  · 7-2~7-7 화면은 모두 이 원장을 같은 기준으로 본다.
 * ──────────────────────────────────────────────────────────── */

type Tab = 'bill' | 'unpaid' | 'cms' | 'report'

const TABS: { key: Tab; label: string; hint: string }[] = [
  { key: 'bill', label: '월별 청구·수납', hint: '7-2 청구 · 7-3 입금 · 7-6 수납/환불' },
  { key: 'unpaid', label: '미납·독촉', hint: '7-4 미납관리' },
  { key: 'cms', label: '자동이체·수납내역', hint: 'CMS·간편결제(메뉴에서 내림) · 7-7 의료비' },
  { key: 'report', label: '리포트·마감', hint: '7-5 수납대장 출력' },
]

const STATE_TONE: Record<BillRow['state'], 'gray' | 'blue' | 'brand' | 'warn' | 'danger'> = {
  '청구 전': 'gray',
  '청구 완료': 'blue',
  '일부 납부': 'warn',
  '수납 완료': 'brand',
  면제: 'gray',
}

const METHODS = ['자동이체', '카드', '현금', '계좌이체', '간편결제']

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const el = document.createElement('textarea')
      el.value = text
      el.style.position = 'fixed'
      el.style.opacity = '0'
      document.body.appendChild(el)
      el.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(el)
      return ok
    } catch {
      return false
    }
  }
}

const TAB_OF: Record<string, Tab> = {
  'm-7-3': 'unpaid',
  'm-7-4': 'cms',
  'm-7-5': 'cms',
  'm-7-2-1': 'cms',
  'm-7-2': 'bill',
  'm-7-6': 'report',
  'm-7-7': 'report',
  'm-7-8': 'report',
  'm-7-9': 'bill',
}

export function BillingPage({ screen = 'm-7-1' }: { screen?: string }) {
  const { state, update, setFlash, printDoc, go } = useStore()
  const { item } = navOf(screen)
  const today = todayISO()
  const [tab, setTab] = useState<Tab>(TAB_OF[screen] ?? 'bill')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [settle, setSettle] = useState<{ rid: string; month: string; amount: string; method: string; date: string; memo: string } | null>(null)
  const [dun, setDun] = useState<{ rid: string; month: string; step: string; memo: string } | null>(null)
  const [cmsEdit, setCmsEdit] = useState<CmsAccount | null>(null)
  const [year, setYear] = useState(today.slice(0, 4))

  const alive = useMemo(() => state.residents.filter((r) => r.status !== '퇴소'), [state.residents])
  const billing = state.billing ?? {}
  const dueFor = (rid: string) => {
    const res = state.residents.find((r) => r.id === rid)
    return dueOf(state.contracts[rid], res?.grade, res?.copayRate)
  }
  const rowOf = (rid: string, m = month) => billing[billKey(m, rid)]
  const nameOf = (rid: string) => state.residents.find((r) => r.id === rid)?.name ?? rid

  /* 이번 달 원장 — 아직 청구서를 만들지 않은 사람은 계약 기준 예상액으로 보여 준다 */
  const board = useMemo(
    () =>
      alive.map((r) => {
        const row = billing[billKey(month, r.id)]
        const due = dueFor(r.id)
        const amount = row?.amount ?? due.amount
        const paid = row?.paid ?? 0
        const issued = !!row && row.state !== '청구 전'
        return { r, row, due, amount, paid, issued, remain: issued ? Math.max(0, amount - paid) : 0, state: row?.state ?? '청구 전' }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alive, billing, month, state.contracts],
  )

  const totals = useMemo(() => {
    const billed = board.filter((b) => b.row && b.state !== '청구 전').reduce((a, b) => a + b.amount, 0)
    const expected = board.reduce((a, b) => a + b.amount, 0)
    const collected = board.reduce((a, b) => a + Math.min(b.paid, b.amount), 0)
    const unpaid = board.reduce((a, b) => a + (b.issued ? b.remain : 0), 0)
    const rate = billed ? Math.round((collected / billed) * 100) : 0
    return { billed, expected, collected, unpaid, rate, issued: board.filter((b) => b.row && b.state !== '청구 전').length }
  }, [board])

  /* 지난 6개월 추이 — 저장된 원장만 센다 */
  const trend = useMemo(() => {
    const list: { month: string; billed: number; paid: number; unpaid: number }[] = []
    for (let i = 5; i >= 0; i -= 1) {
      const m = shiftMonth(today.slice(0, 7), -i)
      const rows = Object.values(billing).filter((b) => b.month === m)
      list.push({
        month: m,
        billed: rows.reduce((a, b) => a + b.amount, 0),
        paid: rows.reduce((a, b) => a + b.paid, 0),
        unpaid: rows.reduce((a, b) => a + Math.max(0, b.amount - b.paid), 0),
      })
    }
    return list
  }, [billing, today])

  /* 미납 — 청구된 뒤 잔액이 남은 건(최근 6개월) */
  const unpaidRows = useMemo(() => {
    const from = shiftMonth(today.slice(0, 7), -5)
    return Object.values(billing)
      .filter((b) => b.month >= from && b.amount > b.paid)
      .map((b) => {
        const dueDate = `${b.month}-05`
        const overdue = Math.round((new Date(today).getTime() - new Date(dueDate).getTime()) / 86400000)
        return { ...b, overdue, remain: b.amount - b.paid }
      })
      /* 납부기한(매월 5일)이 지난 건만 미납으로 본다 — 이번 달 청구서는 아직 기한 전 */
      .filter((b) => b.overdue > 0)
      .sort((a, b) => b.overdue - a.overdue)
  }, [billing, today])

  const unpaidTotal = unpaidRows.reduce((a, b) => a + b.remain, 0)

  const patch = (rid: string, m: string, p: Partial<BillRow>) => {
    update((d) => {
      d.billing = d.billing ?? {}
      const k = billKey(m, rid)
      const base: BillRow =
        d.billing[k] ??
        ({
          rid,
          month: m,
          amount: dueFor(rid).amount,
          paid: 0,
          state: '청구 전',
          basis: dueFor(rid).basis,
          memo: '',
        } as BillRow)
      const next: BillRow = { ...base, ...p, rid, month: m }
      /* 금액과 상태가 어긋나지 않게 — 수납액이 차면 수납 완료로(상태를 따로 지정한 경우는 그대로) */
      if (p.paid !== undefined && p.state === undefined) next.state = next.state === '면제' ? '면제' : settleState(next.amount, next.paid)
      d.billing[k] = next
    })
  }

  const issueOne = (rid: string) => {
    const due = dueFor(rid)
    patch(rid, month, {
      amount: due.amount,
      paid: rowOf(rid)?.paid ?? 0,
      state: '청구 완료',
      billedAt: today,
      basis: due.basis,
    })
  }

  const issueAll = () => {
    const targets = board.filter((b) => !b.row || b.row.state === '청구 전')
    if (!targets.length) {
      setFlash('이 달은 이미 모든 수급자의 청구서가 발행되었습니다.')
      return
    }
    update((d) => {
      d.billing = d.billing ?? {}
      targets.forEach((b) => {
        const due = dueFor(b.r.id)
        d.billing[billKey(month, b.r.id)] = {
          ...(d.billing[billKey(month, b.r.id)] ?? { rid: b.r.id, month, paid: 0, memo: '' }),
          rid: b.r.id,
          month,
          amount: due.amount,
          state: '청구 완료',
          billedAt: today,
          basis: due.basis,
        }
      })
    })
    setFlash(`${targets.length}명의 ${monthLabel(month)} 본인부담금 청구서를 발행했습니다. 청구대장에서 출력할 수 있습니다.`)
  }

  const openSettle = (rid: string, m = month) => {
    const row = rowOf(rid, m)
    const due = dueFor(rid)
    const remain = Math.max(0, (row?.amount ?? due.amount) - (row?.paid ?? 0))
    setSettle({ rid, month: m, amount: String(remain), method: row?.method ?? state.contracts[rid]?.payMethod ?? '계좌이체', date: today, memo: '' })
  }

  const saveSettle = () => {
    if (!settle) return
    const amount = Number(settle.amount.replace(/[^\d]/g, '')) || 0
    if (amount <= 0) {
      setFlash('수납 금액을 넣어 주세요.')
      return
    }
    const row = rowOf(settle.rid, settle.month)
    const paid = (row?.paid ?? 0) + amount
    patch(settle.rid, settle.month, {
      paid,
      method: settle.method,
      paidAt: settle.date,
      memo: settle.memo || row?.memo,
      state: settleState(row?.amount ?? dueFor(settle.rid).amount, paid),
    })
    setFlash(`${nameOf(settle.rid)} 님 ${won(amount)} 수납을 기록했습니다. (누적 ${won(paid)})`)
    setSettle(null)
  }

  const openDun = (rid: string, m: string) => {
    const row = rowOf(rid, m)
    setDun({ rid, month: m, step: row?.dunning || '1차 안내', memo: row?.memo || '' })
  }

  const saveDun = () => {
    if (!dun) return
    patch(dun.rid, dun.month, { dunning: dun.step, memo: dun.memo })
    setFlash(`${nameOf(dun.rid)} 님 ${monthLabel(dun.month)} 미납 — ${dun.step}로 기록했습니다.`)
    setDun(null)
  }

  const saveCms = () => {
    if (!cmsEdit) return
    update((d) => {
      d.cms = { ...(d.cms ?? {}), [cmsEdit.rid]: cmsEdit }
    })
    setFlash(`${nameOf(cmsEdit.rid)} 님 자동이체 정보를 저장했습니다.`)
    setCmsEdit(null)
  }

  const toggleCms = (rid: string) => {
    const cur = state.cms?.[rid]
    if (!cur) {
      const seed = seedCms([state.residents.find((r) => r.id === rid)!], state.contracts)[rid]
      setCmsEdit(seed ?? { rid, bank: '○○은행', account: '', holder: '', start: today, state: '신청', memo: '' })
      return
    }
    const next: CmsAccount = { ...cur, state: cur.state === '해지' ? '이체 중' : '해지' }
    update((d) => {
      d.cms = { ...(d.cms ?? {}), [rid]: next }
    })
    setFlash(next.state === '해지' ? `${nameOf(rid)} 님 자동이체를 해지했습니다.` : `${nameOf(rid)} 님 자동이체를 다시 시작했습니다.`)
  }

  const medicalRows = useMemo(() => {
    return alive
      .map((r) => {
        const rows = Object.values(billing).filter((b) => b.rid === r.id && b.month.startsWith(year) && b.paid > 0)
        return { rid: r.id, name: r.name, months: rows.length, amount: rows.reduce((a, b) => a + b.paid, 0) }
      })
      .filter((x) => x.amount > 0)
  }, [alive, billing, year])

  const printCharges = () =>
    printDoc(
      <PrintPage title={`${monthLabel(month)} 본인부담금 청구대장`} sub={`${state.orgInfo.name} · 입소 계약서 기준 · 작성일 ${fmtKo(today)}`} wide sign={false}>
        <PrintTable
          head={['연번', '수급자', '등급', '계약번호', '청구액', '수납액', '잔액', '상태']}
          rows={board.map((b, i) => [
            i + 1,
            b.r.name,
            b.r.grade,
            state.contracts[b.r.id]?.no ?? '-',
            won(b.amount),
            won(b.paid),
            won(b.remain),
            b.state,
          ])}
        />
        <div className="mt-1.5 flex justify-between text-[9px]">
          <span>청구 {totals.issued}명 · 청구액 {won(totals.billed)} · 수납 {won(totals.collected)} · 미수 {won(totals.unpaid)}</span>
          <span>수납률 {totals.rate}%</span>
        </div>
        <div className="mt-1 text-[8px] text-neutral-600">청구 근거 — 각 수급자 입소 계약서의 일일 수가 × 급여일수 × 본인부담률 + 비급여(상급침실 등)</div>
      </PrintPage>,
    )

  const printReceipts = () => {
    const rows = Object.values(billing)
      .filter((b) => b.month === month && b.paid > 0)
      .sort((a, b) => (a.paidAt ?? '').localeCompare(b.paidAt ?? ''))
    printDoc(
      <PrintPage title={`${monthLabel(month)} 본인부담금 수납대장`} sub={`${state.orgInfo.name} · 수납 ${rows.length}건`} wide sign={false}>
        <PrintTable
          head={['수납일', '수급자', '금액', '수납방법', '비고']}
          rows={
            rows.length
              ? rows.map((b) => [b.paidAt ?? '-', nameOf(b.rid), won(b.paid), b.method ?? '-', b.memo ?? ''])
              : [['-', '수납 내역 없음', '-', '-', '-']]
          }
        />
        <div className="mt-1.5 text-[9px]">수납 합계 {won(rows.reduce((a, b) => a + b.paid, 0))}</div>
      </PrintPage>,
    )
  }

  const printUnpaid = () =>
    printDoc(
      <PrintPage title="본인부담금 미납 현황" sub={`${state.orgInfo.name} · ${fmtKo(today)} 기준`} wide sign={false}>
        <PrintTable
          head={['귀속월', '수급자', '청구액', '수납액', '미납액', '연체일', '독촉 단계']}
          rows={
            unpaidRows.length
              ? unpaidRows.map((b) => [b.month, nameOf(b.rid), won(b.amount), won(b.paid), won(b.remain), `${b.overdue}일`, b.dunning ?? '—'])
              : [['-', '미납 없음', '-', '-', '-', '-', '-']]
          }
        />
        <div className="mt-1.5 text-[9px]">미납 합계 {won(unpaidTotal)} · 납부기한은 매월 5일 기준으로 계산했습니다.</div>
      </PrintPage>,
    )

  const printMedical = () =>
    printDoc(
      <PrintPage title={`${year}년 의료비 세액공제 자료`} sub={`${state.orgInfo.name} · 보호자 요청용`} sign={false}>
        <PrintTable
          head={['수급자', '납부 개월', '본인부담금 납부액', '비고']}
          rows={
            medicalRows.length
              ? medicalRows.map((m) => [m.name, `${m.months}개월`, won(m.amount), '연말정산 제출용(참고)'])
              : [['-', '-', '납부 내역 없음', '-']]
          }
        />
        <div className="mt-1.5 text-[8px] leading-relaxed text-neutral-600">
          본인부담금 중 실제 납부한 금액을 기준으로 한 참고 자료입니다. 상급침실료 등 비급여는 공제 대상이 아닐 수 있으므로 보호자가 의료비
          영수증과 함께 확인해야 합니다.
        </div>
      </PrintPage>,
    )

  const selRow = settle ? rowOf(settle.rid, settle.month) : undefined
  const selAmount = settle ? (selRow?.amount ?? dueFor(settle.rid).amount) : 0
  const selPaid = settle ? (selRow?.paid ?? 0) : 0
  const selRemain = Math.max(0, selAmount - selPaid)

  return (
    <>
      <PageHead
        no={item.no}
        title={item.label}
        desc="입소 계약서의 수가·일수·본인부담률로 이달 청구액을 만들고, 수납·미납·자동이체를 한 원장에서 관리합니다. 청구대장·수납대장·미납현황·의료비 자료를 그대로 출력합니다."
        actions={
          <>
            <Btn onClick={() => setMonth(shiftMonth(month, -1))} title="이전 달">
              <Icon.chevron className="h-4 w-4 rotate-180" />
            </Btn>
            <span className="num min-w-[112px] rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-center text-[12.5px] font-bold text-ink-800">
              {monthLabel(month)}
            </span>
            <Btn onClick={() => setMonth(shiftMonth(month, 1))} title="다음 달">
              <Icon.chevron className="h-4 w-4" />
            </Btn>
            <Btn onClick={() => setMonth(today.slice(0, 7))}>이번 달</Btn>
            <Btn variant="primary" onClick={issueAll}>
              <Icon.doc className="h-4 w-4" /> 이달 청구 일괄 발행
            </Btn>
          </>
        }
      />

      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="이달 청구 예상" value={Math.round(totals.expected / 10000)} unit="만원" />
        <Stat label="청구 발행" value={Math.round(totals.billed / 10000)} unit="만원" tone="blue" />
        <Stat label="수납" value={Math.round(totals.collected / 10000)} unit="만원" tone="brand" />
        <Stat label="미수" value={Math.round(totals.unpaid / 10000)} unit="만원" tone={totals.unpaid ? 'warn' : 'gray'} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1 rounded-xl bg-ink-100 p-1">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={cn('tab flex items-center gap-1.5', tab === t.key && 'tab-active')} title={t.hint}>
            {t.label}
            {t.key === 'unpaid' && unpaidRows.length ? (
              <span className="num rounded bg-warn-300 px-1.5 py-[1px] text-[10.5px] font-extrabold text-manual-900">{unpaidRows.length}</span>
            ) : null}
          </button>
        ))}
        <span className="ml-auto hidden items-center gap-1.5 pr-1 text-[11px] text-ink-400 md:flex">
          <Icon.check className="h-3.5 w-3.5 text-brand-500" />
          수납률 <b className="num text-ink-700">{totals.rate}%</b> · 청구 {totals.issued}/{board.length}명
        </span>
      </div>

      {tab === 'bill' ? (
        <div className="space-y-3">
          <Card>
            <CardHead
              title={`${monthLabel(month)} 수급자별 청구·수납`}
              sub="계약(1-1)의 수가·일수·본인부담률로 계산합니다. 청구서를 발행하면 그 달 금액이 고정됩니다."
              icon={<Icon.doc />}
              right={
                <div className="flex items-center gap-1.5">
                  <Badge tone="gray">{board.length}명</Badge>
                  <Btn size="xs" onClick={printCharges}>
                    <Icon.print className="h-3 w-3" /> 청구대장
                  </Btn>
                  <Btn size="xs" onClick={printReceipts}>
                    <Icon.print className="h-3 w-3" /> 수납대장
                  </Btn>
                </div>
              }
            />
            {/* 모바일 — 카드로 청구·수납·독촉을 바로 누른다 */}
            <div className="divide-y divide-ink-100 sm:hidden">
              {board.map((b) => (
                <div key={b.r.id} className={cn('px-3 py-2.5', b.remain > 0 && b.issued && 'bg-warn-50/30')}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <b className="text-[13px] text-ink-900">{b.r.name}</b>
                    <span className="text-[10.5px] text-ink-400">{b.r.grade} · {b.r.room}</span>
                    <Badge tone={STATE_TONE[b.state]}>{b.state}</Badge>
                    <span className="num ml-auto text-[12.5px] font-bold text-ink-900">{won(b.amount)}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-500">
                    수납 {won(b.paid)} · 잔액 {b.issued ? won(b.remain) : '—'}
                    {b.row?.dunning ? ` · ${b.row.dunning}` : ''}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {!b.row || b.state === '청구 전' ? (
                      <Btn size="sm" variant="primary" onClick={() => issueOne(b.r.id)}>청구 발행</Btn>
                    ) : b.remain > 0 ? (
                      <Btn size="sm" variant="primary" onClick={() => openSettle(b.r.id)}>수납 처리</Btn>
                    ) : (
                      <Badge tone="brand">완납</Badge>
                    )}
                    {b.row && b.remain > 0 ? (
                      <Btn size="sm" onClick={() => openDun(b.r.id, month)}>독촉</Btn>
                    ) : null}
                    <Btn size="sm" onClick={() => go('m-7-10')}>계산</Btn>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto sm:block">
              <table className="grid-table min-w-[980px]">
                <thead>
                  <tr>
                    <th className="w-[42px]">no</th>
                    <th className="w-[92px]">수급자</th>
                    <th className="w-[92px]">등급</th>
                    <th className="w-[78px] text-right">일일수가</th>
                    <th className="w-[58px] text-right">일수</th>
                    <th className="w-[64px] text-right">부담률</th>
                    <th className="w-[104px] text-right">청구액</th>
                    <th className="w-[104px] text-right">수납액</th>
                    <th className="w-[96px] text-right">잔액</th>
                    <th className="w-[104px]">상태</th>
                    <th className="w-[214px]">조치</th>
                  </tr>
                </thead>
                <tbody>
                  {board.map((b, i) => (
                    <tr key={b.r.id} className={cn(b.remain > 0 && b.row && 'bg-warn-50/30')}>
                      <td className="num text-[11px] text-ink-400">{i + 1}</td>
                      <td>
                        <b className="text-[12.5px] text-ink-900">{b.r.name}</b>
                        <div className="text-[10.5px] text-ink-400">{b.r.room}</div>
                      </td>
                      <td className="text-[11.5px] text-ink-600">{b.r.grade}</td>
                      <td className="num text-right text-[11.5px] text-ink-600">{won(b.due.daily)}</td>
                      <td className="num text-right text-[11.5px] text-ink-600">{b.due.days}</td>
                      <td className="num text-right text-[11.5px] text-ink-600">{b.due.rate}%</td>
                      <td className="num text-right text-[12px] font-bold text-ink-900">{won(b.amount)}</td>
                      <td className="num text-right text-[12px] text-brand-700">{won(b.paid)}</td>
                      <td className={cn('num text-right text-[12px] font-semibold', b.remain ? 'text-warn-700' : 'text-ink-400')}>{b.issued ? won(b.remain) : '—'}</td>
                      <td>
                        <Badge tone={STATE_TONE[b.state]}>{b.state}</Badge>
                        {b.row?.dunning ? <div className="mt-0.5 text-[9.5px] text-danger-600">{b.row.dunning}</div> : null}
                      </td>
                      <td>
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          {!b.row || b.state === '청구 전' ? (
                            <Btn size="xs" variant="primary" onClick={() => issueOne(b.r.id)}>
                              청구 발행
                            </Btn>
                          ) : b.remain > 0 ? (
                            <Btn size="xs" variant="primary" onClick={() => openSettle(b.r.id)}>
                              수납 처리
                            </Btn>
                          ) : (
                            <Badge tone="brand">완납</Badge>
                          )}
                          {b.row && b.remain > 0 ? (
                            <Btn size="xs" onClick={() => openDun(b.r.id, month)}>
                              독촉
                            </Btn>
                          ) : null}
                          <Btn size="xs" onClick={() => go('m-7-10')} title="본인부담금 간편계산기">
                            계산
                          </Btn>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-ink-50 font-bold">
                    <td colSpan={6} className="text-right text-[11.5px] text-ink-600">
                      합계
                    </td>
                    <td className="num text-right text-[12px] text-ink-900">{won(totals.billed)}</td>
                    <td className="num text-right text-[12px] text-brand-700">{won(totals.collected)}</td>
                    <td className="num text-right text-[12px] text-warn-700">{won(totals.unpaid)}</td>
                    <td colSpan={2} className="text-[10.5px] text-ink-500">
                      수납률 {totals.rate}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="border-t border-ink-100 bg-ink-50/60 px-4 py-2 text-[11px] leading-relaxed text-ink-500">
              · <b>청구액</b> = 일일수가 × 급여일수 × 본인부담률 + 비급여(상급침실 등). 수급자의 감경 등급(0·6·12%)은 입소 계약서의 본인부담률을
              따릅니다.<br />· 청구서 발행 뒤 계약이 바뀌어도 그 달 청구액은 원장에 남습니다 — 다음 달부터 새 계약으로 계산합니다.
            </div>
          </Card>

          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHead title="이달 청구 요약" sub="수급자별 금액을 눌러 수납을 기록합니다" icon={<Icon.grid />} />
              <div className="p-3">
                <div className="flex h-[168px] items-end gap-1.5">
                  {board.map((b) => {
                    const h = totals.billed ? Math.max(4, Math.round((b.amount / Math.max(...board.map((x) => x.amount), 1)) * 150)) : 4
                    return (
                      <button
                        key={b.r.id}
                        onClick={() => (b.remain ? openSettle(b.r.id) : undefined)}
                        title={`${b.r.name} ${won(b.amount)} (수납 ${won(b.paid)})`}
                        className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
                      >
                        <span className="num text-[9px] text-ink-400 opacity-0 group-hover:opacity-100">{Math.round(b.amount / 10000)}</span>
                        <span className={cn('w-full rounded-t', b.remain ? 'bg-warn-400 group-hover:bg-warn-500' : 'bg-brand-400')} style={{ height: h }} />
                        <span className="w-full truncate text-center text-[9.5px] text-ink-500">{b.r.name}</span>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-ink-400">막대를 누르면 그 수급자의 수납 처리 창이 열립니다. 금액 단위 만원.</p>
              </div>
            </Card>
            <Card>
              <CardHead title="9번 화면 안내" sub="같은 원장을 보는 화면" icon={<Icon.doc />} />
              <div className="grid gap-1 p-2.5">
                {[
                  { no: '7-2', label: '본인부담금 청구관리', to: 'm-7-1' },
                  { no: '7-3', label: '본인부담금 입금관리', to: 'm-7-2' },
                  { no: '7-4', label: '본인부담금 미납관리', to: 'm-7-3' },
                  { no: '7-6', label: '본인부담금 수납·환불내역', to: 'm-7-9' },
                  { no: '7-7', label: '의료비 공제(연말정산)', to: 'm-7-2-1' },
                  { no: '7-1', label: '본인부담금 간편계산기', to: 'm-7-10' },
                ].map((m) => (
                  <button
                    key={m.to}
                    onClick={() => go(m.to)}
                    className="flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-left transition hover:border-ink-200 hover:bg-ink-50"
                  >
                    <span className="num w-[38px] shrink-0 rounded bg-ink-100 px-1 py-[1px] text-center text-[10px] font-bold text-ink-500">{m.no}</span>
                    <span className="min-w-0 flex-1 text-[12px] font-semibold text-ink-800">{m.label}</span>
                    <Icon.chevron className="h-3 w-3 text-ink-300" />
                  </button>
                ))}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'unpaid' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Stat label="미납 건" value={`${unpaidRows.length}`} unit="건" tone={unpaidRows.length ? 'warn' : 'gray'} />
            <Stat label="미납 합계" value={Math.round(unpaidTotal / 10000)} unit="만원" tone={unpaidTotal ? 'danger' : 'gray'} />
            <Stat label="30일 초과" value={`${unpaidRows.filter((b) => b.overdue > 30).length}`} unit="건" tone="danger" />
            <Stat label="분납 약정" value={`${unpaidRows.filter((b) => (b.memo ?? '').includes('분납')).length}`} unit="건" />
          </div>
          <Banner tone="warn">
            <b>납부기한은 매월 5일</b>입니다. 30일이 넘은 미납은 [안내 문자] → [2차 안내] → [내용증명] 순서로 남기고, 분납은 약정 내용을
            비고에 적어 두세요. 모든 독촉은 기록으로 남아 평가·정산 때 근거가 됩니다.
          </Banner>
          <Card>
            <CardHead
              title={`미납 ${unpaidRows.length}건`}
              sub="귀속월·연체일 기준 정렬 · 독촉 단계와 분납 약정을 함께 기록합니다"
              icon={<Icon.alert />}
              right={
                <Btn size="xs" onClick={printUnpaid}>
                  <Icon.print className="h-3 w-3" /> 미납현황 출력
                </Btn>
              }
            />
            <div className="divide-y divide-ink-100 sm:hidden">
              {unpaidRows.map((b) => (
                <div key={billKey(b.month, b.rid)} className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <b className="text-[13px] text-ink-900">{nameOf(b.rid)}</b>
                    <Badge tone="gray">{b.month}</Badge>
                    {b.overdue > 30 ? <Badge tone="danger">{b.overdue}일 연체</Badge> : <Badge tone="warn">{b.overdue}일</Badge>}
                    <span className="num ml-auto text-[12px] font-bold text-danger-600">{won(b.remain)}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-500">
                    청구 {won(b.amount)} · 수납 {won(b.paid)} · {b.dunning ?? '독촉 전'}
                  </div>
                  <div className="mt-1.5 flex gap-1.5">
                    <Btn size="sm" variant="primary" onClick={() => openSettle(b.rid, b.month)}>
                      수납 처리
                    </Btn>
                    <Btn size="sm" onClick={() => openDun(b.rid, b.month)}>
                      독촉 기록
                    </Btn>
                    <Btn
                      size="sm"
                      onClick={async () =>
                        setFlash(
                          (await copyText(
                            `[아름다운요양원] ${nameOf(b.rid)} 님 ${monthLabel(b.month)} 본인부담금 ${won(b.remain)}이 미납되어 안내드립니다. 납부기한은 매월 5일이며, 문의는 031-000-0000으로 연락 주세요.`,
                          ))
                            ? '안내 문자 문구를 복사했습니다. 문자 발송 메뉴에서 붙여 넣으세요.'
                            : '복사가 막혀 있습니다. 문구를 직접 확인해 주세요.',
                        )
                      }
                    >
                      문자 문구
                    </Btn>
                  </div>
                </div>
              ))}
              {!unpaidRows.length ? <div className="px-3 py-8 text-center text-[12px] text-ink-400">미납이 없습니다.</div> : null}
            </div>
            <div className="hidden overflow-x-auto sm:block">
              <table className="grid-table min-w-[900px]">
                <thead>
                  <tr>
                    <th className="w-[84px]">귀속월</th>
                    <th>수급자</th>
                    <th className="w-[110px] text-right">청구액</th>
                    <th className="w-[110px] text-right">수납액</th>
                    <th className="w-[110px] text-right">미납액</th>
                    <th className="w-[92px]">연체</th>
                    <th className="w-[110px]">독촉 단계</th>
                    <th className="w-[250px]">조치</th>
                  </tr>
                </thead>
                <tbody>
                  {unpaidRows.map((b) => (
                    <tr key={billKey(b.month, b.rid)}>
                      <td className="num text-[11.5px] text-ink-600">{b.month}</td>
                      <td>
                        <b className="text-[12.5px] text-ink-900">{nameOf(b.rid)}</b>
                        {b.memo ? <div className="truncate text-[10.5px] text-ink-400">{b.memo}</div> : null}
                      </td>
                      <td className="num text-right text-[11.5px]">{won(b.amount)}</td>
                      <td className="num text-right text-[11.5px] text-brand-700">{won(b.paid)}</td>
                      <td className="num text-right text-[12px] font-bold text-danger-600">{won(b.remain)}</td>
                      <td>
                        <Badge tone={b.overdue > 30 ? 'danger' : 'warn'}>{b.overdue}일</Badge>
                      </td>
                      <td className="text-[11.5px] text-ink-600">{b.dunning ?? '—'}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          <Btn size="xs" variant="primary" onClick={() => openSettle(b.rid, b.month)}>
                            수납
                          </Btn>
                          <Btn size="xs" onClick={() => openDun(b.rid, b.month)}>
                            독촉
                          </Btn>
                          <Btn
                            size="xs"
                            onClick={async () =>
                              setFlash(
                                (await copyText(
                                  `[아름다운요양원] ${nameOf(b.rid)} 님 ${monthLabel(b.month)} 본인부담금 ${won(b.remain)}이 미납되어 안내드립니다. 납부기한은 매월 5일이며, 문의는 031-000-0000으로 연락 주세요.`,
                                ))
                                  ? '안내 문자 문구를 복사했습니다.'
                                  : '복사가 막혀 있습니다.',
                              )
                            }
                          >
                            문자
                          </Btn>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!unpaidRows.length ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-10 text-center text-[12px] text-ink-400">
                        최근 6개월 미납이 없습니다.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'cms' ? (
        <div className="space-y-3">
          <Card>
            <CardHead
              title="자동이체(CMS) 신청·해지"
              sub="수급자별 출금 계좌를 관리합니다. 해지해도 이미 수납된 내역은 그대로 남습니다."
              icon={<Icon.check />}
              right={<Badge tone="brand">{Object.values(state.cms ?? {}).filter((c) => c.state !== '해지').length}명 이체 중</Badge>}
            />
            <div className="divide-y divide-ink-100 sm:hidden">
              {alive.map((r) => {
                const c = state.cms?.[r.id]
                return (
                  <div key={r.id} className="flex flex-wrap items-center gap-1.5 px-3 py-2">
                    <b className="text-[12.5px] text-ink-900">{r.name}</b>
                    <Badge tone={!c ? 'gray' : c.state === '해지' ? 'danger' : 'brand'}>{c?.state ?? '미신청'}</Badge>
                    <span className="num ml-auto text-[10.5px] text-ink-500">{c ? `${c.bank} ${c.account}` : '—'}</span>
                    <div className="flex w-full gap-1.5 pt-1">
                      <Btn size="xs" onClick={() => (c ? setCmsEdit({ ...c }) : toggleCms(r.id))}>
                        {c ? '정보 수정' : '신청'}
                      </Btn>
                      {c ? (
                        <Btn size="xs" variant={c.state === '해지' ? 'primary' : 'danger'} onClick={() => toggleCms(r.id)}>
                          {c.state === '해지' ? '다시 시작' : '해지'}
                        </Btn>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="hidden overflow-x-auto sm:block">
              <table className="grid-table min-w-[760px]">
                <thead>
                  <tr>
                    <th>수급자</th>
                    <th className="w-[110px]">은행</th>
                    <th className="w-[150px]">계좌</th>
                    <th className="w-[84px]">예금주</th>
                    <th className="w-[96px]">신청일</th>
                    <th className="w-[92px]">상태</th>
                    <th className="w-[150px]">조치</th>
                  </tr>
                </thead>
                <tbody>
                  {alive.map((r) => {
                    const c = state.cms?.[r.id]
                    return (
                      <tr key={r.id}>
                        <td>
                          <b className="text-[12.5px] text-ink-900">{r.name}</b>
                          <div className="text-[10.5px] text-ink-400">{r.grade}</div>
                        </td>
                        <td className="text-[11.5px] text-ink-600">{c?.bank ?? '—'}</td>
                        <td className="num text-[11.5px] text-ink-600">{c?.account ?? '—'}</td>
                        <td className="text-[11.5px] text-ink-600">{c?.holder ?? '—'}</td>
                        <td className="num text-[11.5px] text-ink-500">{c?.start ?? '—'}</td>
                        <td>
                          <Badge tone={!c ? 'gray' : c.state === '해지' ? 'danger' : 'brand'}>{c?.state ?? '미신청'}</Badge>
                        </td>
                        <td>
                          <div className="flex gap-1">
                            <Btn size="xs" onClick={() => (c ? setCmsEdit({ ...c }) : toggleCms(r.id))}>
                              {c ? '수정' : '신청'}
                            </Btn>
                            {c ? (
                              <Btn size="xs" variant={c.state === '해지' ? 'primary' : 'danger'} onClick={() => toggleCms(r.id)}>
                                {c.state === '해지' ? '다시 시작' : '해지'}
                              </Btn>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
            <Card>
              <CardHead title="수납 내역" sub="최근 3개월 · 방법별로 확인" icon={<Icon.history />} right={<Badge tone="gray">{Object.values(billing).filter((b) => b.paid > 0).length}건</Badge>} />
              <div className="max-h-[360px] overflow-y-auto">
                <table className="grid-table min-w-[560px]">
                  <thead>
                    <tr>
                      <th className="w-[96px]">수납일</th>
                      <th>수급자</th>
                      <th className="w-[92px]">귀속월</th>
                      <th className="w-[104px] text-right">금액</th>
                      <th className="w-[92px]">방법</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(billing)
                      .filter((b) => b.paid > 0 && b.paidAt)
                      .sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))
                      .slice(0, 40)
                      .map((b) => (
                        <tr key={billKey(b.month, b.rid)}>
                          <td className="num text-[11px] text-ink-500">{b.paidAt}</td>
                          <td className="text-[12px] font-semibold text-ink-800">{nameOf(b.rid)}</td>
                          <td className="num text-[11px] text-ink-500">{b.month}</td>
                          <td className="num text-right text-[12px] text-brand-700">{won(b.paid)}</td>
                          <td className="text-[11px] text-ink-600">{b.method ?? '—'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card>
              <CardHead
                title="의료비 세액공제 자료"
                sub="연말정산용 · 보호자 요청 시 출력"
                icon={<Icon.doc />}
                right={
                  <div className="flex items-center gap-1">
                    <Pick
                      value={year}
                      onPick={setYear}
                      size="xs"
                      ariaLabel="연도"
                      options={['2024', '2025', '2026'].map((y) => ({ value: y, label: y }))}
                    />
                    <Btn size="xs" onClick={printMedical}>
                      <Icon.print className="h-3 w-3" /> 출력
                    </Btn>
                  </div>
                }
              />
              <div className="divide-y divide-ink-100">
                {medicalRows.map((m) => (
                  <div key={m.rid} className="flex items-center gap-2 px-3.5 py-2">
                    <b className="text-[12.5px] text-ink-800">{m.name}</b>
                    <span className="text-[10.5px] text-ink-400">{m.months}개월</span>
                    <span className="num ml-auto text-[12px] font-bold text-ink-900">{won(m.amount)}</span>
                  </div>
                ))}
                {!medicalRows.length ? <div className="px-3 py-8 text-center text-[12px] text-ink-400">{year}년 납부 내역이 없습니다.</div> : null}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'report' ? (
        <div className="space-y-3">
          <Card>
            <CardHead title="최근 6개월 청구·수납 추이" sub="원장에 남은 청구액·수납액·미수금" icon={<Icon.grid />} />
            <div className="p-4">
              <div className="flex h-[190px] items-end gap-3">
                {trend.map((t) => {
                  const max = Math.max(...trend.map((x) => x.billed), 1)
                  return (
                    <div key={t.month} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                      <div className="flex h-[150px] w-full items-end justify-center gap-1">
                        <span className="w-[46%] rounded-t bg-accent-400" style={{ height: Math.max(2, Math.round((t.billed / max) * 150)) }} title={`청구 ${won(t.billed)}`} />
                        <span className="w-[46%] rounded-t bg-brand-500" style={{ height: Math.max(2, Math.round((t.paid / max) * 150)) }} title={`수납 ${won(t.paid)}`} />
                      </div>
                      <span className="num text-[10px] text-ink-500">{t.month.slice(2)}</span>
                      <span className="num text-[9.5px] text-ink-400">{t.billed ? `${Math.round((t.paid / t.billed) * 100)}%` : '—'}</span>
                    </div>
                  )
                })}
              </div>
              <div className="mt-2 flex items-center gap-3 text-[10.5px] text-ink-500">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-accent-400" /> 청구
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-brand-500" /> 수납
                </span>
                <span className="ml-auto">% 는 수납률</span>
              </div>
            </div>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { title: '월별 청구대장', sub: '수급자별 청구·수납·잔액', run: printCharges, no: '7-2' },
              { title: '수납대장', sub: '수납일·방법·금액', run: printReceipts, no: '7-5·7-6' },
              { title: '미납 현황', sub: '연체일·독촉 단계', run: printUnpaid, no: '7-4' },
              { title: '의료비 공제 자료', sub: `${year}년 납부액`, run: printMedical, no: '7-7' },
            ].map((c) => (
              <Card key={c.title}>
                <div className="p-3.5">
                  <Badge tone="gray">{c.no}</Badge>
                  <div className="mt-1.5 text-[13px] font-bold text-ink-900">{c.title}</div>
                  <div className="mt-0.5 text-[11px] text-ink-400">{c.sub}</div>
                  <Btn size="sm" className="mt-2 w-full" onClick={c.run}>
                    <Icon.print className="h-3.5 w-3.5" /> 출력
                  </Btn>
                </div>
              </Card>
            ))}
          </div>

          <Banner tone="blue">
            <b>마감 순서</b> — ① 이달 청구 일괄 발행 → ② 입금·카드 수납 확인 → ③ 미납 독촉 기록 → ④ 청구대장·수납대장 출력·보관. 청구액은
            입소 계약서(1-1)이 바뀌면 다음 달부터 새 계약으로 계산되고, 이미 발행한 달은 그대로 남습니다.
          </Banner>
        </div>
      ) : null}

      {/* 수납 처리 */}
      <Modal
        open={!!settle}
        onClose={() => setSettle(null)}
        title={`${settle ? nameOf(settle.rid) : ''} 본인부담금 수납`}
        sub={settle ? `${monthLabel(settle.month)} · 청구 ${won(selAmount)} · 수납 ${won(selPaid)} · 잔액 ${won(selRemain)}` : ''}
        size="sm"
        footer={
          <>
            <Btn onClick={() => setSettle(null)}>취소</Btn>
            <Btn
              onClick={() => {
                if (!settle) return
                setSettle({ ...settle, amount: String(selRemain) })
              }}
            >
              잔액 채우기
            </Btn>
            <Btn variant="primary" onClick={saveSettle}>
              수납 기록
            </Btn>
          </>
        }
      >
        {settle ? (
          <div className="grid gap-2.5">
            <Field label="수납 금액" required hint={`잔액 ${won(selRemain)}`}>
              <Inp value={settle.amount} onChange={(v) => setSettle({ ...settle, amount: v })} />
            </Field>
            <Field label="수납일">
              <Inp type="date" value={settle.date} onChange={(v) => setSettle({ ...settle, date: v })} />
            </Field>
            <Field label="수납 방법">
              <Pick
                value={settle.method}
                onPick={(v) => setSettle({ ...settle, method: v })}
                size="sm"
                options={METHODS.map((m) => ({ value: m, label: m }))}
              />
            </Field>
            <Field label="비고" hint="분납 약정·입금자명 등">
              <Inp value={settle.memo} onChange={(v) => setSettle({ ...settle, memo: v })} placeholder="예) 보호자 계좌 이체" />
            </Field>
          </div>
        ) : null}
      </Modal>

      {/* 독촉 기록 */}
      <Modal
        open={!!dun}
        onClose={() => setDun(null)}
        title={`${dun ? nameOf(dun.rid) : ''} 미납 독촉 기록`}
        sub={dun ? `${monthLabel(dun.month)} · 잔액 ${won(rowOf(dun.rid, dun.month)?.amount ? Math.max(0, (rowOf(dun.rid, dun.month)?.amount ?? 0) - (rowOf(dun.rid, dun.month)?.paid ?? 0)) : 0)}` : ''}
        size="sm"
        footer={
          <>
            <Btn onClick={() => setDun(null)}>취소</Btn>
            <Btn variant="primary" onClick={saveDun}>
              기록
            </Btn>
          </>
        }
      >
        {dun ? (
          <div className="grid gap-2.5">
            <Field label="독촉 단계">
              <Pick
                value={dun.step}
                onPick={(v) => setDun({ ...dun, step: v })}
                size="sm"
                options={['1차 안내', '2차 안내', '내용증명', '방문 안내', '분납 약정'].map((s) => ({ value: s, label: s }))}
              />
            </Field>
            <Field label="메모" hint="통화 내용·분납 일정 등">
              <Inp value={dun.memo} onChange={(v) => setDun({ ...dun, memo: v })} placeholder="예) 12월 10일 잔액 입금 약속" />
            </Field>
          </div>
        ) : null}
      </Modal>

      {/* CMS 정보 */}
      <Modal
        open={!!cmsEdit}
        onClose={() => setCmsEdit(null)}
        title={`${cmsEdit ? nameOf(cmsEdit.rid) : ''} 자동이체 정보`}
        sub="계좌는 시제품 가상 정보입니다. 실제 출금은 금융기관 CMS 연동 후에 이뤄집니다."
        size="sm"
        footer={
          <>
            <Btn onClick={() => setCmsEdit(null)}>취소</Btn>
            <Btn variant="primary" onClick={saveCms}>
              저장
            </Btn>
          </>
        }
      >
        {cmsEdit ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="은행">
              <Inp value={cmsEdit.bank} onChange={(v) => setCmsEdit({ ...cmsEdit, bank: v })} />
            </Field>
            <Field label="계좌번호">
              <Inp value={cmsEdit.account} onChange={(v) => setCmsEdit({ ...cmsEdit, account: v })} />
            </Field>
            <Field label="예금주">
              <Inp value={cmsEdit.holder} onChange={(v) => setCmsEdit({ ...cmsEdit, holder: v })} />
            </Field>
            <Field label="신청일">
              <Inp type="date" value={cmsEdit.start} onChange={(v) => setCmsEdit({ ...cmsEdit, start: v })} />
            </Field>
            <Field label="상태" className="sm:col-span-2">
              <Pick
                value={cmsEdit.state}
                onPick={(v) => setCmsEdit({ ...cmsEdit, state: v as CmsAccount['state'] })}
                size="sm"
                options={['신청', '이체 중', '해지'].map((s) => ({ value: s, label: s }))}
              />
            </Field>
            <Field label="메모" className="sm:col-span-2">
              <Inp value={cmsEdit.memo} onChange={(v) => setCmsEdit({ ...cmsEdit, memo: v })} />
            </Field>
          </div>
        ) : null}
      </Modal>

      <p className="mt-3 text-[11px] text-ink-400">
        기준일 {fmtKo(today)} · 청구액은 입소 계약서(1-1)의 수가·일수·본인부담률·비급여로 계산한 참고 금액입니다. 실제 청구는 공단 청구 결과와
        보호자 감경 확인 후 확정됩니다. · 납부기한 매월 5일
      </p>
    </>
  )
}
