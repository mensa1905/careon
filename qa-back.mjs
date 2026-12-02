import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE || 'http://127.0.0.1:8099/'
const OUT = '/workspace/work/areumdaun-care/screenshots'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.addInitScript(() => localStorage.clear())
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

const state = () => page.evaluate(() => ({
  h1: (document.querySelector('h1')?.textContent || '').trim(),
  modal: !!document.querySelector('.animate-pop'),
  hs: history.state,
  len: history.length,
}))
const log = async (label) => {
  const s = await state()
  console.log(`${label.padEnd(34)} h1="${s.h1}" modal=${s.modal} state=${JSON.stringify(s.hs)}`)
  return s
}
const nav = async (no) => {
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(250)
  await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace('.', '\\.')) }).first().click()
  await page.waitForTimeout(600)
}

const openPreview = async () => {
  await page.locator('button:has-text("표준약관")').first().click()
  await page.waitForTimeout(400)
  const cands = [
    page.locator('button:has-text("A4 미리보기")').first(),
    page.locator('button:has-text("미리보기")').first(),
  ]
  for (const c of cands) {
    if (await c.count() > 0) {
      await c.click()
      await page.waitForTimeout(500)
      return true
    }
  }
  console.log('!! 미리보기 버튼을 찾지 못함')
  return false
}

await log('01 처음(홈)')
await nav('1-1')
await log('02 1-1 진입')
await nav('2-1')
await log('03 2-1 진입')
await nav('1-1')
await log('04 1-1 재진입')
await openPreview()
await log('05 A4 미리보기 열기')
await page.goBack(); await page.waitForTimeout(500)
await log('06 back1 (미리보기 닫힘?)')
await page.goBack(); await page.waitForTimeout(500)
await log('07 back2 (1-1 복귀?)')
await page.goBack(); await page.waitForTimeout(500)
await log('08 back3 (2-1 복귀?)')
await page.goBack(); await page.waitForTimeout(500)
await log('09 back4 (1-1 복귀?)')
await page.goBack(); await page.waitForTimeout(500)
await log('10 back5 (홈 복귀?)')
await page.goForward(); await page.waitForTimeout(500)
await log('11 forward1 (1-1?)')
await page.goForward(); await page.waitForTimeout(500)
await log('12 forward2 (2-1?)')

/* 모달을 화면 버튼으로 직접 닫은 뒤 뒤로가기 */
await nav('1-1')
await openPreview()
await log('13 미리보기 다시 열기')
await page.locator('.animate-pop button:has-text("닫기")').first().click()
await page.waitForTimeout(600)
await log('14 [닫기]로 닫음')
await page.goBack(); await page.waitForTimeout(600)
await log('15 back (죽은 항목 없이 2-1?)')
await page.goBack(); await page.waitForTimeout(600)
await log('16 back (1-1?)')
await page.goBack(); await page.waitForTimeout(600)
await log('17 back (홈?)')
await page.screenshot({ path: `${OUT}/h1-home.png` })

console.log('errors:', errors.length ? errors : 'none')
await browser.close()
