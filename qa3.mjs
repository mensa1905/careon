import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:8099/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

const go = async (no) => {
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(250)
  const item = page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first()
  await item.click()
  await page.waitForTimeout(500)
}

const overflow = async (label) => {
  const r = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    win: window.innerWidth,
  }))
  const bad = r.doc > r.win + 1
  console.log(`${bad ? 'OVERFLOW' : 'ok      '} ${label} doc=${r.doc} win=${r.win}`)
  return bad
}

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/60-home-v14.png', fullPage: false })

const pages = [
  ['1-13', '입·퇴소 및 계약종료 관리'],
  ['6-5', '고충처리·노인인권·학대예방'],
  ['6-6', '재해재난·비상연락망'],
  ['8-3', '연간 일정계획'],
  ['5-1', '프로그램 제공기록'],
  ['8-5', '회의록(운영위원회, 보호자)'],
  ['8-6', '교육일지(인권,재난,구강,직무,임종)'],
  ['1-5', '외출, 외박 관리'],
]

let bad = 0
for (const [no, title] of pages) {
  await go(no)
  const heading = await page.locator('h1').first().textContent()
  console.log(`page ${no}: ${heading?.trim()}`)
  bad += (await overflow(`${no} desktop`)) ? 1 : 0
}

// 새 화면 상호작용: 1-13 입력 후 저장
await go('1-13')
await page.getByRole('button', { name: /입·퇴소 처리/ }).click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /저장/ }).last().click()
await page.waitForTimeout(500)
console.log('1-13 save:', (await page.locator('body').innerText()).includes('저장했습니다') ? 'flash ok' : '(flash not captured)')
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/61-admission.png' })

// 6-5 미리보기 열기
await go('6-5')
await page.getByRole('button', { name: /대장·점검표/ }).click()
await page.waitForTimeout(600)
const previewVisible = await page.locator('.doc-preview-paper').first().isVisible().catch(() => false)
console.log('6-5 preview visible:', previewVisible)
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/62-rights-preview.png' })
await page.getByRole('button', { name: /^닫기$/ }).click()
await page.waitForTimeout(300)

// 6-6 비상연락망 탭
await go('6-6')
await page.getByRole('button', { name: '비상연락망' }).first().click()
await page.waitForTimeout(500)
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/63-disaster-contact.png' })

// 5-1 3단 문서 미리보기
await go('5-1')
await page.getByRole('button', { name: /계획→수행→평가 3단 문서/ }).click()
await page.waitForTimeout(700)
console.log('5-1 preview tabs:', await page.locator('.doc-preview-paper').count())
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/64-program-3step.png' })
await page.getByRole('button', { name: /^닫기$/ }).click()

// 8-5 3단 공문 미리보기
await go('8-5')
await page.getByRole('button', { name: /3단 공문/ }).first().click()
await page.waitForTimeout(700)
console.log('8-5 preview:', await page.locator('.doc-preview-paper').count())
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/65-minutes-3step.png' })
await page.getByRole('button', { name: /^닫기$/ }).click()

// 10-11 평가 매뉴얼 배지·요약
await go('10-11')
await page.waitForTimeout(500)
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/66-manual.png' })

// 모바일 폭 확인
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
const mp = await mob.newPage()
mp.on('pageerror', (e) => errors.push('MOBILE PAGEERROR ' + e.message))
await mp.goto(BASE, { waitUntil: 'networkidle' })
await mp.waitForTimeout(700)
for (const [no] of [['1-13'], ['6-5'], ['6-6'], ['8-3'], ['5-1']]) {
  await mp.getByRole('button', { name: /메뉴 열기/ }).click()
  await mp.waitForTimeout(250)
  await mp.locator('input[placeholder*="메뉴 검색"]:visible').fill(no)
  await mp.waitForTimeout(250)
  await mp.locator('nav button:visible').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await mp.waitForTimeout(500)
  const r = await mp.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }))
  console.log(`${r.doc > r.win + 1 ? 'MOBILE OVERFLOW' : 'ok mobile     '} ${no} doc=${r.doc} win=${r.win}`)
  if (r.doc > r.win + 1) bad += 1
}
await mp.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/67-mobile.png' })

// 1280 / 1366 재확인
for (const w of [1280, 1366]) {
  const c = await browser.newContext({ viewport: { width: w, height: 900 } })
  const p = await c.newPage()
  await p.goto(BASE, { waitUntil: 'networkidle' })
  await p.waitForTimeout(600)
  for (const no of ['1-13', '6-5', '6-6', '8-3', '5-1']) {
    await p.getByPlaceholder(/메뉴 검색/).fill(no)
    await p.waitForTimeout(220)
    await p.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
    await p.waitForTimeout(350)
    const r = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }))
    if (r.doc > r.win + 1) { console.log(`OVERFLOW ${w} ${no} ${r.doc}/${r.win}`); bad += 1 }
  }
  await c.close()
}

console.log('CONSOLE ERRORS:', errors.length, errors.slice(0, 5))
console.log('BAD:', bad)
await browser.close()
