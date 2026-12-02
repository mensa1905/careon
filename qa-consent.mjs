import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const server = spawn('python3', ['-m', 'http.server', '8146', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const b = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
const marks = []
const ok = (n, c, x = '') => marks.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
const BASE = 'http://127.0.0.1:8146/'

const openMenu = async (label) => {
  await p.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(label)
  await p.waitForTimeout(250)
  await p.locator('nav:visible button[title^="0 "]').first().click()
  await p.waitForTimeout(600)
}
const loginHq = async () => {
  await p.locator('button[title*="본사"]').first().click()
  await p.waitForTimeout(300)
  await p.locator('input[placeholder="hq_admin"]').fill('hq_admin')
  await p.locator('input[type="password"]').last().fill('0000')
  await p.getByRole('button', { name: /^본사 로그인$/ }).click()
  await p.waitForTimeout(700)
}

await p.goto(BASE, { waitUntil: 'networkidle' })
await p.waitForTimeout(500)
await p.getByLabel('아이디', { exact: true }).fill('staff02')
await p.getByLabel('비밀번호').fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).first().click()
await p.waitForTimeout(800)

/* 1) 회원사 쪽에서 원격 동의를 '요청 시만'으로 */
await openMenu('대표님 어드민')
await p.getByRole('button', { name: /본사 지원 · 문의/ }).first().click()
await p.waitForTimeout(500)
ok('회원사 지원 탭', (await p.locator('text=본사 원격 지원 허용').count()) > 0)
await p.getByRole('radio', { name: /^요청 시만$/ }).click()
await p.waitForTimeout(500)
ok('동의 요청 시만 저장', (await p.locator('text=요청할 때만 원격 지원을 허용').count()) > 0)
await p.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/hq/member-support-1440.png' })

/* 2) 본사에서 원격 요청 */
await loginHq()
await p.getByRole('button', { name: /회원사 관리/ }).first().click()
await p.waitForTimeout(400)
const primary = p.locator('tr', { hasText: '아름다운요양원' }).first()
await primary.getByRole('button', { name: /원격 지원/ }).click()
await p.waitForTimeout(400)
ok('원격 요청 창', (await p.locator('text=요청 시 허용').count()) > 0)
await p.locator('textarea').last().fill('QA 원격 확인 — 저장 오류를 재현합니다.')
await p.getByRole('button', { name: /요청 보내기/ }).click()
await p.waitForTimeout(600)
ok('원격 요청 전송', (await p.locator('text=원격 지원을 요청했습니다').count()) > 0)

/* 3) 본사 로그아웃 → 회원사에서 승인 */
await p.getByRole('button', { name: /^로그아웃$/ }).first().click()
await p.waitForTimeout(800)
await p.getByRole('button', { name: /본사 지원 · 문의/ }).first().click().catch(async () => {
  await openMenu('대표님 어드민')
  await p.getByRole('button', { name: /본사 지원 · 문의/ }).first().click()
})
await p.waitForTimeout(500)
const card = p.locator('div', { hasText: 'QA 원격 확인' }).last()
ok('회원사 요청 카드', (await p.locator('text=QA 원격 확인').count()) > 0)
await card.getByRole('button', { name: /^허용$/ }).click()
await p.waitForTimeout(500)
ok('회원사 승인', (await p.locator('text=원격 지원을 승인했습니다').count()) > 0)

/* 4) 본사 다시 접속 → 바로 원격 연결 */
await loginHq()
await p.getByRole('button', { name: /회원사 관리/ }).first().click()
await p.waitForTimeout(400)
await p.locator('tr', { hasText: '아름다운요양원' }).first().getByRole('button', { name: /원격 지원/ }).click()
await p.waitForTimeout(900)
ok('승인 후 바로 원격 접속', (await p.locator('text=원격 지원 중').count()) > 0)
await p.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/hq/remote-approved-1440.png' })

ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
await b.close()
server.kill()
console.log(marks.join('\n'))
