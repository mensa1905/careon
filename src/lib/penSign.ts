/* ────────────────────────────────────────────────────────────
 * [자동 필기체 서명 생성] — 5-6 운영위원 서명 등록의 편의 버튼.
 *
 * 손글씨 펜 폰트(나눔손글씨 펜, OFL)를 처음 누를 때만 내려받아(public/fonts, woff2 576KB)
 * 이름 석 자를 살짝 기울이고·글자마다 높이를 흔들고·밑줄 획을 더해 사인처럼 그린다.
 *  · 저장되는 값은 손으로 그린 서명과 똑같은 PNG(data URL) — 서명 패드와 같은 자리에 들어간다.
 *  · 폰트를 못 받으면(오프라인 등) 브라우저 기본 글꼴로 같은 모양을 그린다.
 * ──────────────────────────────────────────────────────────── */

const FONT_NAME = 'CareOnPen'
let loading: Promise<boolean> | null = null
let ready = false

/** 펜 폰트를 한 번만 내려받는다 — 성공하면 true */
export function loadPenFont(): Promise<boolean> {
  if (ready) return Promise.resolve(true)
  if (loading) return loading
  loading = (async () => {
    try {
      if (typeof document === 'undefined' || !('fonts' in document)) return false
      const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
      const face = new FontFace(FONT_NAME, `url(${base}fonts/nanum-pen.woff2)`)
      await face.load()
      document.fonts.add(face)
      ready = true
      return true
    } catch {
      return false
    }
  })()
  return loading
}

const INK = '#212428'

/**
 * 이름으로 필기체 사인을 그려 PNG(data URL)로 돌려준다.
 *  · pad와 같은 흰 바탕·받침선 위에 그려 손서명과 섞여도 어색하지 않다.
 */
export async function penSignature(name: string, width = 460, height = 190): Promise<string> {
  const ok = await loadPenFont()
  const chars = [...name.trim()].slice(0, 10)
  if (!chars.length) return ''

  const dpr = 2
  const cv = document.createElement('canvas')
  cv.width = width * dpr
  cv.height = height * dpr
  const ctx = cv.getContext('2d')
  if (!ctx) return ''
  ctx.scale(dpr, dpr)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  /* 서명 패드와 같은 옅은 받침선 */
  ctx.strokeStyle = '#e6eaee'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(24, height - 34)
  ctx.lineTo(width - 24, height - 34)
  ctx.stroke()

  const family = ok ? `"${FONT_NAME}", cursive` : 'cursive'
  const size = Math.min(58, Math.max(40, 210 / Math.max(chars.length, 2) + 8))
  ctx.font = `${size}px ${family}`
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = INK
  ctx.lineJoin = 'round'

  /* 글자 폭을 재서 가운데에 놓는다 */
  const widths = chars.map((ch) => ctx.measureText(ch).width * 0.94)
  const total = widths.reduce((a, b) => a + b, 0)
  let x = Math.max(26, (width - total) / 2)
  const baseY = height * 0.6

  chars.forEach((ch, i) => {
    const dy = Math.sin((i + 1) * 1.6) * 2.2
    const rot = Math.sin((i + 2) * 1.15) * 0.05
    ctx.save()
    ctx.translate(x + widths[i] / 2, baseY + dy)
    ctx.rotate(rot)
    ctx.fillText(ch, -widths[i] / 2 / 0.94, 0)
    ctx.restore()
    x += widths[i]
  })

  /* 밑줄 획 — 가운데가 살짝 처지고 끝이 들린다 */
  const uy = baseY + 12
  const x0 = Math.max(18, x - total - 26)
  const x1 = Math.min(width - 16, x + 22)
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x0, uy)
  ctx.bezierCurveTo(x0 + (x1 - x0) * 0.3, uy + 3, x0 + (x1 - x0) * 0.62, uy - 3, x1, uy - 1)
  ctx.stroke()
  /* 마무리 삐침 */
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x1 - 21, uy - 1)
  ctx.bezierCurveTo(x1 - 9, uy - 12, x1 - 2, uy - 21, x1 + 2, uy - 27)
  ctx.stroke()

  return cv.toDataURL('image/png')
}
