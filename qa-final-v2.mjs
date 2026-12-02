import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:8099/'
const OUT = '/workspace/work/areumdaun-care/screenshots'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const results = []
const ok = (name, cond, extra = '') => {
  results.push({ name, cond: !!cond, extra })
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` })

async function goMenu(no, label) {
  await page.locator('input[placeholder*="메뉴 검색"]').first().fill(no)
  await page.waitForTimeout(400)
  await page.locator(`nav button[title^="${no} "]`).filter({ hasText: label }).first().click()
  await page.waitForTimeout(900)
}
async function logout() {
  await page.locator('button[aria-label="로그아웃"]').click()
  await page.waitForTimeout(500)
}
async function login(phone) {
  if (!(await page.getByText('휴대폰 번호로 로그인').count())) await logout()
  await page.getByLabel('휴대폰 번호').fill(phone)
  await page.getByRole('button', { name: '로그인' }).click()
  await page.waitForTimeout(700)
}
async function drawSign() {
  const cv = page.locator('canvas').first()
  const b = await cv.boundingBox()
  await page.mouse.move(b.x + 30, b.y + b.height * 0.65)
  await page.mouse.down()
  for (let i = 1; i <= 14; i++) {
    await page.mouse.move(b.x + 30 + i * 11, b.y + b.height * (0.65 - Math.sin(i / 2) * 0.22))
    await page.waitForTimeout(10)
  }
  await page.mouse.up()
  await page.waitForTimeout(250)
}
const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v17')))

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
ok('① 휴대폰 로그인 화면', (await page.getByText('휴대폰 번호로 로그인').count()) === 1)
await shot('final-01-login')

/* 김병조 대표 로그인 */
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(800)
ok('② 김병조(대표·원장) 로그인', (await page.getByText('김병조').count()) > 0 && (await page.getByText('대표(원장)').count()) > 0)
await shot('final-02-home-ceo')

/* 8-1 김병조·직4 서명 등록 */
await goMenu('8-1', '직원 정보')
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /서명 등록|다시 서명/ }).first().click()
await page.waitForTimeout(500)
await drawSign()
await page.getByRole('button', { name: /서명 저장/ }).click()
await page.waitForTimeout(500)
// 직4 선택 후 서명 등록 (직원을 바꾸면 수정 모드가 풀리므로 다시 [수정])
const pick4 = page.locator('div.max-h-\[560px\] button').filter({ hasText: '직4' }).first()
await pick4.click().catch(async () => {
  await page.locator('button').filter({ hasText: '직4' }).first().click()
})
await page.waitForTimeout(400)
const again = page.getByRole('button', { name: /^수정$/ }).first()
if (await again.count()) {
  await again.click()
  await page.waitForTimeout(300)
}
const sig4 = page.getByRole('button', { name: /^서명 등록$|^다시 서명$/ }).first()
if (await sig4.count()) {
  await sig4.click()
  await page.waitForTimeout(500)
  await drawSign()
  await page.getByRole('button', { name: /서명 저장/ }).click()
  await page.waitForTimeout(500)
}
const sigKeys = Object.keys((await store()).signatures)
ok('③ 8-1 등록 서명 저장', sigKeys.includes('staff:직1'), sigKeys.join(','))
await shot('final-03-staff-sign')

/* 2-1 작성·저장 (김병조) */
await goMenu('2-1', '요양급여제공 기록')
ok('④ 김병조 2-1 [수정] 활성', !(await page.getByRole('button', { name: /^수정$/ }).first().isDisabled()))
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(400)
const mark = page.locator('button.mcell').first()
const before = (await mark.textContent())?.trim()
await mark.click()
await page.waitForTimeout(200)
const after = (await mark.textContent())?.trim()
await page.getByRole('button', { name: /저장/ }).first().click()
await page.waitForTimeout(500)
ok('⑤ 김병조 2-1 입력·저장', before !== after && (await page.getByText('수정 중').count()) === 0, `${before} → ${after}`)
await shot('final-04-care-ceo')

/* 2-1 서명하기 */
await page.getByRole('button', { name: '서명하기' }).first().click()
await page.waitForTimeout(700)
const docSigns = Object.values((await store()).docSigns ?? {})
const ds = docSigns[0]
ok('⑥ [서명하기] → 8-1 등록 서명 자동 기입', !!ds && ds.staffId === '직1' && ds.dataUrl.startsWith('data:image'), ds ? `${ds.docNo} ${ds.name}/${ds.role} ${ds.signedAt}` : 'none')
ok('⑥-b 서명 백데이터(일시·직책·기기)', !!ds?.device && !!ds?.signedAt && ds?.role === '대표')
await shot('final-05-care-signed')

/* 10-12 서명 기록 확인 */
await goMenu('10-12', '전자서명')
await page.getByRole('button', { name: /서류 서명/ }).first().click()
await page.waitForTimeout(400)
ok('⑦ 10-12 서류별 서명 기록 표시', (await page.getByText('서류별 [서명하기] 기록').count()) > 0)
await shot('final-06-signcenter')

/* 간호조무사 로그인 → 2-1 조회만, 3-1 작성 */
await login('010-0000-0003')
ok('⑧ 간호조무사 로그인', (await page.getByText('간호조무사').count()) > 0)
await goMenu('2-1', '요양급여제공 기록')
const nurseCare = page.getByRole('button', { name: /^수정$|^작성하기$/ }).first()
ok('⑨ 간호조무사 2-1 수정 잠김', await nurseCare.isDisabled())
await shot('final-07-nurse-care-locked')

await goMenu('3-1', '간호급여 제공기록')
const nurseEdit = page.getByRole('button', { name: /^수정$|^작성하기$/ }).first()
ok('⑩ 간호조무사 3-1 작성 가능', !(await nurseEdit.isDisabled()))
await nurseEdit.click()
await page.waitForTimeout(500)
await page.locator('input[placeholder="120/80"]').first().fill('142/88')
await page.waitForTimeout(400)
await page.getByRole('button', { name: /저장/ }).first().click()
await page.waitForTimeout(600)
const nurseWeek = (await store()).nurseWeek
const has142 = JSON.stringify(nurseWeek).includes('142/88')
ok('⑪ 3-1 간호기록 저장', has142)
await shot('final-08-nurse-31')

/* 요양보호사 → 2-1 자동 연계 */
await login('010-0000-0004')
await goMenu('2-1', '요양급여제공 기록')
ok('⑫ 2-1 간호 자동 연계 배지', (await page.getByText('3-1 자동').count()) + (await page.getByText('3-9 자동').count()) > 0)
ok('⑬ 2-1 간호기록 혈압 자동 표시', (await page.getByText(/142\/88/).count()) > 0)
await page.getByRole('button', { name: /간호기록 불러오기/ }).first().click()
await page.waitForTimeout(700)
const careSaved = (await store()).care
const imported = Object.values(careSaved).some((d) => d.links?.health || d.texts?.vitals)
ok('⑭ 간호기록 불러오기 → 2-1 저장값', imported)
await shot('final-09-caregiver-autolink')

/* 요양보호사 서명하기 */
const sign4 = page.getByRole('button', { name: '서명하기' }).first()
if (await sign4.count()) {
  await sign4.click()
  await page.waitForTimeout(600)
}
const signs2 = Object.values((await store()).docSigns ?? {}).filter((x) => x.staffId === '직4')
ok('⑮ 요양보호사 서명하기(본인 등록 서명)', signs2.length > 0, signs2[0] ? `${signs2[0].name}/${signs2[0].role}` : 'none')
await shot('final-10-caregiver-signed')

/* 8-11: 대표가 요양보호사 '작성만·수정잠금' */
await login('010-0000-0001')
await goMenu('8-11', '직책별 권한 설정')
await page.getByRole('button', { name: '요양보호사', exact: true }).first().click()
await page.waitForTimeout(400)
const preset = page.getByRole('button', { name: /작성만·수정잠금/ }).first()
await preset.click()
await page.waitForTimeout(600)
const m = (await store()).permMatrix
ok('⑯ 8-11 작성만·수정잠금 적용', m.care['요양보호사'].write === true && m.care['요양보호사'].editOwn === false)
await shot('final-11-perms-writeonly')

await login('010-0000-0004')
await goMenu('2-1', '요양급여제공 기록')
const capped = page.getByRole('button', { name: /^수정$|^작성하기$/ }).first()
const lockText = await page.locator('text=작성').first().textContent().catch(() => '')
ok('⑰ 요양보호사 2-1 작성만·수정 잠김(실시간 반영)', await capped.isDisabled())
await shot('final-12-caregiver-writeonly')

/* 모바일 */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const mp = await mctx.newPage()
const merr = []
mp.on('pageerror', (e) => merr.push(e.message))
await mp.goto(BASE, { waitUntil: 'networkidle' })
await mp.waitForTimeout(900)
await mp.getByLabel('휴대폰 번호').fill('010-0000-0001')
await mp.getByRole('button', { name: '로그인' }).click()
await mp.waitForTimeout(700)
await mp.getByTitle('메뉴 열기').click()
await mp.waitForTimeout(400)
await mp.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
await mp.waitForTimeout(400)
await mp.locator('nav button[title^="2-1 "]:visible').first().click()
await mp.waitForTimeout(1000)
await mp.screenshot({ path: `${OUT}/final-13-mobile-21.png` })
ok('⑱ 모바일 2-1 간호 연계 카드', (await mp.getByText('간호·투약 자동 연계').count()) > 0)
await mp.locator('text=서명하기').first().scrollIntoViewIfNeeded().catch(() => {})
await mp.waitForTimeout(300)
await mp.screenshot({ path: `${OUT}/final-14-mobile-sign.png` })
ok('⑲ 모바일 콘솔 오류 없음', merr.length === 0, merr.slice(0, 2).join(' | '))

console.log('\nCONSOLE ERRORS (desktop):', errors.length ? errors.slice(0, 5) : 'none')
console.log('RESULT', results.filter((r) => r.cond).length + '/' + results.length)
await browser.close()
