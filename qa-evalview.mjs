import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE || 'http://127.0.0.1:8099/'
const P = process.env.PREFIX || ''
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const ok = (cond, msg) => console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`)
const shot = async (name) => { await page.screenshot({ path: `screenshots/evalview/${P}${name}.png`, fullPage: false }); }
const ov = async (label) => {
  const r = await page.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
  ok(r.d <= r.w + 1, `overflow ${label} ${r.d}/${r.w}`)
}
const go = async (no) => {
  const direct = page.getByRole('button', { name: new RegExp('평가 매뉴얼') }).first()
  if (await direct.count()) {
    await direct.click()
    await page.waitForTimeout(800)
    return
  }
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(250)
  await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await page.waitForTimeout(700)
}
const login = async (id) => {
  await page.getByLabel('아이디').fill(id)
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: '로그인', exact: true }).first().click()
  await page.waitForTimeout(900)
}

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)

/* ① 시설장(김병조 staff01) — 3단계 버튼, 9-1 화면 열기 없음, 열람 모드 시작 버튼 숨김 */
await login('staff01')
console.log('login staff01:', await page.locator('header').innerText().then((t) => t.replace(/\s+/g, ' ').slice(0, 80)))
await go('10-11')
await page.waitForTimeout(700)
await shot('01-manual-top-1440')
const body = await page.locator('body').innerText()
ok(!body.includes('9-1 화면 열기') && !body.includes('8-5 화면 열기'), '내부 번호 화면 열기 버튼 없음')
ok(!body.includes('자세히'), '자세히 토글 없음')
ok(body.includes('작성 · 평가 자료 등록'), '3단계 1 작성·평가 자료 등록')
ok(body.includes('자가 점검') && body.includes('미리보기 · 출력'), '3단계 2·3 버튼')
ok(!body.includes('공단 평가자 열람 모드 시작'), '시설장에게는 열람 모드 시작 버튼 없음(대표 전용)')
ok(body.includes('평가 대상 기간'), '평가 대상 기간(3년) 표시')
console.log('period shown:', /2024\.01\.01 ~ 2026\.12\.31/.test(body))

/* 카드 펼치기 → 3단계 모달 */
const firstCard = page.locator('[id^="eval-card-"]').first()
if (!(await firstCard.getByRole('button', { name: /작성 · 평가 자료 등록/ }).count())) {
  await firstCard.getByRole('button').first().click()
  await page.waitForTimeout(400)
}
await firstCard.getByRole('button', { name: /작성 · 평가 자료 등록/ }).first().click()
await page.waitForTimeout(500)
const modal = page.locator('div[role="dialog"], .fixed').first()
const mtext = await page.locator('body').innerText()
ok(mtext.includes('기록 남기기') && mtext.includes('기존 내용 수정') && mtext.includes('파일 · 자료 첨부'), '등록 모달 3탭')
await shot('02-register-modal-1440')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
const closeBtn = page.getByRole('button', { name: '닫기', exact: true }).last()
if (await closeBtn.count()) await closeBtn.click()
await page.waitForTimeout(300)
void modal

/* ② 대표(이상훈 staff02) — 열람 모드 시작 */
await page.locator('header button[aria-label="로그아웃"]').click()
await page.waitForTimeout(800)
await login('staff02')
await go('10-11')
await page.waitForTimeout(700)
const body2 = await page.locator('body').innerText()
ok(body2.includes('공단 평가자 열람 모드 시작'), '대표에게 열람 모드 시작 버튼 보임')
await shot('03-manual-rep-1440')
await page.getByRole('button', { name: /공단 평가자 열람 모드 시작/ }).click()
await page.waitForTimeout(400)
await shot('04-start-modal-1440')
await page.getByRole('button', { name: /열람 모드 시작/ }).last().click()
await page.waitForTimeout(1200)
console.log('after start url:', page.url())
ok(page.url().includes('#eval-view/'), '주소가 #eval-view로 바뀜')
await shot('05-viewer-1440')
const vbody = await page.locator('body').innerText()
ok(vbody.includes('공단 평가자 열람'), '열람 화면 표시')
ok(!vbody.includes('일일 현황'), '좌측 업무 메뉴 없음')
ok((await page.getByRole('button', { name: /수정/ }).count()) === 0, '수정 버튼 없음')
ok(!vbody.includes('자가 점검'), '자가 점검 없음')
ok(!vbody.includes('화면 열기'), '내부 화면 열기 버튼 없음(열람)')
ok(!vbody.includes('미흡'), '미흡 경고 없음')
ok(!vbody.includes('평가 매뉴얼'), '업무 헤더 없음')
await ov('viewer 1440')

/* 지표 클릭 → 미리보기 */
const items = page.locator('aside li button')
console.log('viewer item count:', await items.count())
if (await items.count()) {
  await items.nth(Math.min(3, (await items.count()) - 1)).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: /이 지표 미리보기 · 출력/ }).click()
  await page.waitForTimeout(700)
  const pbody = await page.locator('body').innerText()
  ok(pbody.includes('인쇄 · PDF 저장'), '미리보기·출력 창 열림')
  await shot('06-viewer-preview-1440')
  await page.getByRole('button', { name: '닫기', exact: true }).last().click()
  await page.waitForTimeout(400)
}

/* ③ 로그아웃 상태에서도 유지 — 새로고침 */
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
ok(await page.locator('body').innerText().then((t) => t.includes('공단 평가자 열람')), '새로고침(로그아웃 상태)에도 열람 화면 유지')
await ov('viewer reload 1440')

/* 모바일 390 */
await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(600)
await shot('07-viewer-390')
await ov('viewer 390')

/* ④ 종료 — 대표 비밀번호 */
await page.setViewportSize({ width: 1440, height: 950 })
await page.waitForTimeout(300)
await page.getByRole('button', { name: /열람 모드 종료/ }).click()
await page.waitForTimeout(400)
await shot('08-exit-modal-1440')
await page.getByPlaceholder('비밀번호').fill('0000')
await page.getByRole('button', { name: '종료', exact: true }).click()
await page.waitForTimeout(1200)
const after = await page.locator('body').innerText()
console.log('after exit url:', page.url())
ok(!after.includes('공단 평가자 열람'), '종료 후 열람 화면 닫힘')
ok(after.includes('아이디 로그인'), '로그아웃 상태 → 로그인 화면 복귀')
await shot('09-after-exit-1440')

console.log('CONSOLE ERRORS:', errors.length)
errors.slice(0, 8).forEach((e) => console.log(' -', e))
await browser.close()
