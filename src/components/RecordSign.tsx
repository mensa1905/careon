import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { access, rolesTextOf } from '../lib/permissions'
import { SignModal, deviceSummary, signDocLink } from './Signature'
import { cn } from '../lib/cn'
import { Badge, Btn, Icon } from './ui'
import type { AppState, DocSign } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 기록 안의 서명 칸 — 결재란(DocApproval)과 별개로, 날짜·주 단위 기록마다
 * 담당자가 실제로 서명한다.
 *   ① 5-1에 내 서명이 등록돼 있으면 서명란을 누르는 한 번으로 바로 날인
 *   ② 없으면 휴대폰 서명 패드(PC는 QR·링크 안내)
 *   ③ 서명 일시·서명자·직책·기기·문서 요약은 docSigns에 남아 10-12에 함께 보인다
 *   ④ multiple — 한 기록을 둘·셋이 함께 제공했을 때처럼 같은 서명란에
 *      1명 이상(2인·3인…)이 차례로 서명한다. 첫 서명은 기존 키 그대로,
 *      덧붙인 서명은 `…|staff#2`, `#3` 키로 남아 10-12에 모두 보인다.
 *  · 저장 키: `${docKey}|${scope}|staff` (+ 공동 서명 `#2` …)
 * ──────────────────────────────────────────────────────────── */

export const recordSignBase = (docKey: string, scope: string, cell: 'staff' | 'head' = 'staff') => `${docKey}|${scope}|${cell}`

const seqOf = (key: string) => {
  const m = /#(\d+)$/.exec(key)
  return m ? Number(m[1]) : 1
}

/** 한 기록 서명란의 모든 서명 — 첫 서명(기존 키·예전 저장본) + 덧붙인 공동 서명 */
export function recordSigners(state: AppState, docKey: string, scope: string, cell: 'staff' | 'head' = 'staff'): DocSign[] {
  const base = recordSignBase(docKey, scope, cell)
  const out: DocSign[] = []
  const first = state.docSigns?.[base]
  if (first) out.push(first)
  else if (cell === 'staff') {
    /* 예전 저장본 — 칸 구분 없이 직원별로 남긴 서명을 첫 서명으로 읽는다 */
    const legacy = Object.values(state.docSigns ?? {}).find(
      (s) => s.docKey === docKey && s.scope === scope && (!s.cell || s.cell === 'staff') && !s.key.includes('#') && !s.key.endsWith('|head'),
    )
    if (legacy) out.push(legacy)
  }
  Object.values(state.docSigns ?? {})
    .filter((s) => s.key.startsWith(`${base}#`))
    .sort((a, b) => seqOf(a.key) - seqOf(b.key))
    .forEach((s) => out.push(s))
  return out
}

/** 인쇄 서식용 — 서명된 제공자들의 서명을 나란히(좁으면 줄바꿈) 찍는다 */
export function SignerMarks({
  signers,
  height = 16,
  showName = true,
  className,
}: {
  signers: DocSign[]
  height?: number
  showName?: boolean
  className?: string
}) {
  if (!signers.length) return <span className="text-[6.5px] text-neutral-400">서명</span>
  return (
    <span className={cn('inline-flex flex-wrap items-center justify-center gap-x-[3px] gap-y-[1px] align-middle', className)}>
      {signers.map((s) => (
        <span key={s.key} className="inline-flex flex-col items-center leading-none">
          <img src={s.dataUrl} alt={`${s.name} 서명`} style={{ height }} className="w-auto max-w-[64px] object-contain" />
          {showName ? (
            <span className="text-[5.5px] leading-tight text-neutral-600">
              {s.name}
              {signers.length > 1 ? ` ${seqOf(s.key)}` : ''}
            </span>
          ) : null}
        </span>
      ))}
    </span>
  )
}

