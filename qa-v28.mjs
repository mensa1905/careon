import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:5199/careon/'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`) }

async function newPage(viewport, mobile = false) {
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const idBox = page.getByLabel('아이디')
  if (await idBox.count()) {
    await idBox.fill('staff02')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: '로그인', exact: true }).first().click()
    await page.waitForTimeout(1400)
  }
  return { page, errors, ctx }
}

async function go(page, q, mobile = false) {
  if (mobile) {
    await page.getByTitle('메뉴 열기').click()
    await page.waitForTimeout(400)
    const search = page.getByPlaceholder(/메뉴 검색/).last()
    await search.fill(q)
    await page.waitForTimeout(350)
    await page.locator('nav').last().locator('button').filter({ hasText: new RegExp('^' + q.replace(/\./g, '\\.')) }).first().click({ timeout: 6000 })
  } else {
    await page.getByPlaceholder(/메뉴 검색/).fill(q)
    await page.waitForTimeout(400)
    await page.locator('button').filter({ hasText: new RegExp('^\\s*' + q.replace(/\./g, '\\.')) }).first().click()
  }
  await page.waitForTimeout(900)
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

const { page, errors, ctx } = await newPage({ width: 1440, height: 1100 })

/* 12-9 욕창 추이 */
await go(page, '12-9')
let t = await page.locator('main').innerText()
ok(t.includes('8주 요약') && t.includes('기록 있는 주'), '12-9 8주 요약 카드')
ok(!t.includes('NaN'), '12-9 NaN 없음')
ok((await overflow(page)) <= 1, `12-9 가로 넘침 ${await overflow(page)}px`)
await page.screenshot({ path: 'screenshots/final/12-9-trend.png', fullPage: true })

/* 12-16 게시판 + 자료실 */
await go(page, '12-16')
t = await page.locator('main').innerText()
ok(t.includes('4/4'), '12-16 평가 게시 4종 완료')
await page.getByRole('button', { name: /^자료실/ }).first().click()
await page.waitForTimeout(500)
t = await page.locator('main').innerText()
ok(/자료실 3건|자료실 4건/.test(t), `12-16 자료실 목록 (${(t.match(/자료실 (\d+)건/) || [])[0]})`)
await page.screenshot({ path: 'screenshots/final/12-16-board-file.png', fullPage: true })
await page.getByRole('button', { name: /^공지사항/ }).first().click()
await page.waitForTimeout(400)
await page.screenshot({ path: 'screenshots/final/12-16-board.png', fullPage: true })

/* 1-7 호전현황 */
await go(page, '1-7')
await page.getByRole('button', { name: /관절 · 욕창 호전현황/ }).first().click()
await page.waitForTimeout(700)
t = await page.locator('main').innerText()
ok(t.includes('최근 8주 체위변경'), '1-7 호전현황 체위변경 열')
ok((t.match(/8주 추이/g) || []).length >= 5, '1-7 욕창 행마다 추이 링크')
await page.screenshot({ path: 'screenshots/final/1-7-recovery.png', fullPage: true })

/* 1-4 상담일지 머리글 */
await go(page, '1-4')
await page.screenshot({ path: 'screenshots/final/1-4-counsel.png', fullPage: true })
ok((await overflow(page)) <= 1, `1-4 가로 넘침 ${await overflow(page)}px`)

/* 11-1 지급 처리 */
await go(page, '11-1')
t = await page.locator('main').innerText()
ok(/지급 \d+\/7명/.test(t), '11-1 지급 현황 배지')
const payBtn = page.getByRole('button', { name: '지급', exact: true }).first()
if (await payBtn.count()) {
  await payBtn.click()
  await page.waitForTimeout(600)
  t = await page.locator('main').innerText()
  ok(/지급 1\/7명/.test(t), '11-1 지급 버튼 → 지급 1/7명')
} else ok(false, '11-1 지급 버튼 없음')
await page.screenshot({ path: 'screenshots/final/11-1-ledger.png', fullPage: true })

/* 11-5 인건비 */
await go(page, '11-5')
t = await page.locator('main').innerText()
ok(t.includes('인건비 구성') && t.includes('전월 대비'), '11-5 월별 표·인건비 구성')
await page.screenshot({ path: 'screenshots/final/11-5-ratio.png', fullPage: true })

/* 11-6 교부 */
await go(page, '11-6')
t = await page.locator('main').innerText()
ok(t.includes('명세서 교부 현황'), '11-6 교부 현황 카드')
const issueBtn = page.getByRole('button', { name: '교부 확인' }).first()
if (await issueBtn.count()) {
  await issueBtn.click()
  await page.waitForTimeout(700)
  t = await page.locator('main').innerText()
  ok(/1\/7명/.test(t), '11-6 교부 확인 → 1/7명')
} else ok(false, '11-6 교부 확인 버튼 없음')
await page.screenshot({ path: 'screenshots/final/11-6-slip.png', fullPage: true })

/* 알림센터 발송 관리 */
await page.getByRole('button', { name: '일일 현황' }).first().click().catch(() => {})
await page.waitForTimeout(800)
await page.getByRole('button', { name: '발송 관리' }).first().click()
await page.waitForTimeout(800)
t = await page.locator('body').innerText()
ok(t.includes('알림 발송 관리') && t.includes('발송 내역'), '알림센터 발송 관리자 열림')
await page.screenshot({ path: 'screenshots/final/notify-admin-list.png' })
await page.getByRole('button', { name: '새 발송' }).first().click()
await page.waitForTimeout(400)
await page.getByPlaceholder(/12월 면회 시간 변경/).fill('12월 프로그램 참여 안내')
await page.getByPlaceholder(/12월 1일부터 면회/).fill('12월 인지 활동 프로그램은 매주 목요일 14시에 진행합니다. 참여를 원하시면 사무실로 알려 주세요.')
await page.screenshot({ path: 'screenshots/final/notify-admin-new.png' })
await page.getByRole('button', { name: /발송 기록하기/ }).click()
await page.waitForTimeout(800)
t = await page.locator('body').innerText()
ok(t.includes('12월 프로그램 참여 안내'), '알림 수동 발송 → 내역에 기록')

ok(errors.length === 0, `콘솔 오류 0건 (${errors.slice(0, 3).join(' | ')})`)
await ctx.close()

/* 모바일 390 */
const { page: m, errors: merr, ctx: mctx } = await newPage({ width: 390, height: 844 }, true)
for (const [q, name] of [['12-9', '12-9'], ['12-16', '12-16'], ['1-7', '1-7'], ['1-4', '1-4'], ['11-1', '11-1'], ['11-5', '11-5'], ['10-5', '10-5']]) {
  await go(m, q, true)
  const ov = await overflow(m)
  ok(ov <= 1, `${name} 모바일 가로 넘침 ${ov}px`)
  if (name === '12-9' || name === '10-5') await m.screenshot({ path: `screenshots/final/m-${name}.png` })
}
ok(merr.length === 0, `모바일 콘솔 오류 0건 (${merr.slice(0, 3).join(' | ')})`)
await mctx.close()

console.log(`\n=== ${pass} PASS / ${fail} FAIL ===`)
await browser.close()
process.exit(fail ? 1 : 0)
