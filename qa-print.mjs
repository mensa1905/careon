/* 인쇄 서식 확인 — 4-1 공단 서식, 11-1 급여대장, 11-6 명세서, 1-7 확인 대장 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const server = spawn('python3', ['-m', 'http.server', '8136', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const BASE = 'http://127.0.0.1:8136/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
const idInput = page.getByLabel('아이디', { exact: true })
await idInput.fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1100)

async function open(label) {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(label)
  await page.waitForTimeout(320)
  await page.locator('nav:visible button').filter({ hasText: label }).first().click()
  await page.waitForTimeout(700)
}

const shots = [
  ['4-1', /공단 서식 출력/, /물리\(작업\)치료 급여제공 기록지/, /실시/],
  ['11-1', /급여대장 출력/, /급여대장/, /실지급액/],
  ['11-6', /명세서 출력/, /급여명세서/, /실지급액/],
]
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

for (const [label, btn, t1, t2] of shots) {
  await open(label)
  const b = page.getByRole('button', { name: btn }).first()
  if (!(await b.count())) {
    ok(`${label} 인쇄 버튼`, false)
    continue
  }
  await b.click()
  await page.waitForTimeout(900)
  const txt = await page.evaluate(() => document.querySelector('.print-layer')?.innerText.replace(/\s+/g, ' ') ?? '')
  ok(`${label} 인쇄 서식`, t1.test(txt) && t2.test(txt), `${txt.slice(0, 70)} … len=${txt.length}`)
  await page.emulateMedia({ media: 'print' })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/pay/print-${label}.png`, fullPage: true })
  await page.emulateMedia({ media: 'screen' })
}

/* 1-7 둘째 탭 인쇄 */
await open('1-7')
const tab = page.getByRole('button', { name: /입소 전 건강검진/ }).first()
if (await tab.count()) {
  await tab.click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: /확인 대장 출력/ }).first().click()
  await page.waitForTimeout(900)
  const txt = await page.evaluate(() => document.querySelector('.print-layer')?.innerText.replace(/\s+/g, ' ') ?? '')
  ok('1-7 확인 대장 인쇄', /인권보호지침/.test(txt) && /결핵검진/.test(txt), txt.slice(0, 70))
  await page.emulateMedia({ media: 'print' })
  await page.waitForTimeout(300)
  await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/pay/print-1-7-preadm.png', fullPage: true })
  await page.emulateMedia({ media: 'screen' })
} else ok('1-7 둘째 탭', false)

ok('콘솔 오류', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n${pass} pass · ${fail} fail`)
await browser.close()
server.kill()
process.exit(fail ? 1 : 0)
