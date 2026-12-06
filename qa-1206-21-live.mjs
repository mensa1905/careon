import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'https://mensa1905.github.io/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const errors = []
const ok = (n, c, x = '') => {
  out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(30000)
page.on('pageerror', (e) => errors.push(e.message))

async function login(id) {
  const f = page.getByLabel('아이디', { exact: true })
  await f.waitFor({ state: 'visible' })
  await f.fill(id)
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(2500)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(500) }
  await page.waitForTimeout(900)
}
async function goto21() {
  const target = page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).first()
  if (!(await target.count())) {
    const group = page.locator('aside button').filter({ hasText: '요양급여 기록' }).first()
    if (await group.count()) { await group.click(); await page.waitForTimeout(700) }
  }
  await page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).first().click()
  await page.waitForTimeout(2200)
}

await page.goto(BASE, { waitUntil: 'networkidle' })
const asset = await page.evaluate(() => [...document.querySelectorAll('script')].map((s) => s.src).join(','))
ok('라이브 번들 = 방금 빌드(index-BiS84Zjk.js)', asset.includes('index-BiS84Zjk.js'), asset.split('/').pop())
await login('staff01')
await goto21()
const rows = await page.$$eval('table.care-matrix tbody tr', (trs) =>
  trs.map((tr, i) => ({
    i,
    writer: tr.getAttribute('data-writer-row'),
    label: (tr.querySelector('.c-svc')?.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40),
    days: tr.querySelectorAll('td.c-day').length,
  })),
)
const wr = rows.filter((r) => r.writer)
ok('라이브: 작성자 성명 줄 4개(영역 순서대로)', wr.map((r) => r.writer).join(',') === 'body,cog,health,func', wr.map((r) => r.writer).join(','))
const want = { body: '신체활동 지원 특이사항', cog: '인지관리 및 의사소통 특이사항', health: '건강 및 간호관리 특이사항', func: '기능회복훈련 특이사항' }
ok('라이브: 각 작성자 줄 바로 위가 그 영역 특이사항', wr.every((w) => (rows[w.i - 1]?.label ?? '').startsWith(want[w.writer])))
const io = rows.findIndex((r) => r.label.includes('외출시간') || r.label.includes('입·퇴소'))
ok('라이브: 입·퇴소 줄이 맨 끝', io > wr[3].i, `io=${io}`)
const hb = await page.locator('tr[data-writer-row="health"]').innerText()
ok('라이브: 건강 영역 「간호조무사」 표시', hb.includes('간호조무사'), hb.replace(/\s+/g, ' ').slice(0, 60))

/* 요양보호사 */
await page.getByRole('button', { name: '로그아웃' }).first().click()
await page.waitForTimeout(1600)
await login('staff03')
await goto21()
ok('라이브: 요양보호사 — 건강 영역 [내 서명] 없음', (await page.locator('tr[data-writer-row="health"] [data-sign-now]').count()) === 0)
const ht = await page.locator('tr[data-writer-row="health"]').innerText()
ok('라이브: 요양보호사 — 「간호조무사 서명」 라벨', ht.includes('간호조무사 서명'), ht.replace(/\s+/g, ' ').slice(0, 90))
ok('라이브: 요양보호사 — 다른 영역 [내 서명] 그대로', (await page.locator('tr[data-writer-row="body"] [data-sign-now]').count()) > 0)
await page.locator('tr[data-writer-row="health"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(600)
await page.screenshot({ path: '/workspace/downloads/careon-2-1-live-poa.png' })

/* 간호조무사 권한 자동 부여(마이그레이션) 확인 — 권한표 값만 읽는다 */
const perm = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v33'))
  return { v: s.v, care: s.permMatrix.care['간호조무사'] }
})
ok('라이브 저장본: v34 마이그레이션 + 간호조무사 2-1 열람·서명', perm.v === 34 && perm.care.view === true && perm.care.sign === true, JSON.stringify(perm))

await browser.close()
ok('라이브 페이지 오류 없음', errors.length === 0, errors.join(' | '))
console.log('\n===== LIVE SUMMARY =====')
console.log(out.join('\n'))
