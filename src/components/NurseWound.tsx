import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { Area, Badge, Btn, Card, CardHead, Field, Icon, Inp, Modal, Pick } from './ui'
import { cn } from '../lib/cn'
import { fmtKo, todayISO } from '../lib/date'
import type { MenuRecord, Resident } from '../lib/types'
import { WOUND_CARE, WOUND_DEPTH, WOUND_EXUDATE, WOUND_ODOR } from '../data/nurseForms'
import { PrintTable } from './PrintDocs'

/* ────────────────────────────────────────────────────────────
 * 3-1 한 화면 안의 주간 욕창 기록 — 발생 시 주 1회
 *  · 부위·깊이(1~4단계)·크기·삼출물·처치를 그 주에 남긴다.
 *  · 저장은 3-6 욕창발생 관리·처치(T181)와 같은 records['nurse-wound'].
 * ──────────────────────────────────────────────────────────── */

export function woundRowsOf(state: ReturnType<typeof useStore>['state'], rid: string, days: string[]) {
  const from = days[0]
  const to = days[days.length - 1]
  return (state.records?.['nurse-wound'] ?? [])
    .filter((x) => x.rid === rid && (x.values.date ?? '') >= from && (x.values.date ?? '') <= to)
    .slice()
    .sort((a, b) => (a.values.date ?? '').localeCompare(b.values.date ?? ''))
}

