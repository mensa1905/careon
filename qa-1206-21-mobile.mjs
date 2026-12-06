import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8931/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const errors = []
const ok = (n, c, x = '') => {
  out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const page = await ctx.newPage()
page.setDefaultTimeout(25000)
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(2200)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(400) }
}
const opener = page.locator('header button[title*="메뉴"]').first()
if (await opener.count()) { await opener.click(); await page.waitForTimeout(900) }
const grp = page.locator('aside').last().locator('button').filter({ hasText: '요양급여 기록' }).first()
if (await grp.count()) { await grp.click(); await page.waitForTimeout(700) }
await page.locator('aside').last().locator('button').filter({ hasText: '요양급여제공 기록' }).first().click()
await page.waitForTimeout(2200)

/* 가로 넘침(문서 전체) */
const over = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
ok('모바일 390px: 문서 가로 넘침 없음', over.sw <= over.cw + 2, JSON.stringify(over))

const rows = await page.$$eval('table.care-matrix tbody tr', (trs) =>
  trs.map((tr) => ({ writer: tr.getAttribute('data-writer-row'), label: (tr.querySelector('.c-svc')?.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30), days: tr.querySelectorAll('td.c-day').length })),
)
const wr = rows.filter((r) => r.writer)
ok('모바일: 작성자 줄 4개', wr.length === 4, wr.map((r) => r.writer).join(','))
ok('모바일: 각 작성자 줄 요일 7칸', wr.every((r) => r.days === 7), JSON.stringify(wr.map((r) => r.days)))

await page.screenshot({ path: '/workspace/downloads/careon-2-1-mobile.png' })
const hRow = page.locator('tr[data-writer-row="health"]')
await hRow.scrollIntoViewIfNeeded()
await page.waitForTimeout(600)
await page.screenshot({ path: '/workspace/downloads/careon-2-1-mobile-health.png' })
ok('모바일 오류 없음', errors.length === 0, errors.join(' | '))
console.log(out.join('\n'))
await browser.close()
