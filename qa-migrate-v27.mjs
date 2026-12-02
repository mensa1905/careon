import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const PORT = 8167
const BASE = `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch {
    res.writeHead(404)
    res.end('nf')
  }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1200)

/* 현재 v27 저장본을 v26 저장본으로 되돌려 놓고 표식을 심는다 — 예전 사용자 브라우저와 같은 조건 */
const res = await page.evaluate(() => {
  const cur = JSON.parse(localStorage.getItem('areumdaun-care-v27') || 'null')
  if (!cur) return 'no-v27'
  cur.v = 26
  cur.records = cur.records || {}
  cur.records['nurse-visit'] = [
    { id: 'mig-check', rid: '어2', values: { date: '2026-12-02', kind: '촉탁', hospital: '마이그레이션병원', reason: '이전 저장본 확인', author: '직2' } },
  ]
  /* 예전 권한표처럼 되돌린다(요양보호사가 간호 메뉴까지 보던 상태) */
  if (cur.permMatrix) cur.permMatrix['nurse'] = { ...(cur.permMatrix['nurse'] || {}), 요양보호사: { view: true, write: false, editOwn: false, editAny: false, del: false, sign: false } }
  localStorage.setItem('areumdaun-care-v26', JSON.stringify(cur))
  localStorage.removeItem('areumdaun-care-v27')
  return 'ok'
})
console.log('준비:', res)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const v = await page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v27') || '{}').v)
console.log('올라간 버전:', v)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('3-5')
await page.waitForTimeout(250)
await page.locator('nav button:visible').filter({ hasText: '간호 및 의료서비스' }).first().click()
await page.waitForTimeout(600)
const t = await page.locator('main').innerText()
console.log('표식 유지:', t.includes('마이그레이션병원'))
const plan = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v27') || '{}')
  return { events: s.annualPlan?.events?.length ?? 0, care: s.permMatrix?.nurse?.요양보호사?.view, nurseFiles: typeof s.nurseFiles, planDocs: typeof s.planDocs }
})
console.log('마이그레이션 결과:', JSON.stringify(plan))
console.log('오류:', errors.length ? errors.join(' | ') : '0건')
await browser.close()
server.close()
