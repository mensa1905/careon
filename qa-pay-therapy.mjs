/* 4-1·4-2·11-1~6·1-7·1-4 로컬 검증 — 1440 / 390 가로 넘침·콘솔 오류·동작 확인 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const server = spawn('python3', ['-m', 'http.server', '8134', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const BASE = 'http://127.0.0.1:8134/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const LABELS = ['4-1', '4-2', '11-1', '11-2', '11-3', '11-4', '11-5', '11-6', '1-7', '1-4']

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
  const idInput = page.getByLabel('아이디', { exact: true })
  if (await idInput.count()) {
    await idInput.fill('staff02')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1100)
  }
  for (const label of LABELS) {
    if (vname === 'mobile') {
      const m = page.locator('button[title="메뉴 열기"]:visible')
      if (await m.count()) {
        await m.first().click()
        await page.waitForTimeout(250)
      }
    }
    const s = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
    await s.fill(label)
    await page.waitForTimeout(320)
    const btns = page.locator('nav:visible button')
    const texts = await btns.allInnerTexts()
    const i = texts.findIndex((x) => x.replace(/\s+/g, ' ').includes(label))
    if (i < 0) {
      ok(`${vname} ${label} 메뉴`, false, 'not found')
      continue
    }
    await btns.nth(i).click()
    await page.waitForTimeout(700)
    const info = await page.evaluate(() => {
      const m = document.querySelector('main')
      const el = m?.querySelector('div')
      return {
        h1: document.querySelector('main h1')?.innerText ?? '',
        mainW: m ? m.scrollWidth : 0,
        mainC: m ? m.clientWidth : 0,
        docW: document.documentElement.scrollWidth,
        winW: window.innerWidth,
        rows: document.querySelectorAll('main tbody tr').length,
        text: (m?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 120),
        el: !!el,
      }
    })
    const overflow = info.mainW > info.mainC + 2 || info.docW > info.winW + 2
    ok(`${vname} ${label}}`, info.h1.length > 0 && !overflow, `h1=${info.h1} rows=${info.rows} overflow=${overflow} (main ${info.mainW}/${info.mainC}, doc ${info.docW}/${info.winW})`)
    if (label === '1-7') {
      const tab = page.getByRole('button', { name: /입소 전 건강검진/ }).first()
      if (await tab.count()) {
        await tab.click()
        await page.waitForTimeout(500)
        const t = await page.evaluate(() => (document.querySelector('main')?.innerText ?? '').replace(/\s+/g, ' '))
        ok(`${vname} 1-7 둘째 탭`, /인권보호지침/.test(t) && /검진 결과|건강검진일/.test(t), t.slice(0, 80))
        const o2 = await page.evaluate(() => {
          const m = document.querySelector('main')
          return { w: m.scrollWidth, c: m.clientWidth }
        })
        ok(`${vname} 1-7 둘째 탭 넘침`, o2.w <= o2.c + 2, `${o2.w}/${o2.c}`)
      } else ok(`${vname} 1-7 둘째 탭`, false, 'tab not found')
    }
    await page.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/pay/${vname}-${label.replace(/[^0-9a-zA-Z가-힣]+/g, '_')}.png`, fullPage: false })
  }

  /* 11-1 수정 → 지급 조정 저장 */
  if (vname === 'mobile') {
    const m = page.locator('button[title="메뉴 열기"]:visible')
    if (await m.count()) {
      await m.first().click()
      await page.waitForTimeout(300)
    }
  }
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('11-1')
  await page.waitForTimeout(250)
  const b = page.locator('nav:visible button').filter({ hasText: '11-1' }).first()
  await b.click()
  await page.waitForTimeout(600)
  const before = await page.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '')
  const editBtn = page.getByRole('button', { name: /^수정$/ }).first()
  if (await editBtn.count()) {
    await editBtn.click()
    await page.waitForTimeout(400)
    const money = page.locator('main input[placeholder="0"]').first()
    if (await money.count()) {
      await money.fill('100000')
      await page.waitForTimeout(300)
      const saveBtn = page.getByRole('button', { name: /저장/ }).first()
      await saveBtn.click()
      await page.waitForTimeout(600)
      const after = await page.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '')
      ok(`${vname} 11-1 조정 저장`, after.includes('100,000') || after !== before, `changed=${after !== before}`)
    } else ok(`${vname} 11-1 조정 입력칸`, false, 'no input')
  } else ok(`${vname} 11-1 수정 버튼`, false, 'no 수정')

  ok(`${vname} 콘솔 오류`, errors.length === 0, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

console.log(`\n${pass} pass · ${fail} fail`)
await browser.close()
server.kill()
process.exit(fail ? 1 : 0)
