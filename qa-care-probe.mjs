/* 조회 모드(disabled fieldset)에서 칸을 눌렀을 때 어떤 이벤트가 올라오는지 확인 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE ?? 'https://mensa1905.github.io/areumdaun-care/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(900)
await page.locator('button[title="메뉴 열기"]').first().click()
await page.waitForTimeout(400)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
await page.waitForTimeout(300)
await page.locator('nav button[title^="2-1 "]:visible').first().click()
await page.waitForTimeout(900)

await page.evaluate(() => {
  window.__ev = []
  ;['pointerdown', 'mousedown', 'click', 'touchstart'].forEach((t) =>
    document.addEventListener(t, (e) => window.__ev.push(t + ':' + (e.target?.className || e.target?.tagName || '?').toString().slice(0, 40)), true),
  )
})
const cell = page.locator('button.mcell').first()
const box = await cell.boundingBox()
console.log('cell disabled?', await cell.isDisabled(), 'box', box)
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
await page.waitForTimeout(300)
console.log('events after click on cell:', JSON.stringify(await page.evaluate(() => window.__ev)))

/* 표의 빈 영역(테두리/패딩)을 눌렀을 때 */
await page.evaluate(() => { window.__ev = [] })
const td = page.locator('td.c-day').first()
const tbox = await td.boundingBox()
await page.mouse.click(tbox.x + 2, tbox.y + 2)
await page.waitForTimeout(300)
console.log('events after click on td edge:', JSON.stringify(await page.evaluate(() => window.__ev)))

/* 툴바 문구·버튼 위치 */
const toolbar = await page.evaluate(() => {
  const el = [...document.querySelectorAll('span')].find((s) => /조회 중입니다/.test(s.textContent ?? ''))
  const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '수정')
  const r = btn?.getBoundingClientRect()
  return { msg: el?.textContent?.trim(), btn: r ? `${Math.round(r.top)}/${innerHeight}` : 'none' }
})
console.log('toolbar', JSON.stringify(toolbar))
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/care-click/probe-mobile-view.png' })
await browser.close()