export function RecordSign({
  screen,
  docKey,
  docNo,
  docTitle,
  scope,
  snapshot,
  compact = false,
  micro = false,
  className,
  multiple = false,
  label,
  onSigned,
}: {
  /** 권한 판단에 쓰는 화면 키 (예: care, nurse) */
  screen: string
  docKey: string
  docNo: string
  docTitle: string
  /** 기록 하나의 범위 — 예: `어1|2026-12-02` */
  scope: string
  /** 서명 시점 문서 요약 */
  snapshot?: string
  /** 표 안에 들어가는 작은 크기 */
  compact?: boolean
  /** 좁은 표 칸용 — 서명 이미지만 작게, 추가는 [＋] 동그라미 */
  micro?: boolean
  className?: string
  /** 한 기록에 여러 제공자가 함께 서명한다 */
  multiple?: boolean
  /** 빈 칸 버튼 글자(기본 '서명하기') */
  label?: string
  /** 서명이 저장된 뒤 — 3-2처럼 그날 제공자 칸을 함께 채울 때 */
  onSigned?: (sign: DocSign, all: DocSign[]) => void
}) {
  const { state, update, setFlash } = useStore()
  const me = state.staff.find((s) => s.id === state.session?.userId)
  const base = recordSignBase(docKey, scope)
  const signers = recordSigners(state, docKey, scope)
  const mine = me ? state.signatures?.[`staff:${me.id}`] : undefined
  const ac = access(state, screen)
  const [open, setOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const canSign = ac.canSign && !!me
  const signedByMe = !!me && signers.some((s) => s.staffId === me.id)
  const nextIdx = signers.reduce((n, s) => Math.max(n, seqOf(s.key)), 0) + 1
  const keyFor = () => (multiple && signers.length > 0 ? `${base}#${nextIdx}` : base)

  const put = (
    p: { staffId: string; name: string; role: string; phone: string; dataUrl: string; signedAt: string; device: string; source: 'registered' | 'touch'; addedBy?: string },
  ) => {
    const key = keyFor()
    const seq = seqOf(key)
    const sign: DocSign = {
      key,
      docKey,
      docNo,
      docTitle,
      scope,
      cell: 'staff',
      staffId: p.staffId,
      name: p.name,
      role: p.role,
      phone: p.phone,
      dataUrl: p.dataUrl,
      signedAt: p.signedAt,
      device: p.device,
      source: p.source,
      snapshot,
      seq,
      addedBy: p.addedBy,
    }
    update((d) => {
      d.docSigns[key] = sign
    })
    onSigned?.(sign, [...signers.filter((s) => s.key !== key), sign])
    return sign
  }

  const stamp = () => {
    if (!me || !mine?.dataUrl) return
    put({
      staffId: me.id,
      name: me.name,
      role: rolesTextOf(me),
      phone: me.phone ?? '',
      dataUrl: mine.dataUrl,
      signedAt: new Date().toISOString(),
      device: `등록 서명 자동 날인 · ${deviceSummary()}`,
      source: 'registered',
    })
    setFlash(`${docNo} ${docTitle} — ${me.name} 님의 등록 서명을 바로 날인했습니다.`)
  }

  /** 다른 제공자의 5-1 등록 서명을 이 기록에 날인한다(공동 제공) */
  const stampOther = (id: string) => {
    const who = state.staff.find((s) => s.id === id)
    const sg = state.signatures?.[`staff:${id}`]
    if (!who || !sg?.dataUrl) return
    put({
      staffId: who.id,
      name: who.name,
      role: rolesTextOf(who),
      phone: who.phone ?? '',
      dataUrl: sg.dataUrl,
      signedAt: new Date().toISOString(),
      device: `등록 서명 자동 날인 · ${deviceSummary()}`,
      source: 'registered',
      addedBy: me?.name,
    })
    setAddOpen(false)
    setFlash(`${docNo} ${docTitle} — ${who.name} 님의 등록 서명을 함께 날인했습니다. (${me?.name ?? ''} 님이 대신 눌렀습니다)`)
  }

  const start = () => {
    if (!canSign) {
      setFlash('이 화면의 서명 권한이 없습니다. 5-4 권한 설정에서 대표가 조정합니다.')
      return
    }
    if (mine?.dataUrl) {
      stamp()
      return
    }
    setOpen(true)
  }

  const complete = (dataUrl: string, meta: { signedAt: string; device: string }) => {
    const first = !mine && !!me
    put({
      staffId: me?.id ?? '',
      name: me?.name ?? '',
      role: rolesTextOf(me),
      phone: me?.phone ?? '',
      dataUrl,
      signedAt: meta.signedAt,
      device: meta.device,
      source: 'touch',
    })
    if (first && me) {
      update((d) => {
        d.signatures[`staff:${me.id}`] = {
          key: `staff:${me.id}`,
          kind: 'staff',
          signerId: me.id,
          signerName: me.name,
          dataUrl,
          signedAt: meta.signedAt,
          device: meta.device,
        }
        const it = d.staff.find((x) => x.id === me.id)
        if (it) it.signDone = true
      })
    }
    setOpen(false)
    setFlash(
      `${docNo} ${docTitle} — ${me?.name ?? ''} 님의 서명을 기입했습니다. (${first ? '최초 서명 등록 · ' : ''}${meta.device})`,
    )
  }

  const remove = (s: DocSign) => {
    if (!confirm(`${s.name} 님의 서명을 이 기록에서 지울까요? (10-12 서명 증빙에서도 함께 지워집니다)`)) return
    update((d) => {
      delete d.docSigns[s.key]
    })
    setFlash(`${docNo} ${docTitle} — ${s.name} 님의 서명을 지웠습니다.`)
  }

  const others = state.staff.filter(
    (s) => !s.locked && s.id !== me?.id && !!state.signatures?.[`staff:${s.id}`]?.dataUrl && !signers.some((x) => x.staffId === s.id),
  )
  const padBtn = compact ? 'text-[8.5px]' : 'text-[10px]'

  return (
    <>
      <div
        data-rec-sign={base}
        data-signers={signers.length}
        className={cn('flex flex-wrap items-center justify-center gap-x-1.5 gap-y-[2px]', className)}
      >
        {signers.map((s) => (
          <span key={s.key} className="group inline-flex flex-col items-center leading-none">
            <img
              src={s.dataUrl}
              alt={`${s.name} 서명`}
              title={`${s.name} ${s.role} · ${s.signedAt.slice(0, 16).replace('T', ' ')} · ${s.addedBy ? `${s.addedBy} 님이 대신 날인` : s.device}`}
              className={cn('w-auto object-contain', micro ? 'h-[19px] max-w-[62px]' : compact ? 'h-[22px] max-w-[84px]' : 'h-[30px] max-w-[108px]')}
            />
            {micro ? null : (
              <span className="num mt-[1px] text-[8px] leading-none text-ink-500">
                {s.name} {s.signedAt.slice(5, 10).replace('-', '.')}
                {s.addedBy ? '*' : ''}
              </span>
            )}
            {canSign ? (
              <span
                role="button"
                tabIndex={0}
                onClick={() => remove(s)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') remove(s)
                }}
                aria-label={`${s.name} 서명 지우기`}
                title="이 서명 지우기"
                className="mt-[1px] hidden cursor-pointer text-[8px] leading-none text-ink-400 underline decoration-dotted hover:text-danger-600 group-hover:block"
              >
                지우기
              </span>
            ) : null}
          </span>
        ))}

        {signers.length ? (
          canSign ? (
            multiple ? (
              <span
                role="button"
                tabIndex={0}
                onClick={() => setAddOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setAddOpen(true)
                }}
                data-add-sign
                title="이 기록을 함께 제공한 직원을 더 서명합니다(2인·3인 공동 제공)"
                className={cn(
                  'cursor-pointer rounded-[5px] border border-dashed border-brand-400/70 bg-white text-center font-bold leading-none text-brand-700 transition hover:bg-brand-50',
                  micro ? 'grid h-[17px] w-[17px] place-items-center text-[11px]' : cn('px-1.5 py-[3px]', padBtn),
                )}
              >
                {micro ? '+' : '+ 서명 추가'}
              </span>
            ) : (
              <span
                role="button"
                tabIndex={0}
                onClick={() => setOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setOpen(true)
                }}
                className="cursor-pointer text-[8px] font-semibold leading-none text-ink-400 underline decoration-dotted hover:text-brand-700"
                title="이 서명 칸을 다시 씁니다"
              >
                다시 쓰기
              </span>
            )
          ) : null
        ) : canSign ? (
          <span
            role="button"
            tabIndex={0}
            data-sign-now
            onClick={start}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') start()
            }}
            title={mine?.dataUrl ? `${me?.name ?? ''} 님의 등록 서명으로 바로 날인합니다` : '처음 한 번은 본인 휴대폰에서 서명을 등록합니다'}
            className={cn(
              'cursor-pointer rounded-[5px] border border-brand-400/70 bg-white text-center font-bold leading-none text-brand-700 shadow-[0_1px_0_rgba(3,199,90,0.15)] transition hover:bg-brand-50',
              micro ? 'px-1.5 py-[3px] text-[8.5px]' : compact ? 'px-2 py-[5px] text-[10px]' : 'px-2.5 py-[7px] text-[11px]',
            )}
          >
            {label ?? '서명하기'}
          </span>
        ) : (
          <span className="text-[9px] text-ink-300">서명 전</span>
        )}
      </div>

      {/* 공동 제공자 서명 — 5-1에 등록된 다른 직원의 서명을 함께 날인하거나, 내 휴대폰으로 서명
          (표 안·조회 모드에서도 바로 열리도록 히스토리를 쓰지 않는 자체 창으로 띄운다) */}
      {addOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-ink-900/35 p-4 backdrop-blur-[2px] sm:p-8"
              onClick={() => setAddOpen(false)}
            >
              <div
                className="my-auto w-full max-w-md rounded-2xl bg-white shadow-lift"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4">
                  <div>
                    <h3 className="text-[16px] font-bold text-ink-900">{docNo} {docTitle} — 제공자 서명 추가</h3>
                    <p className="mt-0.5 text-[12.5px] text-ink-500">
                      이 기록을 둘·셋이 함께 제공했다면 제공자마다 서명을 남깁니다. 서명란에는 모두 함께 찍힙니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    aria-label="닫기"
                    className="rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-50 hover:text-ink-700"
                  >
                    <Icon.close />
                  </button>
                </div>
                <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
        <div className="space-y-2">
          {!signedByMe ? (
            <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-2.5">
              <div className="flex items-center gap-1.5">
                <Badge tone="brand">나</Badge>
                <b className="text-[12px] text-ink-800">{me?.name ?? ''}</b>
                <span className="text-[10.5px] text-ink-400">{rolesTextOf(me)}</span>
              </div>
              {mine?.dataUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    stamp()
                    setAddOpen(false)
                  }}
                  className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-brand-400 bg-white px-2 py-1.5 text-[11.5px] font-bold text-brand-700 hover:bg-brand-50"
                >
                  <Icon.pen className="h-3.5 w-3.5" /> 내 등록 서명으로 서명
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAddOpen(false)
                    setOpen(true)
                  }}
                  className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-brand-400 bg-white px-2 py-1.5 text-[11.5px] font-bold text-brand-700 hover:bg-brand-50"
                >
                  <Icon.pen className="h-3.5 w-3.5" /> 내 휴대폰으로 서명
                </button>
              )}
            </div>
          ) : null}

          <div className="text-[11px] font-bold text-ink-500">함께 제공한 직원의 등록 서명</div>
          {others.length ? (
            <div className="grid gap-1.5">
              {others.map((s) => {
                const sg = state.signatures[`staff:${s.id}`]!
                return (
                  <button
                    key={s.id}
                    type="button"
                    data-add-staff={s.id}
                    onClick={() => stampOther(s.id)}
                    className="flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-2.5 py-2 text-left transition hover:border-brand-300 hover:bg-brand-50/50"
                  >
                    <img src={sg.dataUrl} alt={`${s.name} 서명`} className="h-7 w-auto max-w-[76px] object-contain" />
                    <span className="min-w-0 flex-1">
                      <b className="block text-[12px] text-ink-800">{s.name}</b>
                      <span className="block text-[10px] text-ink-400">{rolesTextOf(s)}</span>
                    </span>
                    <span className="rounded-md bg-brand-50 px-1.5 py-[2px] text-[10px] font-bold text-brand-700">날인</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="rounded-lg bg-ink-50 px-2.5 py-2 text-[11px] leading-relaxed text-ink-500">
              함께 제공한 직원이 아직 5-1에 서명을 등록하지 않았습니다. 그 직원 휴대폰에서 10-12 [직원 서명]에 한 번 등록하면 여기서 바로 날인할 수 있습니다.
            </div>
          )}
          <p className="rounded-lg bg-ink-50 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-ink-400">
            다른 직원의 서명은 그 사람이 등록해 둔 서명을 그대로 날인하며, 누가 대신 눌렀는지(내 이름)가 증빙에 함께 남습니다.
          </p>
        </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 bg-ink-50/60 px-5 py-3">
                  <Btn onClick={() => setAddOpen(false)}>닫기</Btn>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      <SignModal
        open={open}
        onClose={() => setOpen(false)}
        title={`${docNo} ${docTitle} — 담당자 서명`}
        sub={`${me?.name ?? ''} ${rolesTextOf(me)} · ${snapshot ?? scope}`}
        link={signDocLink(screen, docKey, `staff/${scope}`)}
        signerName={me?.name ?? ''}
        signerRole={rolesTextOf(me)}
        onComplete={complete}
      />
    </>
  )
}
