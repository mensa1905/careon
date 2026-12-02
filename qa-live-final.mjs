import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const OUT = '/workspace/work/areumdaun-care/screenshots/binder-v2/live'
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

async function login(ctxOpts) {
  const p = await (await br.newContext(ctxOpts)).newPage()
  const errors = []
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await p.goto('https://mensa1905.github.io/careon/', { waitUntil: 'networkidle' })
  await p.getByLabel('아이디', { exact: true }).fill('staff02')
  await p.getByLabel('비밀번호').fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).first().click()
  await p.waitForTimeout(1100)
  return { p, errors }
}
const goMenu = async (p, no) => {
  const s = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await s.fill(no); await p.waitForTimeout(350)
  await p.locator(`aside nav button[title^="${no} "]`).first().click()
  await p.waitForTimeout(900); await s.fill('')
}
const overflow = (p) =>
  p.evaluate(() => ({
    doc: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    main: (() => {
      const m = document.querySelector('main')
      return m ? Math.max(0, m.scrollWidth - m.clientWidth) : 0
    })(),
  }))

/* ── 데스크톱: 1-1-2 · 1-1-3 · 2-1 ── */
{
  const { p, errors } = await login({ viewport: { width: 1440, height: 1150 }, locale: 'ko-KR' })
  await goMenu(p, '1-1-2')
  await p.screenshot({ path: `${OUT}/29-cert-panel.png` })
  await goMenu(p, '1-1-3')
  await p.screenshot({ path: `${OUT}/30-privacy-real.png` })
  await goMenu(p, '1-1-1')
  await p.locator('summary', { hasText: '약관 전문 보기' }).first().click()
  await p.waitForTimeout(600)
  await p.screenshot({ path: `${OUT}/31-contract-terms.png` })
  await goMenu(p, '1-7')
  await p.getByRole('button', { name: /관절 · 욕창 호전현황/ }).first().click()
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/32-recovery-tab.png` })
  const o = await overflow(p)
  ok('데스크톱 가로 넘침 0', o.doc === 0 && o.main === 0, JSON.stringify(o))
  ok('데스크톱 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
  await p.locator('aside nav button', { hasText: '수급자관리' }).first().click()
  await p.waitForTimeout(600)
  await p.screenshot({ path: `${OUT}/28-menu-merged.png` })
  await p.context().close()
}

/* ── 모바일 390: 1-1-3 · 2-1 목욕 ── */
{
  const { p, errors } = await login({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'ko-KR' })
  await p.locator('header button, button[aria-label*="메뉴"]').first().click().catch(() => {})
  await p.waitForTimeout(500)
  const search = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill('1-1-3'); await p.waitForTimeout(400)
  await p.locator('aside nav button[title^="1-1-3 "]').first().click()
  await p.waitForTimeout(900)
  let o = await overflow(p)
  ok('모바일 1-1-3 넘침 0', o.doc === 0, JSON.stringify(o))
  await p.screenshot({ path: `${OUT}/33-mobile-pledges.png` })
  await p.locator('button[aria-label*="메뉴"], header button').first().click().catch(() => {})
  await p.waitForTimeout(500)
  await p.locator('aside input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
  await p.waitForTimeout(400)
  await p.locator('aside nav button[title^="2-1 "]').first().click()
  await p.waitForTimeout(1000)
  o = await overflow(p)
  ok('모바일 2-1 넘침 0', o.doc === 0, JSON.stringify(o))
  await p.getByText('목욕 기록', { exact: true }).first().scrollIntoViewIfNeeded().catch(() => {})
  await p.waitForTimeout(500)
  await p.screenshot({ path: `${OUT}/34-mobile-bath.png` })
  ok('모바일 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
  await p.context().close()
}

console.log(out.join('\n'))
await br.close()
