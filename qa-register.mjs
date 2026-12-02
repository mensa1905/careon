import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE || 'http://127.0.0.1:8099/'
const P = process.env.PREFIX || ''
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const ok = (c, m) => console.log(`${c ? 'PASS' : 'FAIL'} ${m}`)
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디').fill('staff01')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: '로그인', exact: true }).first().click()
await page.waitForTimeout(1000)
await page.getByRole('button', { name: /평가 매뉴얼/ }).first().click()
await page.waitForTimeout(900)

/* 카드 2번(사업계획) 열기 */
const card = page.locator('#eval-card-2')
await card.scrollIntoViewIfNeeded()
if (!(await card.getByRole('button', { name: /작성 · 평가 자료 등록/ }).count())) await card.locator('button').first().click()
await page.waitForTimeout(400)
await card.getByRole('button', { name: /작성 · 평가 자료 등록/ }).click()
await page.waitForTimeout(500)

/* ② 기존 내용 수정 */
await page.getByRole('button', { name: /기존 내용 수정/ }).click()
await page.waitForTimeout(400)
const t2 = await page.locator('body').innerText()
ok(t2.includes('수정 저장') || t2.includes('기록이 없습니다') || t2.includes('아직 남긴 기록이 없습니다') || t2.includes('사업계획 기록'), '기존 내용 수정 탭 동작')
await page.screenshot({ path: `screenshots/evalview/${P}16-register-edit-tab.png` })

/* ③ 파일·자료 첨부 */
await page.getByRole('button', { name: /파일 · 자료 첨부/ }).click()
await page.waitForTimeout(400)
await page.getByPlaceholder(/운영규정 개정본/).fill('2026년 사업계획서(확정본).hwp')
await page.getByRole('button', { name: /보관함에 등록/ }).click()
await page.waitForTimeout(700)
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v26')).evalFiles['2'])
ok(!!saved && saved.name.includes('사업계획서'), `보관함 등록 저장: ${JSON.stringify(saved)}`)

/* ① 새 기록 저장 */
await card.getByRole('button', { name: /작성 · 평가 자료 등록/ }).click()
await page.waitForTimeout(500)
const title = page.getByPlaceholder(/2026년 운영규정 개정/)
await title.fill('2026년 사업계획 수립·공람')
await page.locator('textarea').first().fill('연간 사업계획을 수립해 전 직원이 공람했습니다(검증용).')
await page.getByRole('button', { name: /^기록 저장/ }).click()
await page.waitForTimeout(900)
const rec = await page.evaluate(() => (JSON.parse(localStorage.getItem('areumdaun-care-v26')).records['eval-activity'] ?? []).slice(0, 1)[0])
ok(!!rec && String(rec.values.title).includes('사업계획 수립'), `활동 기록 저장: ${rec?.values?.title}`)
const after = await page.locator('body').innerText()
ok(after.includes('1/1건') || after.includes('100%'), '저장 후 지표 판정 유지')
console.log('errors', errors.length)
await browser.close()
