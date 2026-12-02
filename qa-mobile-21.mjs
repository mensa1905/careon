import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const TAG = process.argv[2] ?? 'before'
const W = Number(process.argv[3] ?? 390)
const OUT = '/workspace/work/areumdaun-care/screenshots'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
}
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0])
  if (p === '/' || p.endsWith('/')) p += 'index.html'
  const file = path.join(ROOT, p)
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
    res.writeHead(404)
    res.end('nf')
    return
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port
const BASE = `http://127.0.0.1:${port}/`

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({
  viewport: { width: W, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
})
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'load' })
await page.waitForTimeout(1200)

// 모바일: 메뉴 서랍 열고 2-1 검색
await page.getByTitle('메뉴 열기').click()
await page.waitForTimeout(400)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
await page.waitForTimeout(300)
await page.locator('nav button:visible').filter({ hasText: /^2\.1|^2-1/ }).first().click()
await page.waitForTimeout(800)

console.log('heading:', (await page.locator('h1').first().textContent())?.trim())
console.log('page overflow:', await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`))

const measure = () =>
  page.evaluate(() => {
    const t = document.querySelector('table')
    if (!t) return { err: 'no table' }
    const f = t.closest('fieldset')
    const ths = [...t.querySelectorAll('thead th')]
    const r = t.getBoundingClientRect()
    return {
      tableW: Math.round(r.width),
      tableSubpixel: +r.width.toFixed(1),
      tableMinW: getComputedStyle(t).minWidth,
      layout: getComputedStyle(t).tableLayout,
      scrollerW: f ? Math.round(f.clientWidth) : null,
      scrollerScrollW: f ? Math.round(f.scrollWidth) : null,
      visibleDays: Math.max(0, (f.clientWidth - ths[0].getBoundingClientRect().width - ths[1].getBoundingClientRect().width)),
      headerWidths: ths.map((th) => Math.round(th.getBoundingClientRect().width)),
      headerText: ths.map((th) => th.innerText.replace(/\s+/g, ' ').trim()),
      row1: [...t.querySelectorAll('tbody tr')[0].children].map((c) => Math.round(c.getBoundingClientRect().width)),
    }
  })

console.log(JSON.stringify(await measure(), null, 1))

await page.screenshot({ path: `${OUT}/${TAG}-mobile-21-${W}.png` })
await page.evaluate(() => document.querySelector('table').scrollIntoView({ block: 'start' }))
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}/${TAG}-mobile-21-${W}-table.png` })

await page.evaluate(() => {
  const f = document.querySelector('table').closest('fieldset')
  f.scrollLeft = f.scrollWidth
})
await page.waitForTimeout(400)
await page.screenshot({ path: `${OUT}/${TAG}-mobile-21-${W}-scrolled.png` })

await page.evaluate(() => {
  const f = document.querySelector('table').closest('fieldset')
  f.scrollLeft = 0
})

// 작성자 행
await page.evaluate(() => {
  const trs = [...document.querySelectorAll('table tbody tr')]
  const wr = trs.filter((tr) => tr.innerText.includes('작성자')).pop()
  wr?.scrollIntoView({ block: 'center' })
})
await page.waitForTimeout(400)
await page.screenshot({ path: `${OUT}/${TAG}-mobile-21-${W}-writer.png` })
await page.evaluate(() => {
  const trs = [...document.querySelectorAll('table tbody tr')]
  const wr = trs.filter((tr) => tr.innerText.includes('작성자')).pop()
  wr?.scrollIntoView({ block: 'center' })
  const f = document.querySelector('table').closest('fieldset')
  f.scrollLeft = f.scrollWidth
})
await page.waitForTimeout(400)
await page.screenshot({ path: `${OUT}/${TAG}-mobile-21-${W}-writer-scrolled.png` })

const editBtn = page.getByRole('button', { name: /^수정$|작성하기/ }).first()
if (await editBtn.count()) {
  await editBtn.click()
  await page.waitForTimeout(600)
  await page.evaluate(() => document.querySelector('table').scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/${TAG}-mobile-21-${W}-edit.png` })
} else {
  console.log('no edit button')
}

console.log('errors:', errors.length ? errors.slice(0, 5) : 'none')
await browser.close()
server.close()
