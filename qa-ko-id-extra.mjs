import { open, startServer, login, goStaff } from './qa-ko-id-lib.mjs'

const PORT = 8187
const BASE = `http://127.0.0.1:${PORT}/careon/`
const server = await startServer(PORT)
const { browser, page } = await open(BASE, { viewport: { width: 1300, height: 1000 } })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await login(page, '이상훈', '0000')
await page.waitForTimeout(800)
await goStaff(page)

/* 신규 직원 입사 등록 — 성함을 적으면 아이디가 따라온다 */
await page.getByRole('button', { name: /신규 직원 입사 등록/ }).click()
await page.waitForTimeout(600)
const nameInp = page.getByPlaceholder('예: 김미숙').first()
await nameInp.fill('정옥순')
await page.waitForTimeout(300)
const idVal = await page.getByLabel('신규 직원 아이디').inputValue()
console.log('입사 등록 — 성함 정옥순 → 아이디:', JSON.stringify(idVal))
await page.screenshot({ path: '/workspace/downloads/ko-id-11-신규입사-아이디자동.png' })
await page.getByRole('button', { name: '입사 등록', exact: true }).click()
await page.waitForTimeout(900)
const t = await page.locator('body').innerText()
console.log('입사 등록 결과:', t.includes('입사 등록했습니다') ? 'OK' : 'FAIL')
await page.screenshot({ path: '/workspace/downloads/ko-id-12-신규입사-완료.png' })

/* 5-5 계정 관리(계정 잠금 탭) — 실명 아이디 표시 */
await page.getByRole('button', { name: /계정 잠금/ }).click()
await page.waitForTimeout(900)
const t2 = await page.locator('body').innerText()
console.log('5-5 실명 배지:', t2.includes('실명'))
await page.screenshot({ path: '/workspace/downloads/ko-id-13-55-계정관리-실명아이디.png' })

await browser.close()
server.close()
