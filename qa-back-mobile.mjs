import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE || 'http://127.0.0.1:8099/'
const OUT = '/workspace/work/areumdaun-care/screenshots'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 15; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => { if (!/localStorage/.test(e.message)) errors.push('PAGEERROR ' + e.message) })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

const state = () => page.evaluate(() => {
  const drawerWrap = [...document.querySelectorAll('div.fixed.inset-0.z-50')].filter(
    (el) => getComputedStyle(el).display !== 'none',
  )
  return {
    h1: (document.querySelector('h1')?.textContent || '').trim(),
    modal: !!document.querySelector('.animate-pop'),
    drawers: drawerWrap.length,
    drawerText: drawerWrap.map((d) => (d.textContent || '').slice(0, 24)).join(' | '),
  }
})
const log = async (label) => {
  const s = await state()
  console.log(`${label.padEnd(32)} h1="${s.h1}" modal=${s.modal} drawers=${s.drawers}`)
  return s
}

await log('01 처음(홈)')

/* ── 좌측 메뉴 서랍 ── */
await page.getByTitle('메뉴 열기').click()
await page.waitForTimeout(400)
await log('02 메뉴 서랍 열기')
await page.goBack(); await page.waitForTimeout(500)
await log('03 back → 서랍만 닫힘')

/* ── 메뉴 선택으로 이동(죽은 항목 없이) ── */
await page.getByTitle('메뉴 열기').click()
await page.waitForTimeout(400)
await page.locator('div.fixed.inset-0.z-50 input[placeholder*="메뉴 검색"]').fill('1-1')
await page.waitForTimeout(400)
await page.locator('div.fixed.inset-0.z-50 nav button').filter({ hasText: /1-1/ }).first().click()
await page.waitForTimeout(700)
await log('04 서랍에서 1-1 선택')
await page.goBack(); await page.waitForTimeout(600)
await log('05 back → 바로 홈?')

/* ── 우측 수급자 서랍 ── */
await page.getByTitle('수급자 패널').click()
await page.waitForTimeout(400)
await log('06 수급자 서랍 열기')
await page.goBack(); await page.waitForTimeout(500)
await log('07 back → 서랍만 닫힘')

/* ── 메뉴 → 화면 → A4 미리보기 (모바일) ── */
await page.getByTitle('메뉴 열기').click()
await page.waitForTimeout(300)
await page.locator('div.fixed.inset-0.z-50 input[placeholder*="메뉴 검색"]').fill('1-1')
await page.waitForTimeout(400)
await page.locator('div.fixed.inset-0.z-50 nav button').filter({ hasText: /1-1/ }).first().click()
await page.waitForTimeout(600)
await page.locator('button:has-text("표준약관")').first().click()
await page.waitForTimeout(400)
await page.locator('button:has-text("미리보기")').first().click()
await page.waitForTimeout(600)
await log('08 1-1 · 미리보기 열기')
await page.screenshot({ path: `${OUT}/h2-mobile-preview.png` })
await page.goBack(); await page.waitForTimeout(500)
await log('09 back → 미리보기 닫힘')
await page.goBack(); await page.waitForTimeout(600)
await log('10 back → 홈')

console.log('errors:', errors.length ? errors : 'none')
await browser.close()
