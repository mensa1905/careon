/* v21 저장본 → v22 마이그레이션 확인 (기존 입력 보존 + 급여·입소검진 자리 생성) */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const server = spawn('python3', ['-m', 'http.server', '8139', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const b = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
await p.goto('http://127.0.0.1:8139/', { waitUntil: 'networkidle' })
await p.waitForTimeout(700)
await p.getByLabel('아이디', { exact: true }).fill('staff02')
await p.getByLabel('비밀번호').fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).first().click()
await p.waitForTimeout(1000)

const res = await p.evaluate(() => {
  const raw = localStorage.getItem('areumdaun-care-v22')
  if (!raw) return { error: 'no v22' }
  const s = JSON.parse(raw)
  const before = { staff: s.staff.length, attendance: Object.keys(s.attendance ?? {}).length, residents: s.residents.length, care: Object.keys(s.care ?? {}).length }
  delete s.payroll
  delete s.preadm
  s.v = 21
  localStorage.setItem('areumdaun-care-v21', JSON.stringify(s))
  localStorage.removeItem('areumdaun-care-v22')
  return { before }
})
console.log('before', JSON.stringify(res))
await p.reload({ waitUntil: 'networkidle' })
await p.waitForTimeout(1000)
const after = await p.evaluate(() => {
  const raw = localStorage.getItem('areumdaun-care-v22')
  if (!raw) return { error: 'no v22 after' }
  const s = JSON.parse(raw)
  return {
    v: s.v,
    staff: s.staff.length,
    attendance: Object.keys(s.attendance ?? {}).length,
    residents: s.residents.length,
    care: Object.keys(s.care ?? {}).length,
    contracts: Object.keys(s.payroll?.contracts ?? {}).length,
    preadm: Object.keys(s.preadm ?? {}).length,
    legacyStill: !!localStorage.getItem('areumdaun-care-v21'),
    screen: document.querySelector('main h1')?.innerText,
  }
})
console.log('after', JSON.stringify(after))
console.log(
  after.v === 22 && after.staff === 7 && after.contracts === 7 && after.preadm === 9 && after.attendance > 0 && after.care > 0
    ? 'PASS 마이그레이션'
    : 'FAIL 마이그레이션',
)
await p.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('11-1')
await p.waitForTimeout(300)
await p.locator('nav:visible button').filter({ hasText: '11-1' }).first().click()
await p.waitForTimeout(700)
const h1 = await p.locator('main h1').first().innerText()
const txt = await p.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '')
console.log(h1, /지급 총액/.test(txt) && /김병조/.test(txt) ? 'PASS 11-1 after migrate' : 'FAIL 11-1 after migrate')
await b.close()
server.kill()