export function NurseWoundWeek({ resident, days, editing, onTouch }: { resident: Resident; days: string[]; editing: boolean; onTouch: () => void }) {
  const { state, update, setFlash } = useStore()
  const rows = useMemo(() => woundRowsOf(state, resident.id, days), [state, resident.id, days])
  const [form, setForm] = useState<MenuRecord | null>(null)

  const blank = (): MenuRecord => ({
    id: `wound-${resident.id}-${Date.now()}`,
    rid: resident.id,
    values: {
      date: days[Math.min(days.length - 1, new Date().getDay() === 0 ? 6 : new Date().getDay() - 1)] ?? todayISO(),
      site: '',
      size: '',
      color: '',
      depth: WOUND_DEPTH[0],
      exudate: WOUND_EXUDATE[0],
      odor: WOUND_ODOR[0],
      care: '',
      memo: '',
      author: state.session?.userId ?? '',
    },
  })

  const save = () => {
    if (!form) return
    update((d) => {
      d.records = d.records ?? {}
      const list = d.records['nurse-wound'] ?? []
      const i = list.findIndex((x) => x.id === form.id)
      if (i >= 0) list[i] = form
      else list.push(form)
      d.records['nurse-wound'] = list
    })
    setForm(null)
    setFlash('주간 욕창 기록을 저장했습니다.')
  }

  return (
    <Card>
      <CardHead
        title="주간 욕창 부위·깊이 기록"
        sub="욕창이 발생한 경우 주 1회 부위·깊이(1~4단계)·크기·삼출물·처치를 남깁니다. 3-6 욕창발생 관리·처치와 같은 기록입니다."
        icon={<Icon.check />}
        right={
          <div className="flex items-center gap-1.5">
            <Badge tone={rows.length ? 'warn' : 'brand'}>{rows.length ? `${rows.length}건` : '이번 주 없음'}</Badge>
            {editing ? (
              <Btn size="sm" onClick={() => setForm(blank())}>
                <Icon.plus className="h-3.5 w-3.5" /> 기록 추가
              </Btn>
            ) : null}
          </div>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-[11.5px]">
          <thead>
            <tr className="bg-ink-50 text-[11px] text-ink-500">
              {['기록일', '부위', '깊이(단계)', '크기', '삼출물·냄새', '처치', '기록자'].map((h) => (
                <th key={h} className="border border-ink-200 px-2 py-1.5 text-left font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id}>
                <td className="num border border-ink-200 px-2 py-1 text-ink-700">{x.values.date}</td>
                <td className="border border-ink-200 px-2 py-1 font-semibold text-ink-800">{x.values.site || '—'}</td>
                <td className="border border-ink-200 px-2 py-1">{x.values.depth || '—'}</td>
                <td className="border border-ink-200 px-2 py-1">{x.values.size || '—'}</td>
                <td className="border border-ink-200 px-2 py-1 text-[11px]">{[x.values.exudate, x.values.odor].filter(Boolean).join(' · ') || '—'}</td>
                <td className="border border-ink-200 px-2 py-1 text-[11px]">{x.values.care || '—'}</td>
                <td className="border border-ink-200 px-2 py-1 text-[11px]">{x.values.author || '—'}</td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td colSpan={7} className="border border-ink-200 px-2 py-4 text-center text-[11px] text-ink-400">
                  이번 주 욕창 기록이 없습니다. 욕창이 없으면 비워 두고, 발생 시 주 1회 기록합니다.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-ink-100 px-3 py-1.5 text-[10.5px] text-ink-400">
        <span>깊이 ① 피부색변화 ② 물집/표피파괴 ③ 피하조직노출 ④ 근조직·뼈노출</span>
        <span>
          {fmtKo(days[0])} ~ {fmtKo(days[6])}
        </span>
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} size="lg" title="주간 욕창 기록" sub={`${resident.name} · ${fmtKo(days[0])} ~ ${fmtKo(days[6])}`} footer={<><Btn onClick={() => setForm(null)}>취소</Btn><Btn variant="primary" onClick={save}>저장</Btn></>}>
        {form ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="기록일">
              <Inp type="date" value={form.values.date ?? ''} onChange={(v) => setForm({ ...form, values: { ...form.values, date: v } })} />
            </Field>
            <Field label="부위">
              <Inp value={form.values.site ?? ''} onChange={(v) => setForm({ ...form, values: { ...form.values, site: v } })} placeholder="예) 천골부" />
            </Field>
            <Field label="깊이(단계)">
              <Pick value={form.values.depth ?? ''} onPick={(v) => setForm({ ...form, values: { ...form.values, depth: v } })} options={WOUND_DEPTH.map((x) => ({ value: x, label: x }))} />
            </Field>
            <Field label="크기">
              <Inp value={form.values.size ?? ''} onChange={(v) => setForm({ ...form, values: { ...form.values, size: v } })} placeholder="예) 2.5×1.8cm" />
            </Field>
            <Field label="삼출물">
              <Pick value={form.values.exudate ?? ''} onPick={(v) => setForm({ ...form, values: { ...form.values, exudate: v } })} options={WOUND_EXUDATE.map((x) => ({ value: x, label: x }))} />
            </Field>
            <Field label="냄새">
              <Pick value={form.values.odor ?? ''} onPick={(v) => setForm({ ...form, values: { ...form.values, odor: v } })} options={WOUND_ODOR.map((x) => ({ value: x, label: x }))} />
            </Field>
            <Field label="처치" className="sm:col-span-2">
              <Pick value={form.values.care ?? ''} onPick={(v) => setForm({ ...form, values: { ...form.values, care: v } })} options={WOUND_CARE.map((x) => ({ value: x, label: x }))} />
            </Field>
            <Field label="특이사항" className="sm:col-span-2">
              <Area value={form.values.memo ?? ''} onChange={(v) => setForm({ ...form, values: { ...form.values, memo: v } })} rows={2} />
            </Field>
          </div>
        ) : null}
      </Modal>
    </Card>
  )
}

/** 인쇄용 주간 욕창 표 */
export function NurseWoundPrint({ resident, days }: { resident: Resident; days: string[] }) {
  const { state } = useStore()
  const rows = woundRowsOf(state, resident.id, days)
  return (
    <>
      <div className="mt-1 text-[9px] font-bold">■ 주간 욕창 부위·깊이 기록 (발생 시 주 1회)</div>
      <PrintTable
        head={['기록일', '부위', '깊이(단계)', '크기', '삼출물·냄새', '처치', '기록자']}
        rows={
          rows.length
            ? rows.map((x) => [x.values.date, x.values.site, x.values.depth, x.values.size, [x.values.exudate, x.values.odor].filter(Boolean).join(' · '), x.values.care, x.values.author])
            : [['이번 주 욕창 없음', '', '', '', '', '', '']]
        }
      />
    </>
  )
}
