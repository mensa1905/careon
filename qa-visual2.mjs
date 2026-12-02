import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const server = spawn('python3', ['-m', 'http.server', '8141', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const b = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const OUT = '/workspace/work/areumdaun-care/screenshots/pay'
for (const [vname, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const p = await b.newPage({ viewport: vp, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: 2 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await p.goto('http://127.0.0.1:8141/', { waitUntil: 'networkidle' })
  await p.waitForTimeout(700)
  await p.getByLabel('아이디', { exact: true }).fill('staff02')
  await p.getByLabel('비밀번호').fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).first().click()
  await p.waitForTimeout(1000)
  const open = async (label) => {
    if (vname === 'mobile') {
      const bd = p.locator('div.fixed.inset-0.z-50').first()
      if (await bd.count()) { await bd.click({ position: { x: 370, y: 500 } }).catch(() => {}); await p.waitForTimeout(200) }
      await p.locator('button[title="메뉴 열기"]:visible').first().click()
      await p.waitForTimeout(300)
    }
    await p.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(label)
    await p.waitForTimeout(300)
    await p.locator('nav:visible button').filter({ hasText: label }).first().click()
    await p.waitForTimeout(700)
  }
  /* 4-1 월간 */
  await open('4-1')
  await p.getByRole('radio', { name: '월간' }).first().click()
  await p.waitForTimeout(500)
  const r = await p.evaluate(() => {
    const m = document.querySelector('main')
    return { rows: m.querySelectorAll('tbody tr').length, w: m.scrollWidth, c: m.clientWidth }
  })
  console.log(`${vname} 4-1 월간 rows=${r.rows} 넘침=${r.w > r.c + 2} 오류=${errors.length}`)
  await p.screenshot({ path: `${OUT}/monthly-4_1-${vname}.png` })

  /* 1-4 폼 첫 줄(상담일시) */
  await open('1-4')
  await p.getByRole('button', { name: /^수정$/ }).first().click()
  await p.waitForTimeout(500)
  await p.getByText('상담일시').first().scrollIntoViewIfNeeded()
  await p.waitForTimeout(300)
  const o = await p.evaluate(() => {
    const f = document.querySelector('main fieldset')
    const rows = Array.from(f?.querySelectorAll('input') ?? []).slice(0, 3).map((i) => i.getBoundingClientRect().width)
    return { w: f.scrollWidth, c: f.clientWidth, rows }
  })
  console.log(`${vname} 1-4 head widths=${o.rows.map((x) => Math.round(x)).join(',')} form=${o.w}/${o.c}`)
  await p.screenshot({ path: `${OUT}/head-1_4-${vname}.png`, clip: undefined })
  await p.close()
}
await b.close()
server.kill()
