import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { PageHead } from '../components/PageHead'
import { Badge, Btn, Card, CardHead, Icon, Stat } from '../components/ui'
import { DocToolbar } from '../components/DocMode'
import { EditFooterBar, FormGate, useEditGate, useResetEditOn } from '../components/EditGate'
import { docAction } from '../lib/permissions'
import { PrintPage } from '../components/PrintDocs'
import { findDocSign, PrintApproval } from '../components/DocSign'
import { RecordSign } from '../components/RecordSign'
import { cn } from '../lib/cn'
import { addDays, DOW, dowIdx, fmtKoFull, todayISO } from '../lib/date'
import type { CareNightDay } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 2-7 야간 순찰 기록 — 『일일 업무인계 및 야간 안전점검일지』(2026) 원본 표 그대로
 *  · 일일 업무인계(주간/야간) · 야간근무 준비(취약요인 5항목)
 *  · 야간근무 점검 1차(당일 24시)·2차(익일 04시) — 수급자 확인 3 · 시설안전 4 · 기타 3
 *  · 특이사항·조치사항 · 점검자 서명 · 야간근무수칙 근무자 서명 · 시설장 확인 4항목
 *  · 평가 매뉴얼 지표 「야간보호」(매일 22~06시 2회 이상 순찰) 증빙이 이 화면입니다.
 * ──────────────────────────────────────────────────────────── */

const PREP_ITEMS = [
  { key: 'ext', label: '소화기 위치 및 상태 확인' },
  { key: 'exit', label: '생활실별 최단 비상대피로 확인' },
  { key: 'clear', label: '비상대피로 방해요인제거' },
  { key: 'contact', label: '비상연락망 확인' },
  { key: 'kit', label: '마스터키, 손전등 등 야간근무 준비물 확인' },
]

const CHECK_GROUPS: { key: string; label: string; items: { key: string; label: string }[] }[] = [
  {
    key: 'res',
    label: '수급자 확인',
    items: [
      { key: 'status', label: '수급자상태' },
      { key: 'rail', label: '침대난간' },
      { key: 'wander', label: '배회' },
    ],
  },
  {
    key: 'fac',
    label: '시설안전점검',
    items: [
      { key: 'door', label: '출입구 잠금장치' },
      { key: 'window', label: '창문개폐' },
      { key: 'fire', label: '소화기 및 비상구' },
      { key: 'light', label: '유도등' },
    ],
  },
  {
    key: 'etc',
    label: '기타사항',
    items: [
      { key: 'contact', label: '비상연락망' },
      { key: 'path', label: '대피로' },
      { key: 'etc', label: '기타' },
    ],
  },
]

const CHIEF_ITEMS = [
  { key: 'hand', label: '인계사항 확인' },
  { key: 'order', label: '업무 지시 및 협조 사항 전달' },
  { key: 'time', label: '야간근무 점검시간 확인' },
  { key: 'action', label: '특이사항 및 조치 사항 확인' },
]

const RULES = [
  '야간근무 시간은 22시~익일 06시까지이며, 휴게 시간은 1시간입니다. (2시간 단위 순찰 / 2회 기록)',
  '야간근무는 응급상황, 수급자 이상행동 등을 대비한 대기 시간을 포함한 시간입니다.',
  '야간근무자는 근로계약서에 명시된 휴게시간에 사용자의 지휘 하에 있지 않았으며, 충분한 휴식을 취했음을 확인합니다.',
  '순찰 시 미흡사항 또는 특이사항 발생 시 『특이사항』란에 발생시간과 내용을 기록하고 조치결과는 조치사항에 기록합니다.',
]

const EMPTY: CareNightDay = {
  dayHandover: '',
  nightHandover: '',
  prepTime: '21:30',
  present: '',
  capacity: '',
  prep: {},
  checks: { '1': {}, '2': {} },
  checkAt: { '1': '', '2': '' },
  special: '',
  action: '',
  chief: {},
  author: '직4',
}

