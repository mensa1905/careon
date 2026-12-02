import { cn } from '../lib/cn'

/**
 * 케어온(CareOn) 브랜드 마크
 *
 * · 위가 열린 고리 = 'C'are(돌봄의 고리) — 끊기지 않고 이어지는 돌봄
 * · 고리 위로 꽂힌 세로 바 = 'On'(전원 스위치) — 서비스가 켜져 있는 상태
 * 두 요소를 한 획 체계로 합쳐 16px 파비콘에서도 뭉개지지 않게 만들었다.
 * 색은 쓰는 자리의 글자색(currentColor)을 따라간다.
 */
export function CareOnMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn('block h-4 w-4', className)}>
      <path
        d="M10.44 7.6A10.5 10.5 0 1 0 21.56 7.6"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path d="M16 2.9v9.1" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  )
}

/**
 * 그린 그라데이션 타일 위의 마크 — 헤더·로그인 대문·본사 어드민에서 공통으로 쓴다.
 * size는 타일 한 변(px). 마크는 타일의 56%로 자동 축소된다(32→18, 44→24, 36→20).
 */
export function CareOnTile({
  size = 32,
  className,
  title,
}: {
  size?: number
  className?: string
  title?: string
}) {
  return (
    <span
      className={cn('careon-tile shrink-0', className)}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.31) }}
      title={title}
    >
      <CareOnMark />
    </span>
  )
}
