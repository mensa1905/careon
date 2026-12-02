import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { Badge, Btn, Field, Icon, Inp, Pick } from './ui'
import { cn } from '../lib/cn'
import { GuardianSignButton, SigImage } from './Signature'
import { docSnapshot } from '../lib/signDoc'
import {
  CONSENT_DOC_LABEL,
  CONSENT_METHODS,
  CONSENT_STATES,
  CONSENT_STATE_TONE,
  approveConsent,
  consentKey,
  consentOf,
  signTypeOf,
} from '../lib/guardian'
import type { ConsentDoc, ConsentMethod, ConsentState, GuardianConsent } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 보호자 동의란 (1-0 개인 편철)
 *  · 보호자 성명·관계 / 동의 상태(동의 완료·서명 대기·미동의) / 동의 일시 /
 *    동의 방법(직접 서명·모바일 전자서명 링크·유선 확인) / 비고 를 한 칸에 모은다.
 *  · [보호자 동의 처리] 한 번으로 '동의 완료'가 저장되고, [서명 받기]는 10-12 보호자
 *    전자서명(링크·6자리 코드)으로 보낸다. 회수된 서명은 이 칸과 인쇄물에 그대로 찍힌다.
 * ──────────────────────────────────────────────────────────── */

export function GuardianConsentPanel({
  rid,
  doc,
  className,
}: {
  rid: string
  doc: ConsentDoc
  className?: string
}) {
  const { state, update, setFlash } = useStore()
  const saved = consentOf(state, rid, doc)
  const me = state.staff.find((s) => s.id === state.session?.userId)
  const myName = me?.name ?? '관리자'
  const sig = state.signatures?.[`guardian:${rid}:${signTypeOf(doc)}`]
  const [form, setForm] = useState<GuardianConsent>(saved)
  const [dirty, setDirty] = useState(false)

  /* 수급자·서류가 바뀌면 그 서류의 저장값으로 다시 채운다 */
  useEffect(() => {
    setForm(consentOf(state, rid, doc))
    setDirty(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rid, doc, saved.state, saved.date, saved.method, saved.at])

  const put = (next: GuardianConsent) => {
    update((d) => {
      d.guardianConsents = d.guardianConsents ?? {}
      d.guardianConsents[consentKey(rid, doc)] = next
    })
  }

  const patch = (p: Partial<GuardianConsent>) => {
    setForm((f) => ({ ...f, ...p }))
    setDirty(true)
  }

  const save = () => {
    const now = new Date().toISOString()
    const next: GuardianConsent = {
      ...form,
      key: consentKey(rid, doc),
      rid,
      doc,
      by: myName,
      at: now,
      log: [...(form.log ?? []), { at: now, action: `보호자 동의란 저장(${form.state})`, by: myName }],
    }
    put(next)
    setForm(next)
    setDirty(false)
    setFlash(`${CONSENT_DOC_LABEL[doc]} — 보호자 동의란을 저장했습니다. (${next.state})`)
  }

  /* 원클릭 동의 처리 — 상태·일시·처리자를 한 번에 남긴다 */
  const approve = () => {
    const next = approveConsent(state, rid, doc, myName, form.method)
    put(next)
    setForm(next)
    setDirty(false)
    setFlash(
      `${CONSENT_DOC_LABEL[doc]} — 보호자 ${next.name || '보호자'}(${next.relation || '—'}) 동의 완료로 처리했습니다. (${next.date} · ${next.method})`,
    )
  }

  const tone = CONSENT_STATE_TONE[form.state]

  return (
    <div className={cn('rounded-xl border border-ink-200 bg-ink-50/40', className)}>
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 bg-white/70 px-3 py-2">
        <span className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-ink-800">
          <Icon.check className="h-3.5 w-3.5 text-brand-600" /> 보호자 동의란
        </span>
        <Badge tone={tone}>{form.state}</Badge>
        {sig ? <Badge tone="blue">전자서명 회수</Badge> : null}
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          <GuardianSignButton
            rid={rid}
            docType={signTypeOf(doc)}
            docTitle={`${CONSENT_DOC_LABEL[doc]} 보호자 동의`}
            snapshot={docSnapshot(state, rid, signTypeOf(doc))}
            size="xs"
          />
          <Btn size="xs" variant="primary" onClick={approve}>
            <Icon.check className="h-3.5 w-3.5" /> 보호자 동의 처리
          </Btn>
        </span>
      </div>

      <div className="grid gap-2 px-3 py-2.5 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="보호자 성명">
          <Inp value={form.name} onChange={(v) => patch({ name: v })} placeholder="보호자 이름" />
        </Field>
        <Field label="관계">
          <Inp value={form.relation} onChange={(v) => patch({ relation: v })} placeholder="자·녀·배우자" />
        </Field>
        <Field label="연락처">
          <Inp value={form.phone} onChange={(v) => patch({ phone: v })} placeholder="010-0000-0000" />
        </Field>
        <Field label="동의 상태">
          <Pick
            value={form.state}
            ariaLabel="보호자 동의 상태"
            size="sm"
            onPick={(v) => patch({ state: v as ConsentState })}
            options={CONSENT_STATES.map((s) => ({ value: s, label: s }))}
          />
        </Field>
        <Field label="동의 일시">
          <Inp type="date" value={form.date} onChange={(v) => patch({ date: v })} />
        </Field>
        <Field label="동의 방법">
          <Pick
            value={form.method}
            ariaLabel="보호자 동의 방법"
            size="sm"
            onPick={(v) => patch({ method: v as ConsentMethod })}
            options={CONSENT_METHODS.map((m) => ({
              value: m,
              label: m === '모바일 전자서명' ? '모바일 전자서명 링크' : m,
            }))}
          />
        </Field>
        <Field label="비고" className="sm:col-span-2">
          <Inp value={form.note} onChange={(v) => patch({ note: v })} placeholder="설명·확인 사항" />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-ink-200 px-3 py-2">
        <span className="text-[11px] font-bold text-ink-500">보호자 서명</span>
        <SigImage dataUrl={sig?.dataUrl} height={34} label="보호자 서명" />
        {sig ? (
          <span className="text-[11px] text-ink-500">
            {sig.signerName}({sig.relation}) · {sig.signedAt.replace('T', ' ').slice(0, 16)} · 전자서명
          </span>
        ) : (
          <span className="text-[11px] text-ink-400">아직 회수된 전자서명이 없습니다 — 직접 서명이면 인쇄물 서명란에 받습니다.</span>
        )}
        <span className="ml-auto flex items-center gap-2">
          {form.at ? (
            <span className="text-[10.5px] text-ink-400">
              마지막 처리 {form.by || '—'} · {form.at.replace('T', ' ').slice(0, 16)}
            </span>
          ) : null}
          <Btn size="xs" onClick={save} disabled={!dirty}>
            <Icon.save className="h-3.5 w-3.5" /> {dirty ? '동의란 저장' : '저장됨'}
          </Btn>
        </span>
      </div>
    </div>
  )
}

/* ───────── 인쇄물 — 보호자 동의란(성명·관계·방법·일시·서명/인) ───────── */

export function PrintConsentBlock({
  rid,
  doc,
  className,
}: {
  rid: string
  doc: ConsentDoc
  className?: string
}) {
  const { state } = useStore()
  const c = consentOf(state, rid, doc)
  const sig = state.signatures?.[`guardian:${rid}:${signTypeOf(doc)}`]
  const st: ConsentState = c.state
  return (
    <div className={cn('mb-2 border border-neutral-500', className)}>
      <div className="border-b border-neutral-500 bg-neutral-100 px-1.5 py-1 text-[10px] font-bold">
        보호자 동의 — {CONSENT_DOC_LABEL[doc]}
      </div>
      <table className="w-full border-collapse text-[9.5px]">
        <tbody>
          <tr>
            <th className="w-[13%] border border-neutral-400 bg-neutral-50 px-1 py-0.5 text-left font-bold">보호자 성명</th>
            <td className="w-[20%] border border-neutral-400 px-1 py-0.5">{c.name || '—'}</td>
            <th className="w-[10%] border border-neutral-400 bg-neutral-50 px-1 py-0.5 text-left font-bold">관계</th>
            <td className="w-[13%] border border-neutral-400 px-1 py-0.5">{c.relation || '—'}</td>
            <th className="w-[12%] border border-neutral-400 bg-neutral-50 px-1 py-0.5 text-left font-bold">동의 상태</th>
            <td className="border border-neutral-400 px-1 py-0.5 font-bold">{st}</td>
          </tr>
          <tr>
            <th className="border border-neutral-400 bg-neutral-50 px-1 py-0.5 text-left font-bold">동의 방법</th>
            <td className="border border-neutral-400 px-1 py-0.5">{st === '미동의' ? '—' : c.method}</td>
            <th className="border border-neutral-400 bg-neutral-50 px-1 py-0.5 text-left font-bold">동의 일시</th>
            <td className="border border-neutral-400 px-1 py-0.5">{c.date || '—'}</td>
            <th className="border border-neutral-400 bg-neutral-50 px-1 py-0.5 text-left font-bold">연락처</th>
            <td className="border border-neutral-400 px-1 py-0.5">{c.phone || '—'}</td>
          </tr>
          <tr>
            <th className="border border-neutral-400 bg-neutral-50 px-1 py-0.5 text-left font-bold">확인 내용</th>
            <td colSpan={3} className="border border-neutral-400 px-1 py-0.5 leading-snug">
              위 {CONSENT_DOC_LABEL[doc]}의 내용을 설명받고 이에 동의합니다.
              {c.note ? ` (${c.note})` : ''}
            </td>
            <th className="border border-neutral-400 bg-neutral-50 px-1 py-0.5 text-left font-bold">서명(인)</th>
            <td className="h-[46px] border border-neutral-400 px-1 py-0.5 text-center align-middle">
              {sig?.dataUrl ? (
                <img src={sig.dataUrl} alt="보호자 서명" style={{ height: 38 }} className="mx-auto object-contain" />
              ) : st === '동의 완료' ? (
                <span className="text-[8.5px] text-neutral-600">서명(인)</span>
              ) : (
                <span className="text-[8.5px] text-neutral-400">미서명</span>
              )}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