export function CareNightPage() {
  const { state, update, setFlash, printDoc } = useStore()
  const today = todayISO()
  const [date, setDate] = useState(today)
  const gate = useEditGate()
  const editing = gate.editing
  useResetEditOn(date, editing, gate.cancel)
  const log = state.careNight?.[date] ?? EMPTY
  const hasData = !!state.careNight?.[date]
  const acc = docAction(state, 'care-night', hasData, log.author)
  const admitted = state.residents.filter((r) => r.status !== '퇴소')

  const patch = (fn: (d: CareNightDay) => void) =>
    update((s) => {
      const cur = s.careNight?.[date] ?? { ...EMPTY, checks: { '1': {}, '2': {} }, prep: {}, chief: {} }
      const next: CareNightDay = {
        ...cur,
        prep: { ...cur.prep },
        chief: { ...cur.chief },
        checks: { '1': { ...(cur.checks?.['1'] ?? {}) }, '2': { ...(cur.checks?.['2'] ?? {}) } },
        checkAt: { ...(cur.checkAt ?? {}) },
      }
      fn(next)
      if (!s.careNight) s.careNight = {}
      s.careNight[date] = next
    })
  const touch = () => {
    if (!editing) {
      if (!acc.canWrite && !acc.canEdit) {
        setFlash(acc.lockReason)
        return false
      }
      gate.begin()
      setFlash('수정 모드로 바뀌었습니다 — 확인 칸을 찍고 [저장]을 누르세요.')
    }
    return true
  }
  const toggle = (col: '1' | '2', key: string) => {
    if (!touch()) return
    patch((d) => {
      d.checks[col][key] = !d.checks[col][key]
    })
  }
  const togglePrep = (key: string) => {
    if (!touch()) return
    patch((d) => {
      d.prep[key] = !d.prep[key]
    })
  }
  const toggleChief = (key: string) => {
    if (!touch()) return
    patch((d) => {
      d.chief[key] = !d.chief[key]
    })
  }
  const setText = (key: keyof CareNightDay, v: string) => {
    if (!touch()) return
    patch((d) => {
      ;(d[key] as string) = v
    })
  }
  const setCheckAt = (col: '1' | '2', v: string) => {
    if (!touch()) return
    patch((d) => {
      d.checkAt = { ...(d.checkAt ?? {}), [col]: v }
    })
  }

  const counts = useMemo(() => {
    const one = CHECK_GROUPS.flatMap((g) => g.items).filter((i) => log.checks?.['1']?.[i.key]).length
    const two = CHECK_GROUPS.flatMap((g) => g.items).filter((i) => log.checks?.['2']?.[i.key]).length
    const prep = PREP_ITEMS.filter((i) => log.prep?.[i.key]).length
    return { one, two, prep }
  }, [log])
  const staffName = (id?: string) => state.staff.find((s) => s.id === id)?.name ?? ''

  const doPrint = () =>
    printDoc(
      <PrintPage
        title="일일 업무인계 · 야간 안전점검일지"
        sub={`${fmtKoFull(date)} · ${state.orgInfo?.name ?? '아름다운요양원'}`}
        approval="none"
        seal={['org']}
      >
        <table className="w-full border-collapse text-[8px]">
          <tbody>
            <tr>
              <td colSpan={10} className="border border-neutral-500 px-1 py-[2px] text-center text-[10px] font-bold">
                {date.slice(0, 4)}년 {Number(date.slice(5, 7))}월 {Number(date.slice(8))}일 ({DOW[dowIdx(date)]}요일)
              </td>
            </tr>
            <tr>
              <td colSpan={10} className="border border-neutral-500 bg-neutral-100 px-1 py-[2px] font-bold">일일 업무인계</td>
            </tr>
            <tr>
              <td colSpan={5} className="border border-neutral-500 px-1 py-[2px] align-top">
                <div className="text-[7px] font-bold text-neutral-500">주간</div>
                <div className="min-h-[24px] whitespace-pre-wrap">{log.dayHandover}</div>
              </td>
              <td colSpan={5} className="border border-neutral-500 px-1 py-[2px] align-top">
                <div className="text-[7px] font-bold text-neutral-500">야간</div>
                <div className="min-h-[24px] whitespace-pre-wrap">{log.nightHandover}</div>
              </td>
            </tr>
          </tbody>
        </table>
        <table className="mt-1 w-full border-collapse text-[7.5px]">
          <tbody>
            <tr>
              <td colSpan={4} className="border border-neutral-500 bg-neutral-100 px-1 py-[2px] font-bold">야간근무 준비 (√표시)</td>
              <td colSpan={2} className="border border-neutral-500 px-1 py-[2px]">
                시간 {log.prepTime || '—'}
              </td>
              <td colSpan={2} className="border border-neutral-500 px-1 py-[2px]">
                현원 {log.present || admitted.length}명 / 정원 {log.capacity || state.residents.length}명
              </td>
              <td colSpan={2} rowSpan={2} className="border border-neutral-500 px-1 py-[2px] text-center align-middle">
                근무자 {staffName(log.author)}
              </td>
            </tr>
            <tr>
              <td colSpan={8} className="border border-neutral-500 px-1 py-[2px] leading-[1.5]">
                {PREP_ITEMS.map((p) => `${log.prep?.[p.key] ? '☑' : '□'}${p.label}`).join('   ')}
              </td>
            </tr>
          </tbody>
        </table>
        <table className="mt-1 w-full border-collapse text-[7.5px]">
          <thead>
            <tr>
              <td colSpan={4} className="border border-neutral-500 bg-neutral-100 px-1 py-[2px] font-bold">야간근무 점검 (√표시)</td>
              <th className="w-[64px] border border-neutral-500 bg-neutral-100 px-1 py-[2px] font-bold">1차 점검</th>
              <th className="w-[64px] border border-neutral-500 bg-neutral-100 px-1 py-[2px] font-bold">2차 점검</th>
            </tr>
            <tr>
              <td colSpan={4} className="border border-neutral-500 px-1 py-[1px] text-[7px]">점검 시각</td>
              <td className="border border-neutral-500 px-1 py-[1px] text-center">당일 24: {log.checkAt?.['1'] || '____'}</td>
              <td className="border border-neutral-500 px-1 py-[1px] text-center">익일 04: {log.checkAt?.['2'] || '____'}</td>
            </tr>
          </thead>
          <tbody>
            {CHECK_GROUPS.map((g) =>
              g.items.map((it, i) => (
                <tr key={`pr-${it.key}`}>
                  {i === 0 ? (
                    <td rowSpan={g.items.length} className="w-[52px] border border-neutral-500 bg-neutral-100 px-1 py-[1px] text-center font-bold">
                      {g.label}
                    </td>
                  ) : null}
                  <td colSpan={3} className="border border-neutral-500 px-1 py-[1px]">{it.label}</td>
                  <td className="border border-neutral-500 px-1 py-[1px] text-center">{log.checks?.['1']?.[it.key] ? '√' : ''}</td>
                  <td className="border border-neutral-500 px-1 py-[1px] text-center">{log.checks?.['2']?.[it.key] ? '√' : ''}</td>
                </tr>
              )),
            )}
            <tr>
              <td colSpan={4} className="border border-neutral-500 bg-neutral-100 px-1 py-[1px] font-bold">특이사항</td>
              <td colSpan={2} className="h-[20px] border border-neutral-500 px-1 py-[1px] align-top whitespace-pre-wrap">{log.special}</td>
            </tr>
            <tr>
              <td colSpan={4} className="border border-neutral-500 bg-neutral-100 px-1 py-[1px] font-bold">조치사항</td>
              <td colSpan={2} className="h-[20px] border border-neutral-500 px-1 py-[1px] align-top whitespace-pre-wrap">{log.action}</td>
            </tr>
            <tr>
              <td colSpan={4} className="border border-neutral-500 bg-neutral-100 px-1 py-[1px] font-bold">점검자 서명</td>
              <td className="border border-neutral-500 px-1 py-[1px] text-center">
                {(() => {
                  const s1 = findDocSign(state, 'care-night', `${date}|1`, 'staff')
                  return s1 ? <img src={s1.dataUrl} alt="1차 서명" style={{ height: 14, margin: '0 auto' }} /> : ''
                })()}
              </td>
              <td className="border border-neutral-500 px-1 py-[1px] text-center">
                {(() => {
                  const s2 = findDocSign(state, 'care-night', `${date}|2`, 'staff')
                  return s2 ? <img src={s2.dataUrl} alt="2차 서명" style={{ height: 14, margin: '0 auto' }} /> : ''
                })()}
              </td>
            </tr>
            <tr>
              <td colSpan={4} className="border border-neutral-500 bg-neutral-100 px-1 py-[1px] font-bold">야간근무수칙</td>
              <td colSpan={2} className="border border-neutral-500 px-1 py-[1px] text-[6.5px] leading-[1.4]">
                {RULES.map((r, i) => (
                  <div key={`rule-${i}`}>* {r}</div>
                ))}
                <div className="mt-1 text-center">근무자 서명 ____________________</div>
              </td>
            </tr>
            <tr>
              <td colSpan={4} className="border border-neutral-500 bg-neutral-100 px-1 py-[1px] font-bold">시설장 확인 (√표시)</td>
              <td colSpan={2} className="border border-neutral-500 px-1 py-[1px] text-[7px] leading-[1.5]">
                {CHIEF_ITEMS.map((c) => `${log.chief?.[c.key] ? '☑' : '□'}${c.label}`).join('  ')}
                <div className="mt-1 text-center">시설장 서명 ____________________</div>
              </td>
            </tr>
          </tbody>
        </table>
        <div className="mt-1 text-[7px] text-neutral-500">■ 아름다운요양원 『일일 업무인계 및 야간 안전점검일지』 양식 준용(가상 데이터)</div>
      </PrintPage>,
    )

  return (
    <>
      <PageHead
        no="2-7"
        title="야간 순찰 기록"
        sign={false}
        desc="『일일 업무인계 및 야간 안전점검일지』 그대로입니다 — 주간·야간 업무인계, 야간 안전취약요인 5항목, 24시·익일 04시 두 차례 순찰 점검, 특이사항·조치사항, 근무자·시설장 확인까지 하루 한 장으로 남깁니다."
        actions={
          <Btn onClick={doPrint}>
            <Icon.print className="h-4 w-4" /> 일지 출력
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
          setFlash('야간 순찰 기록을 저장했습니다.')
        }}
        onCancel={() => gate.cancel()}
        canWrite={acc.canWrite}
        canEdit={acc.canEdit}
        lockReason={acc.lockReason}
        meta={
          <>
            <span className="num">{date.replace(/-/g, '.')} ({DOW[dowIdx(date)]})</span>
            <span>근무자 {staffName(log.author) || '미지정'}</span>
          </>
        }
      />

      <Card className="mb-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-ink-100 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDate(addDays(date, -1))}
              aria-label="이전 날"
              className="grid h-7 w-7 place-items-center rounded-lg border border-ink-200 text-ink-500 hover:bg-ink-50"
            >
              <Icon.chevron className="h-3.5 w-3.5 rotate-180" />
            </button>
            <span className="num px-1 text-[13px] font-bold text-ink-900">
              {date.replace(/-/g, '.')} ({DOW[dowIdx(date)]})
            </span>
            <button
              type="button"
              onClick={() => setDate(addDays(date, 1))}
              aria-label="다음 날"
              className="grid h-7 w-7 place-items-center rounded-lg border border-ink-200 text-ink-500 hover:bg-ink-50"
            >
              <Icon.chevron className="h-3.5 w-3.5" />
            </button>
            <Btn size="sm" className={cn('ml-1', date === today && 'border-brand-300 text-brand-700')} onClick={() => setDate(today)}>
              오늘
            </Btn>
          </div>
          <Badge tone={counts.one && counts.two ? 'brand' : 'warn'}>1차 {counts.one}/10 · 2차 {counts.two}/10</Badge>
          <Badge tone={counts.prep === PREP_ITEMS.length ? 'brand' : 'gray'}>준비 {counts.prep}/{PREP_ITEMS.length}</Badge>
          <span className="ml-auto text-[11px] font-semibold text-ink-500">현원 {log.present || admitted.length}명 / 정원 {log.capacity || state.residents.length}명</span>
        </div>

        <FormGate editing={editing} hint={false}>
          {/* 일일 업무인계 */}
          <div className="border-b border-ink-100 px-3 py-2.5 sm:px-4">
            <div className="mb-1 text-[12px] font-bold text-ink-800">일일 업무인계</div>
            <div className="grid gap-2 md:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[10.5px] font-bold text-ink-500">주간</span>
                <textarea
                  value={log.dayHandover}
                  readOnly={!editing}
                  onChange={(e) => setText('dayHandover', e.target.value)}
                  rows={3}
                  aria-label="일일 업무인계 주간"
                  placeholder="예) 오후 3시 어2 어지럼 호소 — 혈압 100/60, 30분 안정 후 회복. 저녁 식사량 1/2."
                  className="w-full rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-[11.5px] leading-relaxed text-ink-800 placeholder:text-ink-300 read-only:border-transparent read-only:bg-ink-50/40 focus:border-brand-400 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10.5px] font-bold text-ink-500">야간</span>
                <textarea
                  value={log.nightHandover}
                  readOnly={!editing}
                  onChange={(e) => setText('nightHandover', e.target.value)}
                  rows={3}
                  aria-label="일일 업무인계 야간"
                  placeholder="예) 야간 순찰 2회 실시. 어5 배회 1회 있어 생활실 안내 후 안정. 특이사항 없음."
                  className="w-full rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-[11.5px] leading-relaxed text-ink-800 placeholder:text-ink-300 read-only:border-transparent read-only:bg-ink-50/40 focus:border-brand-400 focus:outline-none"
                />
              </label>
            </div>
          </div>

          {/* 야간근무 준비 + 야간근무 점검 — 원본처럼 좌우 2단 */}
          <div className="grid gap-0 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
            <div className="border-b border-ink-100 px-3 py-2.5 md:border-b-0 md:border-r sm:px-4">
              <div className="mb-2 flex items-center gap-1.5 text-[12px] font-bold text-ink-800">
                야간근무 준비 <span className="text-[10px] font-medium text-ink-400">(√표시)</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1 text-[11px] font-semibold text-ink-600">
                  시간
                  <input
                    type="time"
                    value={log.prepTime}
                    readOnly={!editing}
                    onChange={(e) => setText('prepTime', e.target.value)}
                    aria-label="야간근무 준비 시간"
                    className="h-[28px] w-[92px] rounded-md border border-ink-200 px-1.5 text-[11.5px] read-only:border-transparent read-only:bg-transparent"
                  />
                </label>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-ink-600">
                  현원
                  <input
                    value={log.present}
                    readOnly={!editing}
                    onChange={(e) => setText('present', e.target.value.replace(/[^0-9]/g, ''))}
                    inputMode="numeric"
                    placeholder={String(admitted.length)}
                    aria-label="현원"
                    className="num h-[28px] w-[44px] rounded-md border border-ink-200 px-1 text-center text-[11.5px] read-only:border-transparent read-only:bg-transparent"
                  />
                  명 / 정원
                  <input
                    value={log.capacity}
                    readOnly={!editing}
                    onChange={(e) => setText('capacity', e.target.value.replace(/[^0-9]/g, ''))}
                    inputMode="numeric"
                    placeholder={String(state.residents.length)}
                    aria-label="정원"
                    className="num h-[28px] w-[44px] rounded-md border border-ink-200 px-1 text-center text-[11.5px] read-only:border-transparent read-only:bg-transparent"
                  />
                  명
                </label>
              </div>
              <div className="mt-2 space-y-1">
                {PREP_ITEMS.map((p) => (
                  <label
                    key={`prep-${p.key}`}
                    className={cn(
                      'flex cursor-pointer items-start gap-2 rounded-lg border px-2 py-1.5 text-[11.5px] transition',
                      log.prep?.[p.key] ? 'border-brand-300 bg-brand-50/60 text-brand-900' : 'border-ink-200 bg-white text-ink-700',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={!!log.prep?.[p.key]}
                      onChange={() => togglePrep(p.key)}
                      disabled={!editing}
                      className="mt-[2px] h-[15px] w-[15px] accent-brand-600"
                    />
                    <span className="min-w-0 flex-1 leading-snug">{p.label}</span>
                  </label>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-ink-200 bg-ink-50/50 px-2 py-1.5">
                <span className="text-[10.5px] font-bold text-ink-600">근무자 서명</span>
                <RecordSign
                  screen="care-night"
                  docKey="care-night"
                  docNo="2-7"
                  docTitle="야간 순찰 기록"
                  scope={`${date}|staff`}
                  snapshot={`야간 순찰 기록 · ${date} · 근무자`}
                  compact
                />
              </div>
            </div>

            <div className="px-3 py-2.5 sm:px-4">
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px] font-bold text-ink-800">
                야간근무 점검 <span className="text-[10px] font-medium text-ink-400">(√표시)</span>
                <span className="ml-auto flex items-center gap-2 text-[10.5px] font-semibold text-ink-500">
                  <label className="flex items-center gap-1">
                    1차 당일 24:
                    <input
                      value={log.checkAt?.['1'] ?? ''}
                      readOnly={!editing}
                      onChange={(e) => setCheckAt('1', e.target.value)}
                      placeholder="00"
                      aria-label="1차 점검 시각"
                      className="num h-[24px] w-[42px] rounded-md border border-ink-200 px-1 text-center text-[11px] read-only:border-transparent read-only:bg-transparent"
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    2차 익일 04:
                    <input
                      value={log.checkAt?.['2'] ?? ''}
                      readOnly={!editing}
                      onChange={(e) => setCheckAt('2', e.target.value)}
                      placeholder="00"
                      aria-label="2차 점검 시각"
                      className="num h-[24px] w-[42px] rounded-md border border-ink-200 px-1 text-center text-[11px] read-only:border-transparent read-only:bg-transparent"
                    />
                  </label>
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[380px] border-collapse text-[11.5px]">
                  <thead>
                    <tr className="bg-ink-50 text-ink-500">
                      <th className="border border-ink-200 px-2 py-1 text-left font-bold">점검항목</th>
                      <th className="w-[64px] border border-ink-200 px-1 py-1 text-center font-bold">1차 점검</th>
                      <th className="w-[64px] border border-ink-200 px-1 py-1 text-center font-bold">2차 점검</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CHECK_GROUPS.map((g) =>
                      g.items.map((it, i) => (
                        <tr key={`ck-${g.key}-${it.key}`}>
                          {i === 0 ? (
                            <td rowSpan={g.items.length} className="w-[74px] border border-ink-200 bg-ink-50/60 px-1 py-1 text-center text-[10.5px] font-bold text-ink-600">
                              {g.label}
                            </td>
                          ) : null}
                          <td className="border border-ink-200 px-2 py-[5px] text-[11.5px] text-ink-700">{it.label}</td>
                          {(['1', '2'] as const).map((col) => (
                            <td key={`ck-${it.key}-${col}`} className="border border-ink-200 px-1 py-[3px] text-center">
                              <button
                                type="button"
                                onClick={() => toggle(col, it.key)}
                                aria-pressed={!!log.checks?.[col]?.[it.key]}
                                aria-label={`${col}차 ${it.label}`}
                                className={cn(
                                  'grid h-[24px] w-[34px] place-items-center rounded-md border text-[13px] font-bold transition',
                                  log.checks?.[col]?.[it.key]
                                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                                    : 'border-ink-200 bg-white text-ink-300 hover:border-brand-300',
                                )}
                              >
                                {log.checks?.[col]?.[it.key] ? '√' : '·'}
                              </button>
                            </td>
                          ))}
                        </tr>
                      )),
                    )}
                    <tr>
                      <th className="border border-ink-200 bg-ink-50/60 px-2 py-1 text-left text-[11px] font-bold text-ink-600">특이사항</th>
                      <td colSpan={2} className="border border-ink-200 px-1.5 py-1">
                        <textarea
                          value={log.special}
                          readOnly={!editing}
                          onChange={(e) => setText('special', e.target.value)}
                          rows={2}
                          aria-label="야간 점검 특이사항"
                          placeholder="예) 24:30 어5 생활실 밖 배회 — 안내 후 24:45 입실 확인 / 02:10 화재경보기 오작동 점검"
                          className="w-full rounded-md border border-ink-200 bg-white px-2 py-1 text-[11px] leading-relaxed read-only:border-transparent read-only:bg-transparent"
                        />
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-ink-200 bg-ink-50/60 px-2 py-1 text-left text-[11px] font-bold text-ink-600">조치사항</th>
                      <td colSpan={2} className="border border-ink-200 px-1.5 py-1">
                        <textarea
                          value={log.action}
                          readOnly={!editing}
                          onChange={(e) => setText('action', e.target.value)}
                          rows={2}
                          aria-label="야간 점검 조치사항"
                          placeholder="예) 배회 원인 확인 — 낮 프로그램 참여 독려. 시설장에게 06:30 보고."
                          className="w-full rounded-md border border-ink-200 bg-white px-2 py-1 text-[11px] leading-relaxed read-only:border-transparent read-only:bg-transparent"
                        />
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-ink-200 bg-ink-50/60 px-2 py-1 text-left text-[11px] font-bold text-ink-600">점검자 서명</th>
                      <td className="border border-ink-200 px-1 py-1 text-center">
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-[9px] font-bold text-ink-500">1차</span>
                          <RecordSign screen="care-night" docKey="care-night" docNo="2-7" docTitle="야간 순찰 기록" scope={`${date}|1`} snapshot={`야간 순찰 1차 점검 · ${date}`} compact />
                        </div>
                      </td>
                      <td className="border border-ink-200 px-1 py-1 text-center">
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-[9px] font-bold text-ink-500">2차</span>
                          <RecordSign screen="care-night" docKey="care-night" docNo="2-7" docTitle="야간 순찰 기록" scope={`${date}|2`} snapshot={`야간 순찰 2차 점검 · ${date}`} compact />
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 야간근무수칙 · 시설장 확인 */}
          <div className="grid gap-0 border-t border-ink-100 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
            <div className="px-3 py-2.5 sm:px-4">
              <div className="mb-1.5 text-[12px] font-bold text-ink-800">야간근무수칙</div>
              <ul className="space-y-1 text-[11px] leading-relaxed text-ink-600">
                {RULES.map((r, i) => (
                  <li key={`r-${i}`} className="flex gap-1.5">
                    <span className="text-ink-300">·</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-ink-200 bg-ink-50/50 px-2 py-1.5">
                <span className="text-[10.5px] font-bold text-ink-600">근무자 서명 (수칙 확인)</span>
                <RecordSign screen="care-night" docKey="care-night" docNo="2-7" docTitle="야간 순찰 기록" scope={`${date}|rules`} snapshot={`야간 근무수칙 확인 · ${date}`} compact />
              </div>
            </div>
            <div className="border-t border-ink-100 px-3 py-2.5 md:border-l md:border-t-0 sm:px-4">
              <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-bold text-ink-800">
                시설장 확인 <span className="text-[10px] font-medium text-ink-400">(√표시)</span>
              </div>
              <div className="space-y-1">
                {CHIEF_ITEMS.map((c) => (
                  <label
                    key={`chief-${c.key}`}
                    className={cn(
                      'flex cursor-pointer items-start gap-2 rounded-lg border px-2 py-1.5 text-[11px] transition',
                      log.chief?.[c.key] ? 'border-brand-300 bg-brand-50/60 text-brand-900' : 'border-ink-200 bg-white text-ink-700',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={!!log.chief?.[c.key]}
                      onChange={() => toggleChief(c.key)}
                      disabled={!editing}
                      className="mt-[2px] h-[15px] w-[15px] accent-brand-600"
                    />
                    <span className="min-w-0 flex-1 leading-snug">{c.label}</span>
                  </label>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-ink-200 bg-ink-50/50 px-2 py-1.5">
                <span className="text-[10.5px] font-bold text-ink-600">시설장 서명</span>
                <RecordSign screen="care-night" docKey="care-night" docNo="2-7" docTitle="야간 순찰 기록" scope={`${date}|chief`} snapshot={`야간 순찰 기록 시설장 확인 · ${date}`} compact />
              </div>
            </div>
          </div>
        </FormGate>

        <div className="grid grid-cols-3 gap-2 border-t border-ink-100 px-3 py-2.5 sm:px-4">
          <Stat label="야간근무 준비" value={`${counts.prep}/${PREP_ITEMS.length}`} unit="항목" tone={counts.prep === PREP_ITEMS.length ? 'brand' : 'warn'} />
          <Stat label="1차 점검" value={`${counts.one}/10`} unit="항목" tone={counts.one ? 'brand' : 'warn'} />
          <Stat label="2차 점검" value={`${counts.two}/10`} unit="항목" tone={counts.two ? 'brand' : 'warn'} />
        </div>
        <div className="border-t border-ink-100 px-3 py-2 text-[11px] leading-relaxed text-ink-400">
          · 야간(22시~익일 06시) 순찰은 24시·익일 04시 두 차례가 기본입니다(2시간 단위 순찰). 특이사항이 있으면 발생 시각과 내용을 남기고 조치 결과를 조치사항에 적습니다.
          <br />· 이 기록이 평가 매뉴얼 「야간보호」 지표의 증빙입니다. 하루 한 장씩 남기면 최근 7일 야간 점검이 자동 집계됩니다.
        </div>
      </Card>

      <EditFooterBar
        editing={editing}
        onSave={() => {
          gate.save()
          setFlash('야간 순찰 기록을 저장했습니다.')
        }}
        onCancel={() => gate.cancel()}
        summary={`${date} · 1차 ${counts.one}/10 · 2차 ${counts.two}/10`}
      />
    </>
  )
}
