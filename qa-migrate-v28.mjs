import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:5199/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디').fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: '로그인', exact: true }).first().click()
await page.waitForTimeout(1500)

const before = await page.evaluate(() => {
  const raw = localStorage.getItem('areumdaun-care-v28')
  const s = JSON.parse(raw)
  // v27 상태 흉내 — 욕창 기록은 이번 주만, 게시판/호전현황 샘플은 걷어냄
  const week = Object.keys(s.nurseWeek).filter((k) => true).sort()
  const latest = week.filter((k) => k.startsWith('어1|')).pop()
  Object.keys(s.nurseWeek).forEach((k) => { if (k !== latest) delete s.nurseWeek[k] })
  s.records['m-10-4'] = (s.records['m-10-4'] ?? []).filter((r) => r.id === 'n1')
  delete s.records['m-1-11']
  s.v = 27
  localStorage.setItem('areumdaun-care-v27', JSON.stringify(s))
  localStorage.removeItem('areumdaun-care-v28')
  return { nurseWeek: Object.keys(s.nurseWeek).length, board: s.records['m-10-4'].length, m111: 0 }
})
console.log('v27 mock', before)

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
const after = await page.evaluate(() => {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith('areumdaun-care-v'))
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v28') || 'null')
  return {
    keys,
    v: s?.v,
    nurseWeek: Object.keys(s?.nurseWeek ?? {}).length,
    board: (s?.records?.['m-10-4'] ?? []).length,
    m111: (s?.records?.['m-1-11'] ?? []).length,
    m111rId: (s?.records?.['m-1-11'] ?? []).slice(0, 3).map((r) => `${r.id}:${r.rid}`),
  }
})
console.log('after', JSON.stringify(after))
const ok = after.v === 28 && after.nurseWeek >= 60 && after.board >= 10 && after.m111 >= 7
console.log(ok ? 'PASS v27→v28 이전' : 'FAIL v27→v28 이전')
console.log('pageerrors', errors)
await browser.close()
process.exit(ok ? 0 : 1)
