import { useState } from 'react'
import { useStore } from '../lib/store'
import { access, rolesTextOf } from '../lib/permissions'
import { SignModal, deviceSummary, signDocLink } from './Signature'
import { cn } from '../lib/cn'

/* ────────────────────────────────────────────────────────────
 * 기록 안의 서명 칸 — 결재란(DocApproval)과 별개로, 날짜·주 단위 기록마다
 * 담당자가 실제로 서명한다.
 *   ① 8-1에 내 서명이 등록돼 있으면 [서명하기] 한 번으로 바로 날인
 *   ② 없으면 휴대폰 서명 패드(PC는 QR·링크 안내)
 *   ③ 서명 일시·서명자·직책·기기·문서 요약은 docSigns에 남아 10-12에 함께 보인다
 *  · 저장 키: `${docKey}|${scope}|staff`
 * ──────────────────────────────────────────────────────────── */
export function RecordSign({
  screen,
  docKey,
  docNo,
  docTitle,
  scope,
  snapshot,
  compact = false,
  className,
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
  className?: string
}) {
  const { state, update, setFlash } = useStore()
  const me = state.staff.find((s) => s.id === state.session?.userId)
  const key = `${docKey}|${scope}|staff`
  const sign = state.docSigns?.[key]
  const mine = me ? state.signatures?.[`staff:${me.id}`] : undefined
  const ac = access(state, screen)
  const [open, setOpen] = useState(false)
  const canSign = ac.canSign && !!me

  const write = (dataUrl: string, signedAt: string, device: string, source: 'registered' | 'touch') => {
    if (!me) return
    update((d) => {
      d.docSigns[key] = {
        key,
        docKey,
        docNo,
        docTitle,
        scope,
        cell: 'staff',
        staffId: me.id,
        name: me.name,
        role: rolesTextOf(me),
        phone: me.phone ?? '',
        dataUrl,
        signedAt,
        device,
        source,
        snapshot,
      }
    })
  }

  const stamp = () => {
    if (!me || !mine?.dataUrl) return
    const at = new Date().toISOString()
    write(mine.dataUrl, at, `등록 서명 자동 날인 · ${deviceSummary()}`, 'registered')
    setFlash(`${docNo} ${docTitle} — ${me.name} 님의 등록 서명을 바로 날인했습니다.`)
  }

  const start = () => {
    if (!canSign) {
      setFlash('이 화면의 서명 권한이 없습니다. 8-11 권한 설정에서 대표가 조정합니다.')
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
    write(dataUrl, meta.signedAt, meta.device, 'touch')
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

  return (
    <>
      {sign ? (
        <div className={cn('flex flex-col items-center', className)}>
          <img
            src={sign.dataUrl}
            alt="서명"
            className={cn('w-auto object-contain', compact ? 'h-[24px] max-w-[86px]' : 'h-[34px] max-w-[110px]')}
          />
          <span className="num mt-0.5 text-[9px] leading-none text-ink-500">
            {sign.name} {sign.signedAt.slice(5, 10).replace('-', '.')}
          </span>
          {canSign ? (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="mt-[1px] text-[8px] font-semibold leading-none text-ink-400 underline decoration-dotted hover:text-brand-700"
              title="이 서명 칸을 다시 씁니다"
            >
              다시 쓰기
            </button>
          ) : null}
        </div>
      ) : canSign ? (
        <button
          type="button"
          onClick={start}
          title={mine?.dataUrl ? `${me?.name ?? ''} 님의 등록 서명으로 바로 날인합니다` : '처음 한 번은 본인 휴대폰에서 서명을 등록합니다'}
          className={cn(
            'rounded-[5px] border border-brand-400/70 bg-white font-bold leading-none text-brand-700 shadow-[0_1px_0_rgba(3,199,90,0.15)] transition hover:bg-brand-50',
            compact ? 'px-2 py-[5px] text-[10px]' : 'px-2.5 py-[7px] text-[11px]',
          )}
        >
          서명하기
        </button>
      ) : (
        <span className="text-[9px] text-ink-300">서명 전</span>
      )}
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
