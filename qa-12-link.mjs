import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE ?? 'http://127.0.0.1:8099/'
const TAG = process.env.TAG ?? 'local'
const SHOT = (n) => `/workspace/work/areumdaun-care/screenshots/12-${TAG}-${n}.png`
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const log = (...a) => console.log(...a)
const go = async (label) => {
  const search = page.getByPlaceholder(/메뉴 검색/)
  await search.fill(label)
  await page.waitForTimeout(340)
  const btns = page.locator('nav button')
  const texts = await btns.allInnerTexts()
  const idx = texts.findIndex((t) => t.replace(/\s+/g, ' ').trim().includes(label))
  if (idx < 0) throw new Error('menu not found ' + label)
  await btns.nth(idx).click()
  await page.waitForTimeout(650)
}
const row2 = () => page.locator('main tbody tr', { hasText: '어2' }).first()
const fallTotal = () => page.evaluate(() => {
  const root = document.getElementById('sec-scale')?.parentElement
  if (!root) return null
  const m = root.innerText.replace(/\s+/g, ' ').match(/합계\s*([0-9]+)/)
  return m?.[1]
})

/* 1) 1-2 */
await go('전체 기초평가 현황')
log('1-2 h1:', (await page.locator('main h1').first().innerText()).trim())
log('rows:', await page.locator('main tbody tr').count())
const sumRow = await page.locator('main tbody tr').first().innerText()
log('summary row:', sumRow.replace(/\n/g, ' | '))
log('footer 10-11 line:', (await page.locator('main').innerText()).match(/10-11 평가 매뉴얼[^\n]*[\s\S]{0,120}/)?.[0]?.replace(/\n/g, ' / '))
await page.screenshot({ path: SHOT('a-summary') })

/* 2) 낙상 셀 → 모달 → 1-3 수정 */
await row2().locator('td').nth(4).locator('button').click()
await page.waitForTimeout(450)
log('modal:', (await page.locator('.animate-pop h3').first().innerText()).trim())
await page.screenshot({ path: SHOT('b-modal') })
await page.getByRole('button', { name: /1-3에서 수정/ }).click()
await page.waitForTimeout(1000)
log('→ h1:', (await page.locator('main h1').first().innerText()).trim())
log('editing:', await page.getByRole('button', { name: /^저장$/ }).count(), '| sec-scale top:', await page.evaluate(() => Math.round(document.getElementById('sec-scale').getBoundingClientRect().top)))
log('rail 어2:', /어2/.test(await page.locator('aside').last().innerText()))
const before = await fallTotal()
await page.locator('#sec-scale').locator('xpath=..').getByRole('button', { name: '65세 미만' }).click()
await page.waitForTimeout(250)
const after = await fallTotal()
log('낙상 합계:', before, '→', after)
await page.screenshot({ path: SHOT('c-assess-edit') })
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(700)
log('saved flash:', /저장했습니다/.test(await page.locator('body').innerText()))
await go('전체 기초평가 현황')
log('1-2 어2 after save:', (await row2().innerText()).replace(/\n/g, ' / '))
await page.screenshot({ path: SHOT('d-after-save') })

/* 3) 욕구사정 셀 → 1-3 욕구사정 */
await row2().locator('td').nth(7).locator('button').click()
await page.waitForTimeout(450)
log('needs modal:', (await page.locator('.animate-pop h3').first().innerText()).trim())
await page.getByRole('button', { name: /1-3에서 수정/ }).click()
await page.waitForTimeout(1100)
log('→ h1:', (await page.locator('main h1').first().innerText()).trim(), '| sec-body top:', await page.evaluate(() => Math.round(document.getElementById('sec-body').getBoundingClientRect().top)))
await page.screenshot({ path: SHOT('e-needs') })
if (await page.getByRole('button', { name: /^취소$/ }).count()) { await page.getByRole('button', { name: /^취소$/ }).first().click(); await page.waitForTimeout(300) }

/* 4) 계획 셀(td10) → 급여제공계획 */
await go('전체 기초평가 현황')
await row2().locator('td').nth(10).locator('button').click()
await page.waitForTimeout(450)
log('plan modal:', (await page.locator('.animate-pop h3').first().innerText()).trim())
await page.getByRole('button', { name: /1-3에서 수정|1-3에서 신규작성/ }).click()
await page.waitForTimeout(1000)
log('→ h1:', (await page.locator('main h1').first().innerText()).trim(), '| editing:', await page.getByRole('button', { name: /^저장$/ }).count())
await page.screenshot({ path: SHOT('f-plan') })
if (await page.getByRole('button', { name: /^취소$/ }).count()) { await page.getByRole('button', { name: /^취소$/ }).first().click(); await page.waitForTimeout(300) }

/* 5) 결과평가 셀(td12) → 급여제공결과평가 */
await go('전체 기초평가 현황')
await row2().locator('td').nth(12).locator('button').click()
await page.waitForTimeout(450)
log('result modal:', (await page.locator('.animate-pop h3').first().innerText()).trim())
await page.getByRole('button', { name: /1-3에서 수정|1-3에서 신규작성/ }).click()
await page.waitForTimeout(1000)
log('→ h1:', (await page.locator('main h1').first().innerText()).trim())
await page.screenshot({ path: SHOT('g-result') })

/* 6) 10-11 매트릭스와 대조 */
await go('평가 매뉴얼')
await page.getByRole('button', { name: '어르신별' }).click()
await page.waitForTimeout(800)
for (const no of ['23', '24', '33']) {
  const tr = page.locator('main tbody tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp('^' + no + '$') }) }).first()
  const cells = await tr.locator('td').allInnerTexts()
  log(`10-11 지표 ${no}:`, cells[1]?.trim(), '완료', cells[cells.length - 1]?.trim())
}
await page.screenshot({ path: SHOT('h-matrix') })

/* 7) 2025 회차 */
await go('전체 기초평가 현황')
await page.getByRole('button', { name: '2025년' }).click()
await page.waitForTimeout(500)
log('2025 어2:', (await row2().innerText()).replace(/\n/g, ' / '))
await page.screenshot({ path: SHOT('i-2025') })

/* 8) 모바일 카드 보기 */
const mob = await browser.newContext({ viewport: { width: 390, height: 844 } })
const mp = await mob.newPage()
mp.on('pageerror', (e) => errors.push('MOBILE ' + e.message))
await mp.goto(BASE, { waitUntil: 'networkidle' })
await mp.waitForTimeout(800)
await mp.getByRole('button', { name: /메뉴 열기/ }).click()
await mp.waitForTimeout(400)
await mp.getByPlaceholder(/메뉴 검색/).last().fill('전체 기초평가 현황')
await mp.waitForTimeout(400)
const mbtns = mp.locator('nav button')
const mt = await mbtns.allInnerTexts()
const mi = mt.findIndex((t) => t.replace(/\s+/g, ' ').includes('전체 기초평가 현황'))
await mbtns.nth(mi).click()
await mp.waitForTimeout(800)
log('mobile overflow:', await mp.evaluate(() => document.documentElement.scrollWidth + '/' + innerWidth))
await mp.screenshot({ path: SHOT('j-mobile') })
log('mobile cards:', await mp.locator('main .divide-y > div').count())

log('console errors:', errors.length, errors.slice(0, 5))
await browser.close()
