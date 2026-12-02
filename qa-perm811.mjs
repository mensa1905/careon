import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const server = spawn('python3', ['-m', 'http.server', '8140', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const b = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
for (const [vname, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const p = await b.newPage({ viewport: vp, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: 2 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await p.goto('http://127.0.0.1:8140/', { waitUntil: 'networkidle' })
  await p.waitForTimeout(700)
  await p.getByLabel('아이디', { exact: true }).fill('staff02')
  await p.getByLabel('비밀번호').fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).first().click()
  await p.waitForTimeout(1000)
  const open = async (label) => {
    if (vname === 'mobile') {
      const bd = p.locator('div.fixed.inset-0.z-50').first()
      if (await bd.count()) { await bd.click({ position: { x: 370, y: 500 } }).catch(() => {}) ; await p.waitForTimeout(200) }
      await p.locator('button[title="메뉴 열기"]:visible').first().click()
      await p.waitForTimeout(300)
    }
    await p.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(label)
    await p.waitForTimeout(300)
    await p.locator('nav:visible button').filter({ hasText: label }).first().click()
    await p.waitForTimeout(700)
  }
  await open('8-11')
  const t = await p.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '')
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  console.log(`${vname} 8-11`, /급여관리/.test(t) && /급여명세서/.test(t) ? 'PASS 급여 권한 행' : 'FAIL 급여 권한 행', '넘침=', over, '오류=', errors.length)
  await p.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/pay/perm-8-11-${vname}.png` })
  await open('10-11')
  const e = await p.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '')
  const m = e.match(/(\d+)%/g)
  console.log(`${vname} 10-11`, m ? m.slice(0, 4).join(',') : 'no pct', '오류=', errors.length)
  await p.close()
}
await b.close()
server.kill()
