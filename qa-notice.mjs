import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE ?? 'http://127.0.0.1:8099/'
const TAG = process.env.TAG ?? 'local'
const OUT = process.env.OUT ?? '/workspace/work/areumdaun-care/screenshots'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const open = async (width, height) => {
  const ctx = await browser.newContext({ viewport: { width, height } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  return page
}
const card = (page) => page.locator('#notice-center')
/** 열린 창이 화면 안에 있는지 */
const dlgBox = (page) =>
  page.evaluate(() => {
    const d = document.querySelector('div.fixed.inset-0')
    if (!d) return null
    const r = d.getBoundingClientRect()
    const i = d.firstElementChild.getBoundingClientRect()
    return {
      overlay: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      dialog: [Math.round(i.x), Math.round(i.y), Math.round(i.width), Math.round(i.height)],
      inView: i.y >= 0 && i.y + Math.min(i.height, 200) <= innerHeight,
      scrollY: window.scrollY,
    }
  })

/* ── 데스크톱 1440 ── */
const d = await open(1440, 950)
const ov = await d.evaluate(() =>
  document.documentElement.scrollWidth > innerWidth + 1 ? `OVERFLOW ${document.documentElement.scrollWidth}/${innerWidth}` : 'ok',
)
console.log('desktop overflow', ov)
await d.screenshot({ path: `${OUT}/notice-${TAG}-01-home-1440.png` })

/* 카드가 화면 아래쪽에 있으니 스크롤한 상태에서 연다 */
await card(d).scrollIntoViewIfNeeded()
await d.waitForTimeout(300)
await d.screenshot({ path: `${OUT}/notice-${TAG}-02-scrolled-1440.png` })
await card(d).screenshot({ path: `${OUT}/notice-${TAG}-03-card.png` })
const rows = card(d).locator('button').filter({ hasText: /\[/ })
console.log('rows', await rows.count())
await rows.first().click()
await d.waitForTimeout(500)
console.log('desktop detail box', JSON.stringify(await dlgBox(d)))
await d.screenshot({ path: `${OUT}/notice-${TAG}-04-detail-1440.png` })

/* ESC 닫기 */
await d.keyboard.press('Escape')
await d.waitForTimeout(400)
console.log('closed by ESC?', (await d.getByText(/발신 운영사 고객지원/).count()) === 0)

/* 전체 목록 */
await card(d).locator('button').filter({ hasText: /^총/ }).first().click()
await d.waitForTimeout(450)
await d.screenshot({ path: `${OUT}/notice-${TAG}-05-list-1440.png` })
await d.locator('div.fixed li button').first().click()
await d.waitForTimeout(450)
await d.screenshot({ path: `${OUT}/notice-${TAG}-06-list-detail.png` })
await d.getByRole('button', { name: /^목록으로$/ }).click()
await d.waitForTimeout(350)
console.log('back to list?', (await d.getByText(/서비스 공지·고시·점검 안내 · 최근/).count()) > 0)
await d.keyboard.press('Escape')
await d.waitForTimeout(300)

/* 상세 → 평가 준비 이동 */
await rows.first().click()
await d.waitForTimeout(400)
await d.getByRole('button', { name: /10-11 평가 준비로 이동/ }).click()
await d.waitForTimeout(1200)
console.log('jump heading:', (await d.locator('h1').first().textContent())?.trim())

/* ── 모바일 390: 하단까지 스크롤 후 열고, 뒤로가기로 닫기 ── */
const m = await open(390, 844)
const mo = await m.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`)
console.log('mobile overflow', mo)
await card(m).scrollIntoViewIfNeeded()
await m.waitForTimeout(300)
console.log('mobile scrollY', await m.evaluate(() => window.scrollY))
await m.screenshot({ path: `${OUT}/notice-${TAG}-07-mobile-home.png` })
await card(m).locator('button').filter({ hasText: /\[/ }).first().click()
await m.waitForTimeout(600)
console.log('mobile detail box', JSON.stringify(await dlgBox(m)))
await m.screenshot({ path: `${OUT}/notice-${TAG}-08-mobile-detail.png` })
const before = (await m.getByText(/발신 운영사 고객지원/).count()) > 0
await m.goBack()
await m.waitForTimeout(700)
const after = (await m.getByText(/발신 운영사 고객지원/).count()) > 0
console.log('mobile back closes detail?', before, '→', after, '| heading', (await m.locator('h1').first().textContent())?.trim())
await m.screenshot({ path: `${OUT}/notice-${TAG}-09-mobile-after-back.png` })

console.log('errors', errors.length, errors.slice(0, 5))
await browser.close()
