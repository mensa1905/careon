import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 케어온 회원사 상단·좌측 다크 셸 — 데스크톱·모바일 검증 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8191
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(ROOT, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch {
    res.writeHead(404)
    res.end('nf')
  }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${PORT}/careon/`

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const out = []
const ok = (n, c, x = '') => { const l = `${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`; out.push(l); console.log(l) }

/* 페이지 안에서 실제 픽셀 대비를 계산한다 — 반투명 배경은 조상 위에 합성(composite)해서 구한다 */
const CONTRAST = function (root) {
  const parse = (s) => { const m = s.match(/[\d.]+/g) ?? []; return [Number(m[0] ?? 0), Number(m[1] ?? 0), Number(m[2] ?? 0), m[3] === undefined ? 1 : Number(m[3])] }
  const over = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1)
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) }
  const bgOf = (el) => {
    const stack = []
    let p = el
    while (p && p !== document.documentElement) { const c = parse(getComputedStyle(p).backgroundColor); if (c[3] > 0) stack.push(c); p = p.parentElement }
    stack.push([255, 255, 255, 1])
    let c = stack[stack.length - 1]
    for (let i = stack.length - 2; i >= 0; i--) c = over(stack[i], c)
    return c
  }
  const ratio = (a, b) => { const L1 = lum(a), L2 = lum(b); const hi = Math.max(L1, L2), lo = Math.min(L1, L2); return +((hi + 0.05) / (lo + 0.05)).toFixed(2) }
  const el = document.querySelector(root)
  if (!el) return null
  const res = []
  el.querySelectorAll('button, span, select, input, div, a').forEach((n) => {
    if (n.tagName === 'BUTTON' && n.querySelector('button')) return
    const own = [...n.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join('').trim()
    const txt = own || (n.tagName === 'INPUT' ? n.getAttribute('placeholder') ?? '' : '')
    if (!txt) return
    const cs = getComputedStyle(n)
    if (cs.visibility === 'hidden' || cs.display === 'none' || n.getBoundingClientRect().width === 0) return
    const fg = parse(cs.color)
    const bg = bgOf(n)
    const fgc = fg[3] < 1 ? over(fg, bg) : fg
    res.push({ t: txt.slice(0, 20), r: ratio(fgc, bg), fs: cs.fontSize, fg: cs.color })
  })
  return res
}

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(25000)
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff01')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1500)
const ack = page.getByRole('button', { name: /^확인$/ })
if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(500) }

ok('로그인 후 셸', await page.locator('header').first().isVisible())

const colors = await page.evaluate(`(() => {
  const h = document.querySelector('header');
  const a = document.querySelector('aside');
  return { header: h ? getComputedStyle(h).backgroundColor : null, aside: a ? getComputedStyle(a).backgroundColor : null, headerText: h ? getComputedStyle(h).color : null }
})()`)
ok('상단 헤더 bg-hq-900', colors.header === 'rgb(13, 32, 41)', colors.header)
ok('좌측 사이드바 bg-hq-800', colors.aside === 'rgb(23, 50, 61)', colors.aside)
ok('헤더 글자 흰색', colors.headerText === 'rgb(255, 255, 255)', colors.headerText)

const overflow = await page.evaluate(`(() => ({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, body: document.body.scrollWidth - document.body.clientWidth, header: (() => { const h = document.querySelector('header'); return h ? h.scrollWidth - h.clientWidth : 0 })() }))()`)
ok('가로 넘침 0', overflow.doc <= 0 && overflow.body <= 0 && overflow.header <= 0, JSON.stringify(overflow))

const headerNums = await page.evaluate(CONTRAST, 'header')
const badHeader = headerNums.filter((r) => r.r < 3)
ok('헤더 글자 대비 3:1 이상', badHeader.length === 0, badHeader.map((b) => `${b.t}=${b.r}`).join(' / ') || `${headerNums.length}개 확인 (최저 ${Math.min(...headerNums.map((x) => x.r))})`)

const sideNums = await page.evaluate(CONTRAST, 'aside')
const badSide = sideNums.filter((r) => r.r < 3)
ok('사이드바 글자 대비 3:1 이상', badSide.length === 0, badSide.map((b) => `${b.t}=${b.r}`).join(' / ') || `${sideNums.length}개 확인 (최저 ${Math.min(...sideNums.map((x) => x.r))})`)

await page.screenshot({ path: '/workspace/downloads/careon-dark-shell-desktop.png' })

/* 하위 메뉴 2-1 선택 상태 */
const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await search.fill('2-1')
await page.waitForTimeout(400)
await page.locator('aside nav button:visible').filter({ hasText: '요양급여제공' }).first().click()
await page.waitForTimeout(1000)
await search.fill('')
await page.waitForTimeout(400)
const active = await page.evaluate(`(() => {
  const el = document.querySelector('aside [data-active="1"]')
  if (!el) return null
  const cs = getComputedStyle(el)
  return { label: el.innerText.trim().split('\\n')[0], bg: cs.backgroundColor, color: cs.color }
})()`)
ok('좌측 활성 메뉴 하이라이트', !!active && active.bg === 'rgba(255, 255, 255, 0.1)', JSON.stringify(active))
await page.screenshot({ path: '/workspace/downloads/careon-dark-shell-desktop-menu.png' })

/* 기관 전환 드롭다운(팝오버) 확인 */
const orgBtn = page.locator('header [data-org-switch="1"]')
if (await orgBtn.count()) {
  await orgBtn.first().click()
  await page.waitForTimeout(600)
  const pop = await page.evaluate(`(() => {
    const el = document.querySelector('[role="listbox"]')
    if (!el) return null
    const cs = getComputedStyle(el)
    return { bg: cs.backgroundColor, color: getComputedStyle(el).color, h: Math.round(el.getBoundingClientRect().height), opts: el.querySelectorAll('[role="option"]').length }
  })()`)
  ok('기관 전환 팝오버 흰 배경', !!pop && pop.bg === 'rgb(255, 255, 255)', JSON.stringify(pop))
  await page.screenshot({ path: '/workspace/downloads/careon-dark-shell-desktop-org.png' })
  await page.keyboard.press('Escape')
  await page.mouse.click(700, 520)
  await page.waitForTimeout(300)
} else ok('기관 전환 버튼', false, '없음')

/* 저장본 관리 다이얼로그가 헤더 위에서 정상인지 */
await page.locator('header button[title*="저장본 관리"]').first().click()
await page.waitForTimeout(500)
const dlg = await page.locator('[role="dialog"], .fixed.z-50').first().isVisible().catch(() => false)
ok('저장본 관리 다이얼로그 열림', dlg)
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

/* 본사(#hq) 입구 유지 */
const hq = await ctx.newPage()
await hq.goto(BASE + '#hq', { waitUntil: 'networkidle' })
await hq.waitForTimeout(1000)
const hqVisible = await hq.getByText(/본사/).first().isVisible().catch(() => false)
ok('#hq 본사 입구 유지', hqVisible)
await hq.screenshot({ path: '/workspace/downloads/careon-dark-shell-hq.png' })
await hq.close()

/* 모바일 390×844 */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const mp = await mctx.newPage()
mp.setDefaultTimeout(25000)
mp.on('console', (m) => { if (m.type() === 'error') errors.push('MOBILE ' + m.text()) })
mp.on('pageerror', (e) => errors.push('MOBILE PAGEERROR ' + e.message))
await mp.goto(BASE, { waitUntil: 'networkidle' })
await mp.getByLabel('아이디', { exact: true }).fill('staff01')
await mp.getByLabel('비밀번호').fill('0000')
await mp.getByRole('button', { name: /^로그인$/ }).first().click()
await mp.waitForTimeout(1500)
const mack = mp.getByRole('button', { name: /^확인$/ })
if (await mack.count()) { await mack.first().click(); await mp.waitForTimeout(400) }
const mOver = await mp.evaluate(`(() => ({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, body: document.body.scrollWidth - document.body.clientWidth, header: (() => { const h = document.querySelector('header'); return h ? h.scrollWidth - h.clientWidth : 0 })() }))()`)
ok('모바일 가로 넘침 0', mOver.doc <= 0 && mOver.body <= 0 && mOver.header <= 0, JSON.stringify(mOver))
const mHead = await mp.evaluate(CONTRAST, 'header')
const mBad = mHead.filter((r) => r.r < 3)
ok('모바일 헤더 글자 대비 3:1 이상', mBad.length === 0, mBad.map((b) => `${b.t}=${b.r}`).join(' / ') || `${mHead.length}개 확인`)
await mp.screenshot({ path: '/workspace/downloads/careon-dark-shell-mobile.png' })

/* 모바일 메뉴 드로어 */
await mp.locator('header button[title="메뉴 열기"]').first().click()
await mp.waitForTimeout(800)
const drawer = await mp.evaluate(`(() => {
  const d = document.querySelector('.fixed.inset-0.z-50 aside')
  if (!d) return null
  const cs = getComputedStyle(d)
  return { bg: cs.backgroundColor, w: Math.round(d.getBoundingClientRect().width) }
})()`)
ok('모바일 메뉴 드로어 다크', !!drawer && drawer.bg === 'rgb(23, 50, 61)', JSON.stringify(drawer))
const dNums = await mp.evaluate(CONTRAST, '.fixed.inset-0.z-50 aside')
const dBad = (dNums ?? []).filter((r) => r.r < 3)
ok('모바일 드로어 글자 대비 3:1 이상', dBad.length === 0, dBad.map((b) => `${b.t}=${b.r}`).join(' / ') || `${(dNums ?? []).length}개 확인`)
await mp.screenshot({ path: '/workspace/downloads/careon-dark-shell-mobile-drawer.png' })

/* 모바일에서 하위 메뉴 선택 후 드로어 닫힘 확인 */
await mp.locator('.fixed.inset-0.z-50 aside input[placeholder*="메뉴 검색"]').fill('3-1')
await mp.waitForTimeout(400)
await mp.locator('.fixed.inset-0.z-50 aside nav button:visible').filter({ hasText: '간호급여제공' }).first().click()
await mp.waitForTimeout(900)
const closed = await mp.locator('.fixed.inset-0.z-50').count()
ok('메뉴 선택 뒤 드로어 닫힘', closed === 0)

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 4).join(' | '))
console.log('\n' + out.join('\n'))
await browser.close()
server.close()
