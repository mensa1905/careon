/* 동작·권한·수정 모드 확인 — 4-1 실시구분 저장, 4-2 일정 창, 11-1 수정, 1-4 폼, 직책별 11번 접근 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const server = spawn('python3', ['-m', 'http.server', '8135', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const BASE = 'http://127.0.0.1:8135/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const OUT = '/workspace/work/areumdaun-care/screenshots/pay'
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

async function login(page, id) {
  const idInput = page.getByLabel('아이디', { exact: true })
  if (await idInput.count()) {
    await idInput.fill(id)
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1100)
  }
}
async function openMenu(page, label) {
  const m = page.locator('button[title="메뉴 열기"]:visible')
  if (await m.count()) {
    await m.first().click()
    await page.waitForTimeout(250)
  }
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(label)
  await page.waitForTimeout(320)
  await page.locator('nav:visible button').filter({ hasText: label }).first().click()
  await page.waitForTimeout(700)
}

for (const [vname, viewport] of [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
]) {
  const ctx = await browser.newContext({ viewport, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: vname === 'mobile' ? 2 : 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await login(page, 'staff02')

  /* 1-4 수정 폼 — 머리글(상담일시) 폭 */
  await openMenu(page, '1-4')
  await page.getByRole('button', { name: /^수정$/ }).first().click()
  await page.waitForTimeout(500)
  const f = page.locator('main fieldset')
  if (await f.count()) {
    await f.first().scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
  }
  const o14 = await page.evaluate(() => {
    const el = document.querySelector('main')
    return { w: el.scrollWidth, c: el.clientWidth, form: document.querySelector('main fieldset')?.scrollWidth ?? 0, fc: document.querySelector('main fieldset')?.clientWidth ?? 0 }
  })
  ok(`${vname} 1-4 폼 폭`, o14.w <= o14.c + 2, `main ${o14.w}/${o14.c} form ${o14.form}/${o14.fc}`)
  await page.screenshot({ path: `${OUT}/form-1_4-${vname}.png` })
  await page.getByRole('button', { name: /취소/ }).first().click()

  /* 4-1 수정 — 실시 구분 '전기' 찍고 저장 */
  await openMenu(page, '4-1')
  await page.getByRole('button', { name: /^수정$/ }).first().click()
  await page.waitForTimeout(500)
  const jeongi = page.locator('main [role="radiogroup"][aria-label="실시 구분"] button[data-pickv="전기"]').first()
  if (await jeongi.count()) {
    await jeongi.click()
    await page.waitForTimeout(300)
    const minutes = page.locator('main input[placeholder="30"]').first()
    if (await minutes.count()) {
      await minutes.fill('40')
    }
    await page.getByRole('button', { name: /저장/ }).first().click()
    await page.waitForTimeout(700)
    const checked = await page.locator('main [role="radiogroup"][aria-label="실시 구분"] button[data-pickv="전기"][aria-checked="true"]').count()
    const txt = await page.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '')
    ok(`${vname} 4-1 실시구분 저장`, checked > 0 && /전기 1회/.test(txt), `checked=${checked} 전기집계=${/전기 1회/.test(txt)}`)
  } else ok(`${vname} 4-1 실시 버튼`, false, 'not found')
  await page.screenshot({ path: `${OUT}/edit-4_1-${vname}.png` })

  /* 4-2 일정 창 */
  await openMenu(page, '4-2')
  await page.getByRole('button', { name: /^수정$/ }).first().click()
  await page.waitForTimeout(400)
  const add = page.getByRole('button', { name: /일정 추가/ }).first()
  if (await add.count()) {
    await add.click()
    await page.waitForTimeout(500)
    const dlg = page.getByText('치료 일정', { exact: true }).count()
    const o = await page.evaluate(() => ({ w: document.querySelector('main').scrollWidth, c: document.querySelector('main').clientWidth }))
    ok(`${vname} 4-2 일정 창`, (await dlg) > 0 && o.w <= o.c + 2, `open=${(await dlg) > 0}`)
    await page.screenshot({ path: `${OUT}/modal-4_2-${vname}.png` })
    await page.getByRole('button', { name: '취소' }).last().click()
    await page.waitForTimeout(400)
  } else ok(`${vname} 4-2 일정 추가`, false, 'button missing')
  await page.getByRole('button', { name: /취소/ }).first().click()

  /* 11-1 수정 모드 상세 */
  await openMenu(page, '11-1')
  await page.getByRole('button', { name: /^수정$/ }).first().click()
  await page.waitForTimeout(400)
  const detail = page.getByText('급여 산출', { exact: false }).first()
  if (await detail.count()) await detail.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/edit-11_1-${vname}.png` })
  ok(`${vname} 11-1 수정 모드`, (await page.getByText('수정 중', { exact: false }).count()) > 0)
  await page.getByRole('button', { name: /취소/ }).first().click()

  ok(`${vname} 콘솔 오류`, errors.length === 0, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

/* 권한 — 요양보호사(staff03) */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await login(page, 'staff03')
  const navText = await page.locator('nav:visible').first().innerText().catch(() => '')
  ok('요양보호사 11-1~5 메뉴 숨김', !/월별 급여대장/.test(navText) && !/급여계약 설정/.test(navText), navText.replace(/\s+/g, ' ').slice(0, 80))
  await openMenu(page, '11-6')
  const t2 = await page.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '')
  const pickCount = await page.locator('main [role="radiogroup"][aria-label="직원"]').count()
  ok('요양보호사 11-6 본인 명세서', /요양보호사1/.test(t2) && !/김병조 급여명세서/.test(t2) && pickCount === 0, t2.slice(0, 120))
  await page.screenshot({ path: `${OUT}/role-staff-11_6.png` })
  await ctx.close()
}

/* 권한 — 시설장(staff01): 11-1 조회만 */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await login(page, 'staff01')
  await openMenu(page, '11-1')
  const t = await page.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '')
  const disabled = await page.getByRole('button', { name: /^수정$/ }).first().isDisabled().catch(() => null)
  ok('시설장 11-1 조회·수정 잠금', /급여대장은 대표\(원장\)만 수정/.test(t) && disabled === true, `disabled=${disabled}`)
  await ctx.close()
}

console.log(`\n${pass} pass · ${fail} fail`)
await browser.close()
server.kill()
process.exit(fail ? 1 : 0)
