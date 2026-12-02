import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8811/'
const D = process.env.QA_SHOTS || '/workspace/work/areumdaun-care/screenshots/multi-role'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errs = []
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await page.getByLabel('휴대폰 번호').fill('010-0000-0002')
await page.getByRole('button', { name: '로그인', exact: true }).click()
await page.waitForTimeout(800)
const go = async (no) => {
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(220)
  await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await page.waitForTimeout(650)
}

/* 1) 8-1에서 서명 등록 */
await go('8-1')
await page.locator('button', { hasText: '이상훈' }).first().click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /서명 등록|다시 서명/ }).first().click()
await page.waitForTimeout(500)
const canvas = page.locator('canvas').first()
const box = await canvas.boundingBox()
await page.mouse.move(box.x + 60, box.y + 100)
await page.mouse.down()
for (let i = 0; i < 24; i++) {
  await page.mouse.move(box.x + 60 + i * 8, box.y + 100 - Math.sin(i / 2) * 26, { steps: 2 })
}
await page.mouse.up()
await page.waitForTimeout(300)
const saveSig = page.getByRole('button', { name: /서명 저장/ }).first()
console.log('서명 저장 버튼 활성:', !(await saveSig.isDisabled()))
await saveSig.click()
await page.waitForTimeout(600)
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(600)
await page.screenshot({ path: `${D}/12-8-1-signature-registered.png` })

/* 2) 3-1 간호기록 담당자 결재란 서명 */
await go('3-1')
const signBtns = page.locator('[data-doc-approval] button', { hasText: '서명하기' })
console.log('3-1 서명하기 버튼 수:', await signBtns.count())
await signBtns.first().click()
await page.waitForTimeout(800)
const signedNow = await page.locator('[data-doc-approval] img').count()
console.log('3-1 결재란 서명 이미지:', signedNow)
const flash = await page.locator('text=/서명을 기입했습니다/').count()
console.log('서명 완료 알림:', flash)
await page.screenshot({ path: `${D}/13-3-1-signed.png` })

/* 3) 10-12 증빙 확인 */
await go('10-12')
await page.waitForTimeout(500)
const evRows = await page.evaluate(() => Array.from(document.querySelectorAll('tr')).map((r) => r.innerText.replace(/\n/g, ' ')).filter((t) => /이상훈/.test(t)).slice(0, 5))
console.log('10-12 이상훈 서명 증빙 행:', JSON.stringify(evRows))
await page.screenshot({ path: `${D}/14-10-12-evidence.png` })
console.log('콘솔 오류:', errs.length, errs.slice(0, 3))
await browser.close()
