import { useState } from 'react'
import { useStore } from '../lib/store'
import { Badge, Btn, Field, Icon, Inp, Modal, Pick, Sel } from './ui'
import { SigImage, SignModal, signDocLink } from './Signature'
import { COMMITTEE_ROLES, attendeesOf, committeeOf, memberSigOf, nextMemberId } from '../lib/committee'
import type { CommitteeMember } from '../lib/types'
import { todayISO } from '../lib/date'
import { cn } from '../lib/cn'

/* 회의록 쓰기·출력 창의 참석 위원 고르기 — 고른 위원 서명만 서명란에 찍힌다 */
export function CommitteeAttendPicker({ period }: { period: string }) {
  const { state, update } = useStore()
  const all = committeeOf(state)
  if (!all.length) return null
  const picked = attendeesOf(state, period)
  const ids = new Set(picked.map((m) => m.id))

  const toggle = (id: string) => {
    update((d) => {
      const cur = d.committeeAttend?.[period] ?? all.map((m) => m.id)
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
      d.committeeAttend = { ...(d.committeeAttend ?? {}), [period]: next }
    })
  }

  return (
    <div className="rounded-xl border border-manual-200 bg-manual-50/40 px-3 py-2" data-attend-picker>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11.5px] font-extrabold text-ink-800">참석 위원</span>
        <span className="rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-manual-700 ring-1 ring-manual-200">
          {picked.length}/{all.length}
        </span>
        <span className="hidden text-[10.5px] text-ink-500 sm:inline">고른 위원의 등록 서명이 회의록 서명란에 그대로 찍힙니다</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {all.map((m) => {
          const on = ids.has(m.id)
          const ev = memberSigOf(state, m)
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => toggle(m.id)}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2 py-[3px] text-[11px] font-semibold transition',
                on ? 'border-manual-600 bg-manual-600 text-white' : 'border-ink-200 bg-white text-ink-500 hover:border-manual-300',
              )}
            >
              {m.name}
              <span className={cn('text-[9.5px] font-bold', on ? 'text-white/80' : 'text-ink-400')}>{m.role.replace('\(위원장\)', '')}</span>
              {ev ? null : <span className={cn('text-[9px]', on ? 'text-white/70' : 'text-danger-500')}>서명 전</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────
 * 운영위원 서명 등록 — 3번 운영위원회 지표 패널 안
 *  · 위원 한 사람마다 서명을 한 번 등록해 두면, 분기마다 다시 그리지 않고
 *    공단서식 8 회의록 '참석 위원 서명란'에 그대로 찍힌다.
 *  · 내부 직원은 이미 등록한 전자서명을 그대로 쓴다(패드로 다시 등록할 수도 있다).
 *  · 최초 등록은 본인 휴대폰 손가락 서명만 — PC에서는 QR로 휴대폰을 연다(SignModal).
 * ──────────────────────────────────────────────────────────── */

export function CommitteeSignPanel() {
  const { state, update, setFlash } = useStore()
  const list = committeeOf(state)
  const [sign, setSign] = useState<CommitteeMember | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [draft, setDraft] = useState<{ name: string; role: string; staffId: string }>({
    name: '',
    role: '외부위원',
    staffId: '',
  })

  const signed = list.filter((m) => !!memberSigOf(state, m)).length

  const writeList = (fn: (rows: CommitteeMember[]) => CommitteeMember[]) => {
    update((d) => {
      d.committee = fn(d.committee ?? committeeOf(state))
    })
  }

  const addMember = () => {
    const name = draft.name.trim() || state.staff.find((s) => s.id === draft.staffId)?.name || ''
    if (!name) {
      setFlash('위원 이름을 적어 주세요.')
      return
    }
    const row: CommitteeMember = {
      id: nextMemberId(list),
      name,
      role: draft.role,
      staffId: draft.staffId || undefined,
      at: todayISO(),
    }
    writeList((rows) => [...rows, row])
    setAddOpen(false)
    setDraft({ name: '', role: '외부위원', staffId: '' })
    setFlash(`${row.name} 위원을 명부에 올렸습니다. [서명 등록]으로 서명을 받아 두세요.`)
  }

  const removeMember = (m: CommitteeMember) => {
    if (!confirm(`${m.name} 위원을 운영위원 명부에서 뺄까요? 이미 쓴 회의록의 서명란은 그대로 남습니다.`)) return
    writeList((rows) => rows.filter((x) => x.id !== m.id))
    setFlash(`${m.name} 위원을 명부에서 뺐습니다.`)
  }

  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-manual-200 bg-white shadow-card" data-committee-panel>
      <div className="flex flex-wrap items-center gap-2 border-b border-manual-100 bg-manual-50/70 px-3 py-2">
        <span className="grid h-5 w-5 place-items-center rounded-md bg-manual-600 text-white">
          <Icon.pen className="h-3 w-3" />
        </span>
        <span className="text-[12.5px] font-extrabold text-ink-800">운영위원 서명 등록</span>
        <span className="rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-manual-700 ring-1 ring-manual-200">
          서명 {signed}/{list.length}
        </span>
        <span className="hidden text-[10.5px] text-ink-500 sm:inline">
          한 번 등록하면 분기 회의록(공단서식 8) 참석 위원 서명란에 그대로 찍힙니다
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-ink-200 bg-white px-2 text-[11px] font-bold text-ink-600 hover:border-manual-300 hover:text-manual-700"
          >
            <Icon.plus className="h-3 w-3" /> 위원 추가
          </button>
        </div>
      </div>

      <div className="grid gap-1.5 p-2 sm:grid-cols-2">
        {list.map((m) => {
          const ev = memberSigOf(state, m)
          const staff = m.staffId ? state.staff.find((s) => s.id === m.staffId) : undefined
          return (
            <div key={m.id} className="flex items-center gap-2 rounded-lg border border-ink-100 px-2 py-1.5" data-member={m.id}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-100 text-[11.5px] font-extrabold text-ink-600">
                {m.name.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1">
                  <b className="truncate text-[12px] font-bold text-ink-900">{m.name}</b>
                  <span className="shrink-0 rounded bg-manual-50 px-1 py-[1px] text-[9.5px] font-bold text-manual-700">{m.role}</span>
                </span>
                <span className="mt-0.5 block truncate text-[10px] text-ink-400">
                  {ev ? `${ev.from} · ${ev.at.slice(0, 10).replace(/-/g, '.')}` : staff ? '직원 전자서명 미등록' : '서명 미등록'}
                </span>
              </span>
              {ev ? <SigImage dataUrl={ev.dataUrl} label="서명" height={26} className="max-w-[86px]" /> : null}
              <button
                type="button"
                onClick={() => setSign(m)}
                className={cn(
                  'shrink-0 rounded-md px-1.5 py-[3px] text-[10.5px] font-bold transition',
                  ev ? 'border border-ink-200 bg-white text-ink-500 hover:text-ink-800' : 'bg-manual-600 text-white hover:bg-manual-700',
                )}
                title={ev ? '서명을 다시 등록합니다' : '손서명 패드로 서명을 등록합니다'}
              >
                {ev ? '다시' : '서명 등록'}
              </button>
              <button
                type="button"
                onClick={() => removeMember(m)}
                title="이 위원을 명부에서 빼기"
                aria-label={`${m.name} 위원 빼기`}
                className="grid h-6 w-6 shrink-0 place-items-center rounded text-ink-300 hover:bg-danger-50 hover:text-danger-600"
              >
                <Icon.close className="h-3 w-3" />
              </button>
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-manual-100 bg-manual-50/40 px-3 py-1.5 text-[10.5px] text-ink-500">
        <span>회의록을 쓸 때 참석 위원을 고르면 그 위원 서명만 서명란에 찍힙니다.</span>
        <span className="ml-auto text-ink-400">최초 등록은 본인 휴대폰 손가락 서명</span>
      </div>

      <SignModal
        open={sign !== null}
        onClose={() => setSign(null)}
        title={sign ? `운영위원 서명 — ${sign.name}` : '운영위원 서명'}
        sub={sign ? `${sign.role} · 한 번 등록하면 다음 분기 회의록에도 그대로 찍힙니다` : undefined}
        link={sign ? signDocLink('evalPrep', 'committee', sign.id) : ''}
        signerName={sign?.name ?? ''}
        signerRole={sign?.role}
        onComplete={(dataUrl, meta) => {
          if (!sign) return
          const at = meta.signedAt.slice(0, 10)
          writeList((rows) => rows.map((x) => (x.id === sign.id ? { ...x, sig: { dataUrl, at, device: meta.device } } : x)))
          setSign(null)
          setFlash(`${sign.name} 위원 서명을 등록했습니다 — 회의록 서명란에 바로 찍힙니다.`)
        }}
        doneLabel="서명 등록"
      />

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="운영위원 추가"
        sub="운영위원회 위원은 5인 이상 — 내부 직원과 보호자 대표·외부위원을 함께 둡니다."
        size="sm"
        footer={
          <>
            <Btn onClick={() => setAddOpen(false)}>취소</Btn>
            <Btn variant="primary" onClick={addMember}>
              <Icon.plus className="h-4 w-4" /> 명부에 올리기
            </Btn>
          </>
        }
      >
        <div className="space-y-2.5">
          <Field label="내부 직원이면">
            <Sel
              value={draft.staffId}
              onChange={(v) => {
                const s = state.staff.find((x) => x.id === v)
                setDraft({ ...draft, staffId: v, name: s?.name ?? draft.name })
              }}
              options={[{ value: '', label: '직접 입력 (보호자 대표·외부위원)' }, ...state.staff.map((s) => ({ value: s.id, label: `${s.name} · ${s.roles.join('·')}` }))]}
            />
          </Field>
          <Field label="이름">
            <Inp value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} placeholder="예: 박정숙" />
          </Field>
          <Field label="구분">
            <Pick
              value={draft.role}
              onPick={(v) => setDraft({ ...draft, role: v })}
              ariaLabel="위원 구분"
              options={COMMITTEE_ROLES.map((r) => ({ value: r, label: r }))}
            />
          </Field>
          <div className="rounded-lg bg-ink-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-ink-500">
            내부 직원은 이미 등록한 전자서명이 그대로 쓰입니다. 보호자 대표·외부위원은 명부에 올린 뒤 [서명 등록]으로 본인
            휴대폰에서 손가락 서명을 받아 두세요.
          </div>
        </div>
      </Modal>
    </div>
  )
}
