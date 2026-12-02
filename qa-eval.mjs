import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8099/'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1680, height: 1050 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text())
})
const log = (n, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${extra ? ' — ' + extra : ''}`)

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)

/* 헤더 진입 버튼 */
const entry = page.getByRole('button', { name: /평가 준비/ }).first()
log('상단 우측 평가 준비 버튼', await entry.isVisible())
const entryText = await entry.innerText()
await entry.click()
await page.waitForTimeout(500)
log('평가 준비 진입', (await page.locator('h1').first().innerText()) === '평가 준비', entryText.replace(/\n/g, ' '))

/* 칩 */
const chipShort = page.getByRole('button', { name: /부족 \d+ · 주의 \d+/ })
const chipField = page.getByRole('button', { name: /현장 확인 \d+/ })
const chipAll = page.getByRole('button', { name: /전체 40/ })
log('필터 칩 3종', (await chipShort.count()) === 1 && (await chipField.count()) === 1 && (await chipAll.count()) === 1,
  `${(await chipShort.first().innerText()).replace(/\n/g, ' ')} / ${(await chipField.first().innerText()).replace(/\n/g, ' ')}`)

const rowCount = async () => page.locator('table').first().locator('tbody tr').count()
const shortRows = await rowCount()

/* 첫 행 상세 */
await page.locator('table').first().locator('tbody tr').first().click()
await page.waitForTimeout(300)
log('행 클릭 상세 펼침', (await page.getByText('평가자가 확인하는 것').count()) > 0)
await page.screenshot({ path: '/workspace/work/areumdaun-care/shots/eval-01-detail.png' })

/* 전체 40 */
await chipAll.click()
await page.waitForTimeout(400)
const allRows = await rowCount()
log('전체 40지표 표시', allRows === 40, `부족필터 ${shortRows}행 → 전체 ${allRows}행`)
await page.screenshot({ path: '/workspace/work/areumdaun-care/shots/eval-02-all.png' })

/* 현장 확인 */
await chipField.click()
await page.waitForTimeout(300)
const fieldRows = await rowCount()
log('현장 확인 지표', fieldRows >= 5, `${fieldRows}행`)
log('현장 확인 점검 카드', (await page.getByText('현장 확인 지표 점검').count()) > 0)

/* 자가 점검 저장 */
await page.getByText('현장 확인 지표 점검').first().scrollIntoViewIfNeeded()
await page.locator('div.grid button').filter({ hasText: '점검 기록 없음' }).first().click()
await page.waitForTimeout(400)
log('자가 점검 모달', (await page.getByText('점검한 날').count()) > 0)
await page.locator('textarea').first().fill('어르신 면담·현장 확인 결과 특이사항 없음 (QA)')
await page.getByRole('button', { name: '저장' }).last().click()
await page.waitForTimeout(500)
log('자가 점검 저장 반영', (await page.getByText(/최근 점검/).count()) > 0)

/* 어르신별 */
await chipAll.click()
await page.getByRole('button', { name: '어르신별' }).click()
await page.waitForTimeout(400)
const matrixRows = await page.locator('table').first().locator('tbody tr').count()
log('어르신별 매트릭스', matrixRows > 5, `${matrixRows}행`)
await page.screenshot({ path: '/workspace/work/areumdaun-care/shots/eval-03-matrix.png' })
await page.getByRole('button', { name: '지표별' }).click()
await page.waitForTimeout(300)

/* 증빙 올리기 → 충족 전환 */
await chipAll.click()
await page.waitForTimeout(300)
await page.locator('table').first().locator('tbody tr').first().click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /증빙 올리기/ }).first().click()
await page.waitForTimeout(300)
await page.locator('input[type="text"]').last().fill('2026년_운영규정_개정본.hwp')
await page.getByRole('button', { name: '보관함에 등록' }).click()
await page.waitForTimeout(500)
const firstRowText = await page.locator('table').first().locator('tbody tr').first().innerText()
log('증빙 등록 후 판정 변화', /충족/.test(firstRowText), firstRowText.replace(/\n/g, ' ').slice(0, 80))

/* 출력 드롭다운 */
await page.getByRole('button', { name: /^출력$/ }).first().click()
await page.waitForTimeout(300)
log('출력 메뉴 2종', (await page.getByRole('button', { name: /확인표만 출력/ }).count()) === 1 && (await page.getByRole('button', { name: /증빙 함께 묶어 출력/ }).count()) === 1)
await page.keyboard.press('Escape')
await page.mouse.click(840, 520)
await page.waitForTimeout(200)

/* 새로고침 후 유지 */
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.getByRole('button', { name: /평가 준비/ }).first().click()
await page.waitForTimeout(400)
log('새로고침 후 저장 유지', (await page.locator('h1').first().innerText()) === '평가 준비')

/* 최종 스크린샷 */
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/09-eval-prep.png' })
await page.screenshot({ path: '/workspace/work/areumdaun-care/shots/eval-04-final.png' })

log('콘솔·페이지 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
