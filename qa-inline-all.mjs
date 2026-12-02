/* 전체 선택 항목 가로 버튼화 검증 — 로컬 docs/ 빌드를 8133에 띄워 화면 전수 확인
 * 사용: node qa-inline-all.mjs   (BASE=https://... 로 라이브 대상 실행)
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const server = LIVE ? null : spawn('python3', ['-m', 'http.server', '8133', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8133/'
const tag = LIVE ? 'live' : 'local'
const OUT = process.env.OUT ?? '/workspace/work/areumdaun-care/screenshots/inline-all'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} [${tag}] ${n}${x ? ' — ' + x : ''}`)
}
const only = process.env.ONLY ? process.env.ONLY.split(',') : null

const VIEWS = [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
]

for (const [vname, viewport] of VIEWS) {
  const ctx = await browser.newContext({ viewport, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: vname === 'mobile' ? 2 : 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(900)
  }
  const nav = () => page.locator('nav:visible').first()
  const menus = async () => {
    if (vname === 'mobile') {
      await page.locator('button[title="메뉴 열기"]:visible').first().click()
      await page.waitForTimeout(350)
    }
    /* 12개 대분류를 모두 펼쳐 하위 메뉴 제목을 모은다 */
    const groups = await nav().locator('> div > button[title]').evaluateAll((els) => els.map((e) => e.getAttribute('title')))
    for (const g of groups) {
      const btn = nav().locator(`> div > button[title="${g}"]`).first()
      if (!(await btn.count())) continue
      const chev = btn.locator('svg').first()
      const rot = await chev.evaluate((e) => getComputedStyle(e).transform).catch(() => 'none')
      let collapsed = false
      if (rot && rot !== 'none') {
        const m = rot.match(/matrix\(([^,]+),([^,]+)/)
        collapsed = !!m && Math.abs(Number(m[2])) > 0.1
      }
      if (collapsed) {
        await btn.click()
        await page.waitForTimeout(90)
      }
    }
    const titles = await nav().locator('button[title]').evaluateAll((els) => els.map((e) => e.getAttribute('title')))
    return [...new Set(titles.filter((t) => /^\d+-\d+\S* /.test(t ?? '')))]
  }
  const chevCollapsed = async (btn) => {
    const chev = btn.locator('svg').first()
    const rot = await chev.evaluate((e) => getComputedStyle(e).transform).catch(() => 'none')
    if (!rot || rot === 'none') return false
    const m = rot.match(/matrix\(([^,]+),([^,]+)/)
    return !!m && Math.abs(Number(m[2])) > 0.1
  }
  const open = async (title) => {
    if (vname === 'mobile') {
      let item = page.locator(`nav:visible button[title="${title}"]`)
      if (!(await item.count())) {
        const opener = page.locator('button[title="메뉴 열기"]:visible')
        if (await opener.count()) {
          await opener.first().click()
          await page.waitForTimeout(350)
        }
        const gnum = title.split('-')[0]
        const gbtn = page.locator(`nav:visible > div > button[title^="${gnum}."]`).first()
        if (await gbtn.count() && (await chevCollapsed(gbtn))) {
          await gbtn.click()
          await page.waitForTimeout(200)
        }
      }
      item = page.locator(`nav:visible button[title="${title}"]`)
    }
    await page.locator(`nav:visible button[title="${title}"]`).first().click()
    await page.waitForTimeout(450)
  }
  const all = await menus()
  let over = 0
  const rows = []
  for (const title of all) {
    if (only && !only.some((x) => title.startsWith(x))) continue
    await open(title)
    const r = await page.evaluate(() => ({
      d: document.documentElement.scrollWidth,
      w: window.innerWidth,
      picks: document.querySelectorAll('[data-pickv]').length,
      sels: document.querySelectorAll('select').length,
    }))
    if (r.d > r.w + 1) {
      over++
      console.log(`OVERFLOW [${tag}] ${title} ${r.d}/${r.w}`)
    }
    rows.push({ title, ...r })
  }
  ok(`${vname} 화면 넘침 0건 (${rows.length}개 화면)`, over === 0, `넘침 ${over}건`)
  const withSel = rows.filter((r) => r.sels > 0)
  console.log(`[${tag}] select 남은 화면: ${withSel.map((r) => `${r.title.slice(0, 22)}(${r.sels})`).join(' · ') || '없음'}`)
  console.log(`[${tag}] 가로 버튼 있는 화면: ${rows.filter((r) => r.picks > 0).length}개 · 총 버튼 ${rows.reduce((a, b) => a + b.picks, 0)}개`)
  ok(`${vname} 콘솔 오류 0건`, errors.length === 0, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

await browser.close()
if (server) server.kill()
console.log(`\n${tag} RESULT ${pass} pass / ${fail} fail`)
process.exit(fail ? 1 : 0)
