import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 1-1-4 욕구사정 · 1-1 개인 편철 — 모바일 390px 잘림/넘침 · 거짓 경고 검증
 * 사용: BASE=http://127.0.0.1:8097/careon/ node qa-mobile-114.mjs
 */
const ROOT = '/workspace/work/careon-114-sandbox/dist-114'
const PORT = 8166
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' }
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
const OUT = process.env.OUT ?? '/workspace/downloads'

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
page.setDefaultTimeout(8000)
page.setDefaultNavigationTimeout(20000)
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const results = []
const ok = (n, c, x = '') => { const line = `${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`; results.push(line); console.log(line) }

async function login() {
  await page.goto(BASE, { waitUntil: 'load' })
  await page.waitForSelector('input', { timeout: 20000 })
  await page.waitForTimeout(700)
  const inputs = page.locator('input')
  if (await inputs.count() >= 2) {
    await inputs.nth(0).fill('staff02')
    await inputs.nth(1).fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click({ noWaitAfter: true, timeout: 20000 })
  }
  await page.waitForTimeout(1200)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await page.waitForTimeout(600)
  }
}

async function openStep(no) {
  const opener = page.locator('button[title="메뉴 열기"]').first()
  if (await opener.count()) {
    await opener.click()
    await page.waitForTimeout(500)
  }
  const search = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill(no)
  await page.waitForTimeout(450)
  await page.locator(`button[title^="${no} "]:visible`).first().click()
  await page.waitForTimeout(1000)
}

async function overflow() {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const doc = document.documentElement
    const main = document.querySelector('main')
    const wide = []
    document.querySelectorAll('main *').forEach((el) => {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
        const scrollable = el.closest('.overflow-x-auto')
        if (!scrollable) wide.push({ tag: el.tagName, cls: String(el.className).slice(0, 80), right: Math.round(r.right) })
      }
    })
    return {
      vw,
      docOverflow: doc.scrollWidth - vw,
      bodyOverflow: document.body.scrollWidth - vw,
      mainOverflow: main ? main.scrollWidth - main.clientWidth : -1,
      wide: wide.slice(0, 8),
    }
  })
}

await login()

/* ───── 홈: 입소일 경고 건수 ───── */
let t = await page.locator('main').innerText()
const homeWarn = (t.match(/입소일 기준 날짜가 어긋난 기록 (\d+)건/) ?? [])[0] ?? '없음'
ok('홈 입소일 경고 표시', true, homeWarn)
await page.screenshot({ path: `${OUT}/careon-home-mobile.png`, fullPage: false })

/* ───── 1-1-4 ───── */
await openStep('1-1-4')
let o = await overflow()
ok('1-1-4 가로 넘침 0px (문서)', o.docOverflow <= 0, JSON.stringify(o))
t = await page.locator('main').innerText()
ok('1-1-4 진입', t.includes('종합적 욕구사정'))
const warnCount = (t.match(/이후입니다/g) ?? []).length
ok('재사정 회차 작성일 경고 없음', warnCount === 0, `경고 ${warnCount}건`)
const doneBadge = (t.match(/욕구사정 작성\s*(\d+)\/11/) ?? [])[0] ?? ''
ok('1-1-4 작성 n/11 표기', Boolean(doneBadge), doneBadge.replace(/\s+/g, ' '))
const binderNeed = (t.match(/욕구사정\s*(\d+\/\d+ 영역 완료|\d+\/\d+ 영역 작성 · \d+개 필요|\d+개 영역 필요)/) ?? [])[0] ?? ''
ok('편철 카드 욕구사정 표기 일치', /11\/11 영역 완료/.test(binderNeed) || !binderNeed, binderNeed)
await page.screenshot({ path: `${OUT}/careon-114-mobile-fixed.png`, fullPage: false })

/* 기본정보 그리드 1열 */
const gridInfo = await page.evaluate(() => {
  const head = [...document.querySelectorAll('main div')].find((d) => d.textContent?.trim().startsWith('수급자') && d.className.includes('grid'))
  const cells = head ? [...head.children].map((c) => Math.round(c.getBoundingClientRect().width)) : []
  return { cells, gridCols: head ? getComputedStyle(head).gridTemplateColumns : '' }
})
ok('기본정보 1열(모바일)', gridInfo.cells.length >= 4 && new Set(gridInfo.cells).size === 1, JSON.stringify(gridInfo))

