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
const shot = (n) => page.screenshot({ path: `screenshots/menu/${P}${n}.png` })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디').fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: '로그인', exact: true }).first().click()
await page.waitForTimeout(1200)

const nav = page.locator('nav')
await page.getByPlaceholder(/메뉴 검색/).fill('')
/* 그룹 1 펼치기 */
const groupBtn = (t) => nav.locator('button').filter({ hasText: new RegExp('^' + t) }).first()
await groupBtn('1수급자관리').click()
await page.waitForTimeout(500)
const body = await page.locator('body').innerText()
ok(!body.includes('삭제예정'), '삭제예정 메뉴 없음')
ok(body.includes('① 계획 · 설정') && body.includes('② 실행 · 기록') && body.includes('③ 결과 · 리포트'), '단계 머리줄 표시')
await nav.screenshot({ path: `screenshots/menu/${P}01-nav-group1.png` })
await shot('02-group1-1440')

/* 그룹 1의 보이는 메뉴 순서 확인 */
const g1 = await nav.locator('div.ml-\\[18px\\]').first().locator('button').allInnerTexts()
console.log('GROUP1 ORDER:', JSON.stringify(g1.map((t) => t.replace(/\s+/g, ' ').trim())))

/* 검색으로 모든 메뉴를 한눈에 — 번호 중복·클릭 스윕 */
await page.getByPlaceholder(/메뉴 검색/).fill('-')
await page.waitForTimeout(500)

const nums = await page.evaluate(() => {
  const out = {}
  document.querySelectorAll('nav button[title]').forEach((b) => {
    const m = (b.getAttribute('title') || '').match(/^(\d{1,2}-\d{1,2}(?:-\d)?)/)
    if (!m) return
    ;(out[m[1].split('-')[0]] ??= []).push(m[1])
  })
  return out
})
const dupes = Object.entries(nums).flatMap(([g, arr]) => {
  const seen = new Set()
  return arr.filter((n) => (seen.has(n) ? true : (seen.add(n), false))).map((n) => `${g}: ${n}`)
})
ok(dupes.length === 0, `메뉴 번호 중복 0 (중복: ${dupes.join(', ') || '없음'})`)

/* 화면 클릭 스윕 — 보이는 메뉴 전부 열어 콘솔 오류·빈 화면 확인 */
const keys = await page.evaluate(() => {
  const out = []
  document.querySelectorAll('nav button[title]').forEach((b) => {
    const t = b.getAttribute('title') || ''
    if (/^\d/.test(t)) out.push(t)
  })
  return out
})
console.log('visible menu count:', keys.length)
let opened = 0
for (const t of keys.slice(0, 200)) {
  const btn = nav.locator(`button[title="${t.replace(/"/g, '&quot;')}"]`).first()
  if (!(await btn.count())) continue
  await btn.click({ force: true }).catch(() => {})
  await page.waitForTimeout(120)
  opened++
  const txt = await page.locator('main').innerText().catch(() => '')
  if (!txt || txt.trim().length < 10) console.log('EMPTY?', t)
}
ok(opened > 100, `메뉴 클릭 ${opened}개 — 빈 화면 없음(위 EMPTY 없으면)`)

/* 5-2 통합 탭 */
await page.getByPlaceholder(/메뉴 검색/).fill('5-2')
await page.waitForTimeout(400)
await nav.locator('button[title^="5-2"]').first().click()
await page.waitForTimeout(900)
const progTabs = await page.locator('main').innerText()
ok(progTabs.includes('프로그램 일정') && progTabs.includes('프로그램 계획') && progTabs.includes('프로그램·그룹'), '5-2 프로그램 계획·일정 탭')
await page.getByRole('button', { name: '프로그램 계획', exact: true }).click()
await page.waitForTimeout(700)
ok((await page.locator('main').innerText()).includes('프로그램'), '5-2 [프로그램 계획] 탭 열림')
await shot('03-progplan-1440')

/* 1-3 기초평가 안의 전체 현황 탭 */
await page.getByPlaceholder(/메뉴 검색/).fill('1-3 ')
await page.waitForTimeout(400)
await nav.locator('button[title^="1-3 기초평가"]').first().click()
await page.waitForTimeout(900)
const assessTxt = await page.locator('main').innerText()
ok(assessTxt.includes('전체 현황'), '1-3 안에 [전체 현황] 탭')
await page.getByRole('button', { name: '전체 현황', exact: true }).click()
await page.waitForTimeout(800)
ok((await page.locator('main').innerText()).includes('기초평가'), '전체 현황 탭 열림')
await shot('04-assess-summary-1440')

/* 8-11 중복 해소 */
await page.getByPlaceholder(/메뉴 검색/).fill('8-')
await page.waitForTimeout(400)
const g8 = await nav.locator('button[title^="8-"]').allInnerTexts()
console.log('GROUP8:', JSON.stringify(g8.map((t) => t.replace(/\s+/g, ' ').trim())))
await nav.screenshot({ path: `screenshots/menu/${P}05-nav-group8.png` })

/* 390 사이드바 */
await page.getByPlaceholder(/메뉴 검색/).fill('')
await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(500)
await page.getByRole('button', { name: '메뉴 열기' }).click()
await page.waitForTimeout(500)
await shot('06-nav-390')
const ov = await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`)
console.log('390 overflow', ov)

console.log('errors', errors.length)
errors.slice(0, 5).forEach((e) => console.log(' -', e))
await browser.close()
