import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import fs from 'node:fs'
const BASE = process.env.BASE ?? 'https://mensa1905.github.io/areumdaun-care/'
const items = JSON.parse(fs.readFileSync('/workspace/work/areumdaun-care/tmp/nav-items.json', 'utf8'))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)

const EMPTY = ['등록된 기록이 없습니다', '데이터가 없습니다', '기록이 없습니다', '작성된 내용이 없습니다', '아직 없습니다', '내용이 없습니다']
const results = []
let i = 0
for (const it of items) {
  i++
  const search = page.getByPlaceholder(/메뉴 검색/)
  await search.fill(it.label)
  await page.waitForTimeout(320)
  const btns = page.locator('nav button')
  const texts = await btns.allInnerTexts()
  const norm = (s) => s.replace(/\s+/g, ' ').trim()
  let idx = texts.findIndex((t) => norm(t).includes(it.label) && norm(t).startsWith(it.no))
  if (idx < 0) idx = texts.findIndex((t) => norm(t).includes(it.label))
  if (idx < 0) { results.push({ ...it, status: 'NOTFOUND' }); if (i % 20 === 0) console.log('...', i); continue }
  await btns.nth(idx).click()
  await page.waitForTimeout(450)
  await search.fill('').catch(() => {})
  await page.waitForTimeout(80)
  const main = await page.locator('main').innerText().catch(() => '')
  const rows = await page.locator('main tbody tr').count()
  const h1 = (await page.locator('main h1').first().textContent().catch(() => '')) ?? ''
  const hits = EMPTY.filter((e) => main.includes(e))
  const emptyish = main.replace(/\s+/g, ' ').trim().length < 300
  results.push({ ...it, h1: h1.trim(), len: main.length, rows, hits, emptyish })
  if (i % 20 === 0) console.log('...', i)
}
fs.writeFileSync('/workspace/work/areumdaun-care/tmp/audit-live.json', JSON.stringify({ results, errors }, null, 1))
for (const r of results) {
  if (r.status === 'NOTFOUND') { console.log('NOTFOUND', r.no, r.label); continue }
  if (r.emptyish || r.hits.length || r.rows === 0) console.log(`${r.no}\t${r.label}\tlen=${r.len}\trows=${r.rows}\thits=${r.hits.join(',')}`)
}
console.log('errors', errors.length)
await browser.close()