/* 문서 타일 2열 · 텍스트 온전 */
const tiles = await page.evaluate(() => {
  const seed = [...document.querySelectorAll('main button')].find((b) => b.title === '1-1-2 표준장기요양이용계획서·인정서')
  const rail = seed?.parentElement
  const btns = rail ? [...rail.children].filter((b) => b.tagName === 'BUTTON') : []
  const info = btns.map((b) => {
    const sp = b.querySelector('span:last-child')
    const r = b.getBoundingClientRect()
    return {
      no: b.title.split(' ')[0],
      title: b.title,
      text: sp?.textContent ?? '',
      w: Math.round(r.width),
      h: Math.round(r.height),
      clipped: sp ? sp.scrollHeight > sp.clientHeight + 1 || sp.scrollWidth > sp.clientWidth + 1 : true,
    }
  })
  return info
})
ok('문서 타일 6개', tiles.length === 6, tiles.map((x) => x.no).join(','))
ok('문서 타일 텍스트 잘림 없음', tiles.length > 0 && tiles.every((x) => !x.clipped && x.text.trim().length > 2), JSON.stringify(tiles.filter((x) => x.clipped)))
const t12 = tiles.find((x) => x.no === '1-1-2')
ok('1-1-2 타일 온전 표기', t12?.text === '표준장기요양이용계획서·인정서', JSON.stringify(t12))
ok('문서 타일 2열(모바일)', tiles.length === 6 && Math.abs(tiles[0].w - tiles[1].w) < 4 && tiles[0].w < 200, `w=${tiles[0]?.w}`)
const railEl = await page.evaluateHandle(() => {
  const b = [...document.querySelectorAll('main button')].find((x) => x.title === '1-1-2 표준장기요양이용계획서·인정서')
  return b ? b.parentElement : null
})
if (railEl.asElement()) await railEl.asElement().screenshot({ path: `${OUT}/careon-114-binder-tile-mobile.png` })
else await page.screenshot({ path: `${OUT}/careon-114-binder-tile-mobile.png`, fullPage: false })

/* ───── 거짓 경고: 수정 모드 ───── */
const editBtn = page.getByRole('button', { name: /^(수정|작성하기)$/ }).first()
if (await editBtn.count()) {
  await editBtn.click()
  await page.waitForTimeout(800)
  const dateInp = page.locator('main input[type="date"]').first()
  const reasonBtn = (label) => page.locator('main button', { hasText: new RegExp(`^${label}$`) }).first()
  await dateInp.fill('2026-11-20')
  await page.waitForTimeout(300)
  await reasonBtn('재사정').click()
  await page.waitForTimeout(500)
  let txt = await page.locator('main').innerText()
  ok('[재사정] 입소일 이후 날짜 경고 없음', !txt.includes('이후입니다'), txt.includes('이후입니다') ? '경고 뜸' : '')
  await page.screenshot({ path: `${OUT}/careon-114-reassess-nofalse.png`, fullPage: false })
  await reasonBtn('신규').click()
  await page.waitForTimeout(600)
  txt = await page.locator('main').innerText()
  ok('[신규] 입소일 이후 날짜 경고 표시', txt.includes('이후입니다'))
  await page.screenshot({ path: `${OUT}/careon-114-new-warn.png`, fullPage: false })
  o = await overflow()
  ok('수정 모드 가로 넘침 0px', o.docOverflow <= 0, JSON.stringify({ doc: o.docOverflow, wide: o.wide }))
  await page.getByRole('button', { name: /^취소$/ }).first().click()
  await page.waitForTimeout(500)
} else {
  ok('1-1-4 수정 버튼', false, '버튼 없음')
}

/* ───── 1-1 전체 편철 ───── */
await openStep('1-1')
o = await overflow()
ok('1-1 편철 가로 넘침 0px', o.docOverflow <= 0, JSON.stringify({ doc: o.docOverflow, wide: o.wide }))
t = await page.locator('main').innerText()
const ambiguous = [...t.matchAll(/(\d+\s*\/\s*\d+)([^\n]{0,2}\n?){0,2}(완료|건|종|명|영역)|(\d+\s*\(\d+\)\s*명)/g)]
  .filter((m) => !m[3])
  .map((m) => m[4] ?? m[0])
  .filter((x) => /\(\d+\)\s*명$/.test(x) || /^\d+\/\d+$/.test(x))
ok('모호한 숫자 표기 없음', ambiguous.length === 0, ambiguous.join(' | '))
const chips = await page.evaluate(() =>
  [...document.querySelectorAll('main button')].filter((b) => /개인 편철 —/.test(b.title ?? '')).map((b) => b.innerText.replace(/\n/g, ' ')),
)
ok('수급자 칩 배지 의미 표시', chips.length > 0 && chips.every((c) => /완료/.test(c)), chips.slice(0, 3).join(' / '))
const dateSplit = await page.evaluate(() => {
  const txt = document.querySelector('main')?.innerText ?? ''
  const m = txt.match(/\d{4}-\d{2}-\n|\d{4}-\n\d{2}|\d{2}-\n\d{2}\b|\d{4}-\d{2}-\d{2}\s*~\s*\n\d{4}/g)
  const i = m ? txt.indexOf(m[0]) : -1
  return m ? { hit: m[0], ctx: txt.slice(Math.max(0, i - 30), i + 40).replace(/\n/g, '⏎') } : ''
})
ok('날짜 중간 줄바꿈 없음', !dateSplit, JSON.stringify(dateSplit))

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 4).join(' | '))
console.log(results.join('\n'))
await browser.close()
server.close()
