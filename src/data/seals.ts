import type { SealImage } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 직인·도장 샘플 (가상) — 실명·실제 법인명 없이 시제품 확인용
 *  · 투명 배경 SVG를 dataURL로 만들어 바로 등록해 볼 수 있다.
 * ──────────────────────────────────────────────────────────── */

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

const round = (top: string, center: string, sub: string, color = '#C0392B') =>
  svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
      <circle cx="110" cy="110" r="96" fill="none" stroke="${color}" stroke-width="9"/>
      <circle cx="110" cy="110" r="86" fill="none" stroke="${color}" stroke-width="2.5"/>
      <text x="110" y="76" text-anchor="middle" font-family="'Malgun Gothic',sans-serif" font-size="17.5" font-weight="700" fill="${color}">${top}</text>
      <text x="110" y="128" text-anchor="middle" font-family="'Malgun Gothic',sans-serif" font-size="36" font-weight="800" letter-spacing="3" fill="${color}">${center}</text>
      <text x="110" y="170" text-anchor="middle" font-family="'Malgun Gothic',sans-serif" font-size="21" fill="${color}">${sub}</text>
    </svg>`,
  )

const square = (top: string, center: string, color = '#C0392B') =>
  svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
      <rect x="10" y="10" width="180" height="180" rx="12" fill="none" stroke="${color}" stroke-width="8"/>
      <rect x="22" y="22" width="156" height="156" rx="6" fill="none" stroke="${color}" stroke-width="2"/>
      <text x="100" y="92" text-anchor="middle" font-family="'Malgun Gothic',sans-serif" font-size="26" font-weight="700" fill="${color}">${top}</text>
      <text x="100" y="150" text-anchor="middle" font-family="'Malgun Gothic',sans-serif" font-size="42" font-weight="800" fill="${color}">${center}</text>
    </svg>`,
  )

/* ────────────────────────────────────────────────────────────
 * 도장 만들기 — 글자만 넣으면 인쇄용 직인·도장 SVG를 만들어 준다.
 *  · 스캔한 이미지가 없어도 기관명·직책·이름으로 바로 등록할 수 있다.
 * ──────────────────────────────────────────────────────────── */

export interface SealDesign {
  /** 원형(직인) · 사각(막도장) */
  shape: '원형' | '사각'
  /** 위쪽 글자 — 기관명 */
  top: string
  /** 가운데 큰 글자 — 직인·대표자·시설장 */
  center: string
  /** 아래쪽 글자 — 이름·직책 */
  bottom: string
  /** 인주 색 */
  color: string
}

export const SEAL_COLORS = [
  { value: '#C0392B', label: '인주 빨강' },
  { value: '#1F4E9C', label: '청색' },
  { value: '#222222', label: '흑색' },
]

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 글자 길이에 맞춰 글자 크기를 줄인다 */
const fit = (text: string, base: number, max: number, min: number, per = 22) => {
  const len = Math.max(1, [...text].length)
  return Math.max(min, Math.min(base, Math.round((max / len) * per) || base))
}

export function sealSvg(d: SealDesign): string {
  const color = d.color || '#C0392B'
  const top = esc(d.top.trim())
  const center = esc(d.center.trim())
  const bottom = esc(d.bottom.trim())
  const font = 'font-family="\'Malgun Gothic\',\'Apple SD Gothic Neo\',sans-serif"'

  if (d.shape === '사각') {
    const cSize = fit(center, 46, 120, 18)
    const tSize = fit(top, 20, 150, 9)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
      <rect x="8" y="8" width="204" height="204" rx="10" fill="none" stroke="${color}" stroke-width="8"/>
      <rect x="20" y="20" width="180" height="180" rx="5" fill="none" stroke="${color}" stroke-width="2.5"/>
      ${top ? `<text x="110" y="72" text-anchor="middle" ${font} font-size="${tSize}" font-weight="700" fill="${color}">${top}</text>` : ''}
      ${center ? `<text x="110" y="134" text-anchor="middle" ${font} font-size="${cSize}" font-weight="800" letter-spacing="2" fill="${color}">${center}</text>` : ''}
      ${bottom ? `<text x="110" y="180" text-anchor="middle" ${font} font-size="19" font-weight="600" fill="${color}">${bottom}</text>` : ''}
    </svg>`
  }

  const cSize = fit(center, 40, 112, 16)
  const tSize = fit(top, 19, 150, 8)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
    <circle cx="110" cy="110" r="96" fill="none" stroke="${color}" stroke-width="9"/>
    <circle cx="110" cy="110" r="86" fill="none" stroke="${color}" stroke-width="2.5"/>
    ${top ? `<text x="110" y="74" text-anchor="middle" ${font} font-size="${tSize}" font-weight="700" fill="${color}">${top}</text>` : ''}
    ${center ? `<text x="110" y="132" text-anchor="middle" ${font} font-size="${cSize}" font-weight="800" letter-spacing="3" fill="${color}">${center}</text>` : ''}
    ${bottom ? `<text x="110" y="168" text-anchor="middle" ${font} font-size="16.5" font-weight="600" fill="${color}">${bottom}</text>` : ''}
  </svg>`
}

/** 도장 디자인 → dataURL (등록·인쇄에 그대로 쓴다) */
export function sealDataUrl(d: SealDesign): string {
  return svgUrl(sealSvg(d))
}

/** 직인 종류별 기본 글자 — 9-1 기관정보의 기관명·대표자·시설장을 그대로 쓴다 */
export function defaultDesign(
  kind: 'org' | 'rep' | 'director',
  org: { name: string; ceo: string; director: string },
): SealDesign {
  if (kind === 'rep') return { shape: '사각', top: '대표자', center: '대표', bottom: org.ceo, color: '#C0392B' }
  if (kind === 'director') return { shape: '사각', top: '시설장', center: '시설장', bottom: org.director, color: '#1F4E9C' }
  return { shape: '원형', top: org.name, center: '직인', bottom: org.ceo, color: '#C0392B' }
}

export const SAMPLE_SEALS = {
  org: { dataUrl: round('아름다운요양원', '직인', '대표1'), name: '아름다운요양원 직인', updatedAt: '', source: 'sample' as const },
  rep: { dataUrl: square('대표자', '대표1'), name: '대표자 도장', updatedAt: '', source: 'sample' as const },
  director: { dataUrl: square('시설장', '직2', '#1F4E9C'), name: '시설장 도장', updatedAt: '', source: 'sample' as const },
}

export function sampleSeal(kind: 'org' | 'rep' | 'director'): SealImage {
  return { ...SAMPLE_SEALS[kind], updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ') }
}

/** 업로드한 이미지를 인쇄용으로 줄여 dataURL로 만든다(긴 변 320px, 투명 유지) */
export function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'))
    reader.onload = () => {
      const src = String(reader.result)
      if (file.type === 'image/svg+xml') return resolve(src)
      const img = new Image()
      img.onerror = () => reject(new Error('이미지 형식을 확인해 주세요.'))
      img.onload = () => {
        const scale = Math.min(1, 320 / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve(src)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/png'))
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}
