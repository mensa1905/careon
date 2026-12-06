import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const errors = []
const ok = (n, c, x = '') => { out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); console.log(out[out.length - 1]) }

const sessionOf = (page) => page.evaluate(() => {
  const key = 'areumdaun-care-v33'
  const raw = localStorage.getItem(key)
  if (!raw) return null
  try { return JSON.parse(raw)?.session ?? null } catch { return null }
})

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const login = page.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01'); await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click(); await page.waitForTimeout(2200)
    const ack = page.getByRole('button', { name: /^확인$/ }); if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(400) }
  }
}

for (const w of [390, 360]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(25000)
  page.on('pageerror', (e) => errors.push(e.message))
  await login(page)
  await page.waitForTimeout(500)
  const g = await page.evaluate(() => { const h = document.querySelector('header'); return { sw: h.scrollWidth, cw: h.clientWidth, dw: document.documentElement.scrollWidth, cw2: document.documentElement.clientWidth } })
  ok(`LIVE ${w}px: 헤더·문서 가로 넘침 없음`, g.sw <= g.cw + 1 && g.dw <= g.cw2 + 2, JSON.stringify(g))
  const trig = page.locator('[data-staff-picker="1"]')
  ok(`LIVE ${w}px: 직원 배지 보임`, await trig.isVisible())
  await trig.click(); await page.waitForTimeout(500)
  const sheet = page.getByRole('dialog', { name: '직원 전환' })
  ok(`LIVE ${w}px: 직원 목록 열림(7명)`, (await sheet.isVisible()) && (await page.locator('[data-staff-option]').count()) === 7)
  if (w === 390) await page.screenshot({ path: '/workspace/downloads/careon-mobile-staff-picker.png' })
  if (w === 390) {
    await page.locator('[data-staff-option="직6"]').click(); await page.waitForTimeout(900)
    const s = await sessionOf(page)
    ok('LIVE 390px: 최은정(요양보호사)으로 전환', s?.userId === '직6', JSON.stringify(s))
    ok('LIVE 390px: 전환 안내 표시', (await page.getByText(/계정으로 전환했습니다/).count()) >= 1)
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200)
    const s2 = await sessionOf(page)
    ok('LIVE 390px: 새로고침해도 최은정 유지', s2?.userId === '직6', JSON.stringify(s2?.userId))
    await trig.click(); await page.waitForTimeout(400)
    ok('LIVE 390px: 시트에 접속 중 최은정', (await page.locator('[data-staff-option="직6"]').getAttribute('aria-current')) === 'true')
    await page.screenshot({ path: '/workspace/downloads/careon-mobile-staff-picker-live.png' })
    /* 원래 계정(김병조)으로 되돌린다 */
    await page.locator('[data-staff-option="직1"]').click(); await page.waitForTimeout(700)
    ok('LIVE 390px: 김병조로 복귀', (await sessionOf(page))?.userId === '직1')
  } else {
    await page.getByRole('button', { name: '닫기' }).click(); await page.waitForTimeout(300)
  }
  await ctx.close()
}
ok('콘솔 오류 없음', errors.length === 0, errors.join(' | '))
console.log(`\n${out.filter((l) => l.startsWith('PASS')).length}/${out.length} PASS`)
await browser.close()
