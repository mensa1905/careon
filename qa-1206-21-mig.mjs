import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8931/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const ok = (n, c, x = '') => {
  out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(30000)
page.on('pageerror', (e) => console.log('ERR', e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
const f = page.getByLabel('아이디', { exact: true })
await f.waitFor({ state: 'visible' })
await f.fill('staff01')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(2500)
const ack = page.getByRole('button', { name: /^확인$/ })
if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(400) }

/* 옛 저장본(v33) 흉내 — 간호조무사의 2-1 권한이 전부 꺼져 있는 상태 + 김미숙을 간호조무사로 */
await page.evaluate(() => {
  const key = 'areumdaun-care-v33'
  const s = JSON.parse(localStorage.getItem(key))
  s.v = 33
  s.staff.find((x) => x.id === '직3').roles = ['간호조무사']
  s.session = { userId: '직3' }
  s.permMatrix.care['간호조무사'] = { view: false, write: false, editOwn: false, editAny: false, del: false, sign: false }
  localStorage.setItem(key, JSON.stringify(s))
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
if (await page.getByLabel('아이디', { exact: true }).count()) {
  await page.getByLabel('아이디', { exact: true }).fill('staff03')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(2500)
  const a2 = page.getByRole('button', { name: /^확인$/ })
  if (await a2.count()) { await a2.first().click(); await page.waitForTimeout(500) }
}
/* 메뉴에 2-1이 뜨는지(열람 권한) */
const has21 = await page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).count()
if (!has21) {
  const g = page.locator('aside button').filter({ hasText: '요양급여 기록' }).first()
  if (await g.count()) { await g.click(); await page.waitForTimeout(700) }
}
const menuN = await page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).count()
ok('옛 저장본 → 간호조무사 2-1 메뉴 열람 가능(마이그레이션)', menuN > 0)
if (menuN) {
  await page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).first().click()
  await page.waitForTimeout(2200)
  const n = await page.locator('tr[data-writer-row="health"] [data-sign-now]').count()
  ok('옛 저장본 → 간호조무사 건강 영역 [내 서명] 노출', n > 0, `${n}개`)
  const rowTxt = await page.locator('tr[data-writer-row="health"]').innerText()
  ok('건강 영역 라벨이 「간호조무사만 서명」', rowTxt.includes('간호조무사만 서명'), rowTxt.replace(/\s+/g, ' ').slice(0, 60))
}
console.log(out.join('\n'))
await browser.close()
