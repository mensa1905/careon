import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 입소일 경고 — 재사정/상태변화는 제외, 신규만 경고 (홈 건수 + 1-1-4 화면) */
const ROOT = process.env.ROOT ?? '/workspace/work/careon-114-sandbox/dist-114'
const PORT = 8167
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(ROOT, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch { res.writeHead(404); res.end('nf') }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}/careon/`
const KEY = 'areumdaun-care-v31'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
const errs = []
page.on('pageerror', (e) => errs.push(e.message))
const res = []
const ok = (n, c, x = '') => { const l = `${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`; res.push(l); console.log(l) }

await page.goto(BASE, { waitUntil: 'load' })
  await page.waitForSelector('input', { timeout: 20000 })
await page.waitForTimeout(700)
const inputs = page.locator('input')
await inputs.nth(0).fill('staff02')
await inputs.nth(1).fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click({ noWaitAfter: true, timeout: 20000 })
await page.waitForTimeout(1200)
const ack = page.getByRole('button', { name: /^확인$/ })
if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(600) }

const readHome = async () => {
  await page.waitForTimeout(800)
  const t = await page.locator('main').innerText()
  const m = t.match(/입소일 기준 날짜가 어긋난 기록 (\d+)건/)
  return m ? Number(m[1]) : 0
}
const base = await readHome()
ok('기준 홈 경고', true, `${base}건`)

const info = await page.evaluate((k) => {
  const s = JSON.parse(localStorage.getItem(k))
  const rid = Object.keys(s.assessments)[0]
  const r = s.residents.find((x) => x.id === rid)
  return { rid, admit: r.admitDate, rounds: s.assessments[rid].map((a) => ({ year: a.year, date: a.date, reason: a.reason })) }
}, KEY)
ok('검사 대상', Boolean(info?.rid), JSON.stringify(info))

const patchRound = async (reason, date) =>
  page.evaluate(({ k, reason, date }) => {
    const s = JSON.parse(localStorage.getItem(k))
    let n = 0
    for (const rid of Object.keys(s.assessments)) {
      const arr = s.assessments[rid]
      const idx = arr.findIndex((a) => a.year === 2026)
      const target = idx >= 0 ? arr[idx] : arr[0]
      target.reason = reason
      target.date = date
      n++
    }
    localStorage.setItem(k, JSON.stringify(s))
    return n
  }, { k: KEY, reason, date })

/* 재사정 + 입소일 이후 */
await patchRound('재사정', '2026-11-20')
await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(300)
await page.waitForTimeout(1200)
let n = await readHome()
ok('재사정 회차(입소일 이후) 홈 경고 제외', n === base, `${base} → ${n}`)

/* 상태변화 + 입소일 이후 */
await patchRound('상태변화', '2026-11-21')
await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(300)
await page.waitForTimeout(1200)
n = await readHome()
ok('상태변화 회차(입소일 이후) 홈 경고 제외', n === base, `${base} → ${n}`)

/* 신규 + 입소일 이후 → 경고 */
await patchRound('신규', '2026-11-22')
await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(300)
await page.waitForTimeout(1200)
n = await readHome()
ok('신규 회차(입소일 이후) 홈 경고 표시', n > base, `${base} → ${n}`)
await page.screenshot({ path: '/workspace/downloads/careon-home-new-warn.png' })

/* 1-1-4 화면: 같은 회차가 신규일 때 경고 */
const opener = page.locator('button[title="메뉴 열기"]').first()
if (await opener.count()) { await opener.click(); await page.waitForTimeout(400) }
const search = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
await search.fill('1-1-4')
await page.waitForTimeout(400)
await page.locator('button[title^="1-1-4 "]:visible').first().click()
await page.waitForTimeout(1000)
async function openEdit() {
  const btns = page.getByRole('button', { name: /^수정$/ })
  const n = await btns.count()
  for (let i = 0; i < n; i++) {
    const b = btns.nth(i)
    if (!(await b.isVisible())) continue
    await b.click()
    await page.waitForTimeout(800)
    if (await page.locator('main input[type="date"]').count()) return true
  }
  return false
}
ok('1-1-4 수정 모드 열림', await openEdit())
let t = await page.locator('main').innerText()
console.log('DBG-WARN', (t.match(/[^\n]*이후[^\n]*/g) ?? []).join(' / '))
const dbg = await page.evaluate(() => {
  const out = []
  document.querySelectorAll('main input[type="date"]').forEach((i) => {
    const lab = i.parentElement?.innerText?.slice(0, 40).replace(/\n/g, ' ')
    out.push({ v: i.value, lab })
  })
  const sec = [...document.querySelectorAll('main div')].find((d) => d.textContent?.includes('욕구사정 기본정보'))
  return { dates: out, base: sec ? sec.innerText.slice(0, 260).replace(/\n/g, ' | ') : '' }
})
console.log('DBG-DATES', JSON.stringify(dbg))
ok('1-1-4 [신규] 경고 표시', t.includes('이후입니다'))
await page.screenshot({ path: '/workspace/downloads/careon-114-new-warn.png' })

/* 재사정으로 바꾸면 사라짐 */
await patchRound('재사정', '2026-11-22')
await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(300)
await page.waitForTimeout(1400)
const opener2 = page.locator('button[title="메뉴 열기"]').first()
if (await opener2.count()) { await opener2.click(); await page.waitForTimeout(400) }
const s2 = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
await s2.fill('1-1-4')
await page.waitForTimeout(400)
await page.locator('button[title^="1-1-4 "]:visible').first().click()
await page.waitForTimeout(1000)
ok('1-1-4 재사정 수정 모드 열림', await openEdit())
t = await page.locator('main').innerText()
ok('1-1-4 [재사정] 경고 사라짐', !t.includes('이후입니다'))
ok('콘솔/페이지 오류 0', errs.length === 0, errs.slice(0, 3).join(' | '))

await browser.close()
server.close()
