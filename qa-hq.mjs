import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const server = spawn('python3', ['-m', 'http.server', '8145', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const b = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const OUT = '/workspace/work/areumdaun-care/screenshots/hq'
const marks = []
const fails = []
const ok = (n, c, x = '') => {
  marks.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  if (!c) fails.push(n)
}
const BASE = 'http://127.0.0.1:8145/'

async function loginFacility(p) {
  await p.getByLabel('아이디', { exact: true }).fill('staff02')
  await p.getByLabel('비밀번호').fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).first().click()
  await p.waitForTimeout(800)
}
async function loginHq(p) {
  await p.locator('button[title*="본사"]').first().click()
  await p.waitForTimeout(300)
  await p.locator('input[placeholder="hq_admin"]').fill('hq_admin')
  await p.locator('input[type="password"]').last().fill('0000')
  await p.getByRole('button', { name: /^본사 로그인$/ }).click()
  await p.waitForTimeout(700)
}

/* ── 데스크톱 전체 흐름 ── */
{
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await p.goto(BASE, { waitUntil: 'networkidle' })
  await p.waitForTimeout(500)
  await loginFacility(p)
  await loginHq(p)
  ok('본사 로그인 → 대시보드', (await p.getByRole('heading', { name: '본사 대시보드' }).count()) > 0)
  const doc = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
  ok('대시보드 가로넘침', doc.w <= doc.c + 2, `${doc.w}/${doc.c}`)
  await p.screenshot({ path: `${OUT}/hq-dash-1440.png` })

  await p.getByRole('button', { name: /회원사 관리/ }).first().click()
  await p.waitForTimeout(500)
  ok('회원사 6곳', (await p.locator('table.grid-table tbody tr').count()) === 6, String(await p.locator('table.grid-table tbody tr').count()))
  ok('제1호 회원사 #0001', (await p.locator('text=#0001').count()) > 0 && (await p.locator('text=제1호').count()) > 0)
  ok('제1호가 맨 위', (await p.locator('table.grid-table tbody tr').first().innerText()).includes('아름다운요양원'))
  ok('기관 유형 6종 필터', (await p.getByRole('button', { name: /주야간보호/ }).count()) > 0 && (await p.getByRole('button', { name: /방문간호/ }).count()) > 0)
  await p.screenshot({ path: `${OUT}/hq-members-1440.png` })

  /* 승인 */
  const hangang = p.locator('tr', { hasText: '한강실버홈' }).first()
  if (await hangang.count()) {
    await hangang.getByRole('button', { name: /^승인$/ }).click()
    await p.waitForTimeout(500)
    ok('가입 승인 토스트', (await p.locator('text=가입을 승인했습니다').count()) > 0)
  }

  /* 원격 지원 — 아름다운요양원 */
  const primary = p.locator('tr', { hasText: '아름다운요양원' }).first()
  await primary.getByRole('button', { name: /원격 지원/ }).click()
  await p.waitForTimeout(900)
  ok('원격 지원 띠', (await p.locator('text=원격 지원 중').count()) > 0)
  ok('본사 운영자 표시', (await p.locator('text=본사 운영자 · 원격 지원').count()) > 0)
  await p.screenshot({ path: `${OUT}/remote-banner-1440.png` })

  /* 원격 중 수정 — 7-1 청구 발행 */
  await p.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('7-1')
  await p.waitForTimeout(250)
  await p.locator('nav:visible button').filter({ hasText: '7-1' }).first().click()
  await p.waitForTimeout(500)
  await p.getByRole('button', { name: /이달 청구 일괄 발행/ }).first().click()
  await p.waitForTimeout(700)
  ok('원격 중 저장', (await p.locator('text=청구서를 발행했습니다').count()) > 0)
  await p.getByRole('button', { name: '본사 어드민으로 복귀' }).click()
  await p.waitForTimeout(700)
  ok('본사 복귀', (await p.getByRole('heading', { name: '본사 대시보드' }).count()) > 0)

  /* 감사로그 */
  await p.getByRole('button', { name: /원격 지원 감사로그/ }).first().click()
  await p.waitForTimeout(500)
  ok('감사로그 접속 기록', (await p.locator('text=원격 접속').count()) > 0)
  ok('감사로그 수정 기록', (await p.locator('text=원격 수정').count()) > 0)
  ok('감사로그 종료 기록', (await p.locator('text=원격 종료').count()) > 0)
  await p.screenshot({ path: `${OUT}/audit-1440.png` })

  /* 공통 배포 */
  await p.getByRole('button', { name: /공통 배포/ }).first().click()
  await p.waitForTimeout(400)
  await p.getByRole('button', { name: /새 배포 작성/ }).click()
  await p.waitForTimeout(400)
  const m = p.locator('div.fixed.inset-0.z-50').last()
  const title = 'QA 12월 공통 공지 — 배포 확인'
  await m.locator('input').nth(1).fill(title)
  await m.locator('textarea').first().fill('본사에서 보내는 12월 공통 안내입니다. 회원사 첫 화면 알림센터에 바로 표시됩니다.')
  await p.getByRole('button', { name: /저장 후 배포/ }).click()
  await p.waitForTimeout(800)
  ok('배포 완료', (await p.locator('text=알림센터에 배포했습니다').count()) > 0)
  await p.screenshot({ path: `${OUT}/releases-1440.png` })

  /* 문의 답변 */
  await p.getByRole('button', { name: /문의 · CS/ }).first().click()
  await p.waitForTimeout(400)
  await p.locator('text=2-1 식사 도움 기록이 저장되지 않습니다').first().click()
  await p.waitForTimeout(400)
  const tm = p.locator('div.fixed.inset-0.z-50').last()
  await tm.locator('textarea').last().fill('확인했습니다. 원격 지원으로 함께 보겠습니다.')
  await p.getByRole('button', { name: /답변 등록/ }).click()
  await p.waitForTimeout(700)
  ok('문의 답변 등록', (await p.locator('text=답변을 등록했습니다').count()) > 0)
  await p.screenshot({ path: `${OUT}/tickets-1440.png` })
  await p.keyboard.press('Escape')
  await p.waitForTimeout(400)

  /* 본사 로그아웃 → 요양원 알림센터에 배포 반영 */
  await p.getByRole('button', { name: /^로그아웃$/ }).first().click()
  await p.waitForTimeout(900)
  ok('본사 로그아웃 → 요양원', (await p.locator('text=일일 현황').count()) > 0)
  await p.locator('button[title*="첫 화면"]').first().click().catch(async () => {
    await p.getByRole('button', { name: /홈 일일 현황/ }).first().click()
  })
  await p.waitForTimeout(700)
  ok('배포 공지가 알림센터에', (await p.locator(`text=${title}`).count()) > 0)
  await p.screenshot({ path: `${OUT}/member-notice-1440.png` })

  ok('데스크톱 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
  await p.close()
}

/* ── 모바일 ── */
{
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await p.goto(BASE, { waitUntil: 'networkidle' })
  await p.waitForTimeout(500)
  await loginFacility(p)
  await loginHq(p)
  ok('모바일 본사 대시보드', (await p.getByRole('heading', { name: '본사 대시보드' }).count()) > 0)
  let doc = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
  ok('모바일 대시보드 넘침', doc.w <= doc.c + 2, `${doc.w}/${doc.c}`)
  await p.screenshot({ path: `${OUT}/hq-dash-390.png` })

  await p.locator('header button[title="본사 메뉴"]').click()
  await p.waitForTimeout(300)
  await p.locator('div.fixed.inset-0.z-50').getByRole('button', { name: /회원사 관리/ }).first().click()
  await p.waitForTimeout(600)
  doc = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
  ok('모바일 회원사 넘침', doc.w <= doc.c + 2, `${doc.w}/${doc.c}`)
  ok('모바일 회원사 카드', (await p.locator('text=한결재가센터').count()) > 0)
  await p.screenshot({ path: `${OUT}/hq-members-390.png` })
  ok('모바일 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
  await p.close()
}

/* ── 홈페이지 가입 신청 → 본사 승인 대기 ── */
{
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } })
  await p.goto(`${BASE}#apply`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(500)
  await p.locator('input').nth(0).fill('QA새요양원')
  await p.locator('input').nth(1).fill('홍길동')
  await p.locator('input').nth(2).fill('김담당')
  await p.locator('input').nth(3).fill('010-0000-9999')
  await p.getByRole('button', { name: /주야간보호/ }).click()
  await p.getByRole('button', { name: /방문요양/ }).click()
  await p.locator('input[type="checkbox"]').check()
  await p.getByRole('button', { name: /^가입 신청$/ }).click()
  await p.waitForTimeout(700)
  ok('가입 신청 접수', (await p.locator('text=가입 신청을 접수했습니다').count()) > 0)
  await p.screenshot({ path: `${OUT}/apply-1280.png` })
  await p.close()
}

await b.close()
server.kill()
console.log(marks.join('\n'))
console.log(fails.length ? `\nFAILED: ${fails.join(', ')}` : '\nALL PASS')
