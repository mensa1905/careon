/* 2-1·3-1 '하루 기록 찍기' 화면 캡처 — 데스크톱·모바일 (라이브/로컬 공용) */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const tag = LIVE ? 'live' : 'local'
const OUT = '/workspace/work/areumdaun-care/screenshots/stamp'
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', '8137', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8137/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

for (const [vname, viewport] of [['desktop', { width: 1440, height: 1100 }], ['mobile', { width: 390, height: 844 }]]) {
  const mobile = vname === 'mobile'
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(900)
  }
  const goMenu = async (no) => {
    if (mobile) { await page.locator('button[title="메뉴 열기"]').first().click(); await page.waitForTimeout(400) }
    await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
    await page.waitForTimeout(350)
    await page.locator(`nav button[title^="${no} "]:visible`).first().click()
    await page.waitForTimeout(900)
  }
  await goMenu('2-1')
  const strip = page.locator('[role="tablist"][aria-label="날짜 선택"]').first()
  await strip.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/${tag}-${vname}-21-panel.png` })
  /* 식사 종류 줄까지 */
  await page.locator('#stamp-meal').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/${tag}-${vname}-21-meal.png` })
  /* 버튼 한 번에 찍기 */
  const chip = page.getByRole('radiogroup', { name: '식사 종류' }).getByRole('radio').nth(1)
  if (mobile) await chip.tap(); else await chip.click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/${tag}-${vname}-21-stamped.png` })
  const save = page.getByRole('button', { name: /^저장$/ }).first()
  if (await save.count()) { await save.click(); await page.waitForTimeout(600) }
  /* 표에서 칸 → 기록판 이동 */
  const j = page.locator('[data-jump$="|bath"]').nth(2)
  await j.scrollIntoViewIfNeeded()
  const jb = await j.boundingBox()
  if (mobile) await page.touchscreen.tap(jb.x + jb.width / 2, jb.y + jb.height / 2)
  else await page.mouse.click(jb.x + jb.width / 2, jb.y + jb.height / 2)
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${OUT}/${tag}-${vname}-21-jump.png` })

  await goMenu('3-1')
  await page.locator('[role="tablist"][aria-label="날짜 선택"]').first().scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/${tag}-${vname}-31-panel.png` })
  await ctx.close()
}
await browser.close()
if (server) server.kill()
