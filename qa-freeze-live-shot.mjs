import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/careon/'
const DL = '/workspace/downloads'
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
async function open(vp, m) {
  const ctx = await br.newContext({ viewport: vp, locale: 'ko-KR', isMobile: m, hasTouch: m, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); p.setDefaultTimeout(25000)
  await p.goto(BASE, { waitUntil: 'networkidle' })
  const login = p.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01'); await p.getByLabel('비밀번호').fill('0000')
    await p.getByRole('button', { name: /^로그인$/ }).first().click(); await p.waitForTimeout(1800)
    const ack = p.getByRole('button', { name: /^확인$/ }); if (await ack.count()) { await ack.first().click(); await p.waitForTimeout(400) }
  }
  return { p, ctx }
}
async function goMenu(p, no) {
  const opener = p.locator('header button[title*="메뉴"]').first()
  if (await opener.isVisible().catch(() => false)) { await opener.click(); await p.waitForTimeout(500) }
  const s = p.locator('aside:visible input[placeholder*="메뉴 검색"]').first()
  await s.fill(no); await p.waitForTimeout(450)
  const b = p.locator(`aside:visible nav button[title^="${no} "]`).first()
  await b.scrollIntoViewIfNeeded(); await b.click(); await p.waitForTimeout(1600)
}
async function pin(p) {
  for (let y = 0; y < 12000; y += 70) {
    await p.evaluate((v) => { document.querySelector('main').scrollTop = v }, y); await p.waitForTimeout(55)
    if (await p.evaluate(() => !!document.querySelector('main .freeze-tbl[data-pinned="1"]'))) return
  }
}
/* 가로 모드 메뉴 — 3번 대분류 펼친 상태 */
{
  const { p, ctx } = await open({ width: 844, height: 390 }, true)
  await p.locator('header button[title*="메뉴"]').first().click(); await p.waitForTimeout(600)
  await p.locator('aside:visible nav > div > button').filter({ hasText: '간호급여 기록' }).first().click()
  await p.waitForTimeout(800)
  await p.screenshot({ path: `${DL}/careon-mobile-landscape-menu.png` })
  await ctx.close()
}
/* 세로 — 2-1 날짜·요일 줄 고정 */
{
  const { p, ctx } = await open({ width: 390, height: 844 }, true)
  await goMenu(p, '2-1'); await pin(p)
  await p.evaluate(() => { const el = document.querySelector('main .freeze-tbl[data-pinned="1"]'); if (el) el.scrollTop = 700 })
  await p.waitForTimeout(450)
  await p.screenshot({ path: `${DL}/careon-sticky-date-header.png` })
  await ctx.close()
}
/* 데스크톱 — 2-1 */
{
  const { p, ctx } = await open({ width: 1280, height: 800 }, false)
  await goMenu(p, '2-1'); await pin(p)
  await p.evaluate(() => { const el = document.querySelector('main .freeze-tbl[data-pinned="1"]'); if (el) el.scrollTop = 900 })
  await p.waitForTimeout(450)
  await p.screenshot({ path: `${DL}/careon-sticky-date-header-desktop.png` })
  await ctx.close()
}
await br.close()
console.log('live shots done')
