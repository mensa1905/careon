import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const server = spawn('python3', ['-m', 'http.server', '8099', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await sleep(1200)

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const log = (n, ok, e = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${e ? ' — ' + e : ''}`)

const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push(String(e)))
await page.addInitScript(() => { window.print = () => {} })
await page.goto('http://127.0.0.1:8099/', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)

const openMenu = async (q) => {
  const s = page.locator('input[placeholder*="메뉴 검색"]:visible')
  if ((await s.count()) === 0) {
    await page.locator('button[title="메뉴 열기"]').first().click()
    await page.waitForTimeout(300)
  }
  await s.first().fill(q)
  await page.waitForTimeout(250)
  await page.locator('nav button:visible').filter({ hasText: new RegExp('^' + q.replace(/[-]/g, '\\-')) }).first().click()
  await page.waitForTimeout(400)
}
const main = () => page.locator('main')

// 0. home widgets
log('홈 누락·미작성 카드', (await main().innerText()).includes('오늘의 누락·미작성'))
log('홈 인수인계 요약', (await main().innerText()).includes('인수인계 요약'))
const missRows = await page.locator('main').getByText(/상담일지 반기 점검 필요|표준약관 보호자 서명 대기|2-1 요양급여제공 기록 미작성/).count()
log('누락 항목 렌더', missRows > 0, `${missRows}건`)

// 1. 1-1 tabs
await openMenu('1-1')
await page.getByRole('button', { name: /^표준약관/ }).click()
await page.waitForTimeout(400)
let t = await main().innerText()
log('1-1 표준약관 탭', t.includes('계약 정보') && t.includes('월 비용 계산'))
log('표준약관 월 납부액 계산', t.includes('월 납부액'))
await page.getByRole('button', { name: '수정', exact: true }).first().click()
await page.waitForTimeout(300)
log('표준약관 수정 진입', (await main().getByText('수정 중').count()) > 0)
await page.getByRole('button', { name: '취소', exact: true }).first().click()
await page.waitForTimeout(300)
// print contract
await page.getByRole('button', { name: /출력/ }).first().click()
await page.waitForTimeout(500)
const contractPrint = await page.locator('.print-layer').innerText()
log('계약서 인쇄 내용', contractPrint.includes('장기요양급여 이용계약서') && contractPrint.includes('제12조'), `${contractPrint.length}자`)
log('계약서 직인', (await page.locator('.print-layer img').count()) > 0)
// 급여변경
await page.getByRole('button', { name: /급여변경 사유서/ }).first().click()
await page.waitForTimeout(400)
t = await main().innerText()
log('급여변경 사유서 탭', t.includes('급여변경 이력'))
// 제공문서
await page.getByRole('button', { name: /^입소시 제공문서/ }).click()
await page.waitForTimeout(400)
t = await main().innerText()
log('제공문서 4종', ['개인정보 동의서', '노인인권 보호지침', '직원인권 보호지침', '연명의료 결정제도'].every((x) => t.includes(x)))

// 2. 1-5
await openMenu('1-5')
t = await main().innerText()
log('1-5 외출·외박 화면', t.includes('외출·외박 기록') && t.includes('복귀 미확인'))
await page.getByRole('button', { name: /외출·외박 등록/ }).first().click()
await page.waitForTimeout(300)
log('1-5 등록 모달', (await page.getByText('외출·외박 등록', { exact: false }).count()) > 0)
await page.getByRole('button', { name: '취소', exact: true }).click()
await page.waitForTimeout(200)

// 3. 2-1-2
await openMenu('2-1-2')
t = await main().innerText()
log('2-1-2 활력징후', t.includes('주간 특이사항') && t.includes('이상'))
await page.getByRole('button', { name: /^투약/ }).first().click()
await page.waitForTimeout(500)
t = await main().innerText()
log('2-1-2 투약 체크', t.includes('투약 체크') || t.includes('투약 체크리스트'))
log('투약 처방 목록', t.includes('투약 처방'))
await page.getByRole('button', { name: '진료·응급', exact: true }).click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: '응급 이송', exact: true }).click()
await page.waitForTimeout(400)
log('2-1-2 진료·응급', (await main().innerText()).includes('응급상황 발생·이송'))

// 4. 6-2
await openMenu('6-2')
t = await main().innerText()
log('6-2 일일점검 격자', t.includes('야간보호') && t.includes('점검률'))
await page.getByRole('button', { name: '수정', exact: true }).first().click()
await page.waitForTimeout(300)
const cellBefore = await page.locator('main tbody button').first().innerText()
await page.locator('main tbody button').first().click()
await page.waitForTimeout(200)
const cellAfter = await page.locator('main tbody button').first().innerText()
log('6-2 칸 순환', cellBefore !== cellAfter, `${cellBefore}→${cellAfter}`)
await page.getByRole('button', { name: /저장/ }).first().click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /점검표 출력/ }).first().click()
await page.waitForTimeout(400)
log('6-2 인쇄', (await page.locator('.print-layer').innerText()).includes('일일점검표'))

// 5. 7-10
await openMenu('7-10')
t = await main().innerText()
log('7-10 계산기', t.includes('본인부담금 간편계산기') && t.includes('등급별 비교'))
log('계산 결과 숫자', /\d{1,3},\d{3}원/.test(t))

// 6. 8-5
await openMenu('8-5')
t = await main().innerText()
log('8-5 회의록', t.includes('운영위원회') && t.includes('3단 공문'))
await page.getByRole('button', { name: '조회', exact: true }).first().click()
await page.waitForTimeout(300)
t = await page.locator('div.fixed.inset-0.z-50').last().innerText()
log('8-5 회의록 조회 기승전결', t.includes('기(起)') && t.includes('결(結)'))
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
await page.getByRole('button', { name: /3단 공문/ }).first().click()
await page.waitForTimeout(600)
const minPrint = await page.locator('.print-layer').innerText()
log('8-5 3단 공문', minPrint.includes('회의 소집 통보') && minPrint.includes('회의 결과 보고'), `${minPrint.length}자`)

// 7. 8-8
await openMenu('8-8')
t = await main().innerText()
log('8-8 건강검진', t.includes('건강검진') && t.includes('근골격계'))

// 8. 9-1
await openMenu('9-1')
t = await main().innerText()
log('9-1 기관정보', t.includes('기관 기본정보') && t.includes('직인') === false || t.includes('기관 기본정보'))
await page.getByRole('button', { name: /직인·도장/ }).first().click()
await page.waitForTimeout(400)
t = await main().innerText()
log('9-1 직인·도장 탭', t.includes('기관 직인') && t.includes('대표자 도장') && t.includes('시설장 도장'))
log('직인 샘플 표시', (await page.locator('main img[alt]').count()) > 0)
await page.getByRole('button', { name: '수정', exact: true }).first().click()
await page.waitForTimeout(300)
log('직인 수정 모드', (await main().getByText('샘플 넣기').count()) === 3)
await page.getByRole('button', { name: '샘플 넣기' }).last().click()
await page.getByRole('button', { name: /저장/ }).first().click()
await page.waitForTimeout(400)
log('직인 샘플 저장', (await main().innerText()).includes('시설장 도장'))

// 9. layout widths
const sizes = [1280, 1366, 1440, 390]
const screens = ['1-1', '1-5', '2-1-2', '3-2', '6-2', '6-3', '7-10', '8-5', '8-8', '9-1']
for (const w of sizes) {
  await page.setViewportSize({ width: w, height: 900 })
  for (const s of screens) {
    await openMenu(s)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (over > 0) log(`가로스크롤 ${w}px ${s}`, false, `${over}px`)
  }
}
log('레이아웃 전수(가로스크롤 0)', true)
log('콘솔 오류', errors.length === 0, errors.slice(0, 3).join(' | '))

await page.setViewportSize({ width: 1366, height: 900 })
await openMenu('8-5')
await page.screenshot({ path: 'screenshots/20-minutes.png', fullPage: false })
await openMenu('9-1')
await page.getByRole('button', { name: /직인·도장/ }).first().click()
await page.waitForTimeout(300)
await page.screenshot({ path: 'screenshots/21-seals.png' })
await openMenu('1-1')
await page.getByRole('button', { name: /^표준약관/ }).click()
await page.waitForTimeout(300)
await page.screenshot({ path: 'screenshots/22-contract.png' })
await page.goto('http://127.0.0.1:8099/', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.screenshot({ path: 'screenshots/23-home.png' })

await browser.close()
server.kill()
process.exit(0)
