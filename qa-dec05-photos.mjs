/* 사진 증빙 — 930 작성 창에서 사진 2장을 올려 썸네일·저장·출력물(붙임 사진) 확인 */
import path from 'node:path'
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || `http://127.0.0.1:${process.env.QA_PORT || '8141'}/careon/`
const SHOT = '/workspace/work/areumdaun-care/screenshots/'
const ROOT = '/workspace/work/areumdaun-care'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const errs = []
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
p.on('pageerror', (e) => errs.push('PE ' + e.message))
const results = []
const check = (n, ok, d = '') => { results.push({ n, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`) }

await p.goto(BASE, { waitUntil: 'networkidle' })
await p.locator('input').first().fill('staff01')
await p.locator('input[type="password"]').first().fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).click()
await p.waitForTimeout(800)
await p.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
await p.waitForTimeout(600)
await p.locator('button').filter({ hasText: /^12\s*시설안전/ }).first().click()
await p.waitForTimeout(400)
await p.locator('[data-act-row="월간"]').filter({ hasText: '소방설비·소화기 점검표' }).first().locator('button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(700)

/* 사진 2장 업로드 */
const input = p.locator('[data-attach-box="eval"]').locator('..').locator('[data-photo-input]').first()
const photoInput = p.locator('[data-photo-input]').first()
await photoInput.setInputFiles([path.join(ROOT, 'tmp/qa-photo-1.png'), path.join(ROOT, 'tmp/qa-photo-2.png')])
await p.waitForTimeout(1200)
const cells = await p.locator('[data-photo-cell]').count()
check('사진 2장 썸네일', cells === 2, `${cells}장`)
const imgOk = await p.locator('[data-photo-cell] img').first().evaluate((el) => el.complete && el.naturalWidth > 0).catch(() => false)
check('썸네일 이미지 실제 표시', imgOk)
await p.locator('[data-check-table="0"]').scrollIntoViewIfNeeded()
await p.waitForTimeout(300)
await p.screenshot({ path: SHOT + 'dec05-930-photos.png' })

/* 한 줄 선택 후 저장 */
await p.locator('[data-check-table="0"] button').filter({ hasText: '이상없음' }).first().click()
await p.waitForTimeout(150)
const dlg = p.locator('div.fixed.inset-0.z-50').last()
await dlg.getByRole('button', { name: /^저장$/ }).first().click()
await p.waitForTimeout(900)
check('저장 후 창 닫힘', (await p.locator('[data-check-table="0"]').count()) === 0)

/* 출력 미리보기 — 사진·점검표가 종이에 */
await p.locator('[data-act-row="월간"]').filter({ hasText: '소방설비·소화기 점검표' }).first().locator('button').filter({ hasText: '출력' }).first().click()
await p.waitForTimeout(900)
const dlg2 = p.locator('div.fixed.inset-0.z-50').last()
await dlg2.getByRole('button', { name: /빈칸 채우기/ }).first().click()
await p.waitForTimeout(500)
check('출력 창 — 증빙 사진 장수 안내', (await p.locator('body').innerText()).includes('증빙 사진 2장'))
check('출력 창 — 점검표 선택 유지', (await p.locator('[data-check-table]').count()) >= 2)
await dlg2.getByRole('button', { name: /^미리보기$/ }).first().click()
await p.waitForTimeout(1200)
const paperPhotos = await p.locator('[data-print-photos] img').count()
check('종이에 증빙 사진 인쇄', paperPhotos === 2, `${paperPhotos}장`)
const checkedMarks = await p.evaluate(() => (document.querySelector('.print-page')?.innerText.match(/☑/g) || []).length)
check('종이에 선택한 칸 ☑ 표시', checkedMarks >= 1, `☑ ${checkedMarks}개`)
const paperGrid = await p.locator('[data-print-photos]').count()
check('종이에 붙임 사진 격자', paperGrid === 1)
await p.screenshot({ path: SHOT + 'dec05-930-paper.png' })
console.log('\n콘솔 오류', errs.length)
errs.slice(0, 5).forEach((e) => console.log('  !', e.slice(0, 160)))
const fail = results.filter((r) => !r.ok)
console.log(`결과 ${results.length - fail.length}/${results.length}`)
await browser.close()
process.exit(fail.length ? 1 : 0)
