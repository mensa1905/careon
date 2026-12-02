import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE ?? 'http://127.0.0.1:8099/'
const TAG = process.env.TAG ?? 'f'
const STAMP = process.env.STAMP ?? 'a'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const open = async (width, height) => {
  const ctx = await browser.newContext({ viewport: { width, height } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  return page
}
const go = async (page, label) => {
  const s = page.getByPlaceholder(/메뉴 검색/)
  await s.fill(label)
  await page.waitForTimeout(340)
  const btns = page.locator('nav button')
  const t = await btns.allInnerTexts()
  const i = t.findIndex((x) => x.replace(/\s+/g, ' ').includes(label))
  if (i < 0) throw new Error('not found ' + label)
  await btns.nth(i).click()
  await page.waitForTimeout(700)
}
const shot = async (page, name) => {
  await page.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/final-${TAG}-${STAMP}-${name}.png` })
}
const targets = ['전체 기초평가 현황', '가정통신문', '수급자 연간 현황', '상담일지', '시설운영일지', '수급자 정보관리', '요양급여제공 기록']

const d = await open(1440, 950)
for (const t of targets) {
  await go(d, t)
  const ov = await d.evaluate(() => (document.documentElement.scrollWidth > innerWidth + 1 ? 'PAGE-OVERFLOW' : 'ok'))
  console.log('desktop', t, ov)
  await shot(d, t.replace(/\s+/g, '_'))
}

for (const t of ['전체 기초평가 현황', '가정통신문', '수급자 연간 현황']) {
  const m = await open(390, 844)
  await m.getByRole('button', { name: /메뉴 열기/ }).click()
  await m.waitForTimeout(350)
  const s = m.getByPlaceholder(/메뉴 검색/).last()
  await s.fill(t)
  await m.waitForTimeout(400)
  const btns = m.locator('nav button')
  const texts = await btns.allInnerTexts()
  const i = texts.findIndex((x) => x.replace(/\s+/g, ' ').includes(t))
  await btns.nth(i).click()
  await m.waitForTimeout(800)
  const ov = await m.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`)
  console.log('mobile', t, ov)
  await shot(m, 'm-' + t.replace(/\s+/g, '_'))
}
console.log('errors', errors.length, errors.slice(0, 4))
await browser.close()
