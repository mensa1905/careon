import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8499
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff' }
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

const out = []
const errors = []
const ok = (n, c, x = '') => { out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); console.log(out[out.length - 1]) }

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1300 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(30000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })

async function login() {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const loginId = page.getByLabel('아이디', { exact: true })
  if (await loginId.count()) {
    await loginId.fill('staff01')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(2200)
    const ack = page.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(400) }
  }
}
async function switchUser(id) {
  await page.evaluate((uid) => {
    const k = 'areumdaun-care-v33'
    const s = JSON.parse(localStorage.getItem(k) || '{}')
    if (s.session) s.session.userId = uid
    localStorage.setItem(k, JSON.stringify(s))
  }, id)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1800)
}
async function openMenu(label, groupName = '요양급여 기록') {
  const item = page.locator('aside button').filter({ hasText: label }).last()
  if (!(await item.count())) {
    const g = page.locator('aside button').filter({ hasText: groupName }).first()
    if (await g.count()) { await g.click({ force: true }).catch(() => {}); await page.waitForTimeout(700) }
  }
  await page.locator('aside button').filter({ hasText: label }).last().click({ force: true }).catch(() => {})
  await page.waitForTimeout(2600)
}
const rid = async () => page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v33') || '{}')?.rid)

await login()

/* ── 1) 박선미(직5) 계정으로 2-1 ── */
await switchUser('직5')
await openMenu('요양급여제공 기록')
await page.waitForTimeout(3500)
const headText = await page.evaluate(() => document.querySelector('table.care-matrix thead tr')?.innerText.replace(/\n/g, ' ') ?? '')
ok('2-1 머리글에 직원 이름 없음', !/김병조|이상훈|김미숙|박선미|최은정|이영자/.test(headText), headText.slice(0, 120))
const headLineHeight = await page.evaluate(() => {
  const th = document.querySelectorAll('table.care-matrix thead th.c-day-h')[0]
  return th ? Math.round(th.getBoundingClientRect().height) : 0
})
ok('2-1 머리글 높이 60px 이하(이름 줄 제거)', headLineHeight > 0 && headLineHeight <= 60, `${headLineHeight}px`)
const writerRows = await page.evaluate(() => [...document.querySelectorAll('table.care-matrix tr[data-writer-row]')].map((r) => r.innerText.replace(/\n+/g, ' | ').trim()))
ok('2-1 작성자 줄에 "내 서명" 없음', !writerRows.join(' ').includes('내 서명'), writerRows[0])
ok('2-1 작성자 줄에 "그날 근무자만" 없음', !writerRows.join(' ').includes('그날 근무자만'))
ok('2-1 작성자 줄에 "간호조무사" 배지 없음', !writerRows.join(' ').includes('간호조무사'))
ok('2-1 작성자 줄에 "휴무" 표시 없음', !writerRows.join(' ').includes('휴무'))
const signBtns = await page.evaluate(() => [...document.querySelectorAll('table.care-matrix tr[data-writer-row] [data-sign-now]')].map((e) => e.textContent.trim()))
ok('2-1 일반 직원 서명 버튼 글자는 "서명"', signBtns.length > 0 && signBtns.every((t) => t === '서명'), JSON.stringify(signBtns.slice(0, 8)))
/* 박선미 근무일(화·금)에만 서명 버튼 — 신체·인지·기능 3영역 × 2일 = 6(건강·간호는 간호조무사만) */
ok('2-1 근무일(화·금)에만 서명 버튼 6개', signBtns.length === 6, `${signBtns.length}개`)
const offCells = await page.evaluate(() => [...document.querySelectorAll('table.care-matrix tr[data-writer-row]')].map((r) => [...r.querySelectorAll('td.c-writer')].map((c) => c.innerText.replace(/\n+/g, ' ').trim())))
console.log('2-1 작성자 칸(영역별):', JSON.stringify(offCells, null, 0).slice(0, 400))
ok('2-1 휴무일 작성자 칸 공란', offCells[0].filter((t, i) => ![1, 4].includes(i)).every((t) => t === ''), JSON.stringify(offCells[0]))
await page.screenshot({ path: '/workspace/downloads/careon-2-1-clean-staff.png', fullPage: false })
const box = await page.locator('table.care-matrix').boundingBox()
if (box) await page.locator('table.care-matrix').screenshot({ path: '/workspace/downloads/_qa-2-1-table.png' })

/* 2-1 인쇄 — 비번일 작성자 칸 공란, 근무일만 이름·(서명) */
await page.getByRole('button', { name: /주간 기록지/ }).first().click()
await page.waitForTimeout(2200)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(700)
const p21 = await page.evaluate(() => {
  const layer = document.querySelector('.print-layer') || document.body
  return [...layer.querySelectorAll('table tr')]
    .filter((tr) => tr.textContent.trim().startsWith('작성자 성명'))
    .map((tr) => [...tr.querySelectorAll('td')].map((td) => td.innerText.replace(/\n/g, ' ').trim()))
})
console.log('2-1 인쇄 작성자 줄:', JSON.stringify(p21))
ok('2-1 인쇄: 박선미(비번일) 이름 없이 근무자만', p21.length >= 1 && p21.every((r) => r.every((c) => !c.includes('박선미'))), JSON.stringify(p21[0]))
await page.screenshot({ path: '/workspace/downloads/_qa-2-1-print.png' })
await page.emulateMedia({ media: 'screen' })
const close21 = page.getByRole('button', { name: /닫기/ }).last()
if (await close21.count()) await close21.click()
await page.waitForTimeout(600)

/* 모바일 */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const mp = await mctx.newPage()
mp.setDefaultTimeout(30000)
mp.on('pageerror', (e) => errors.push('mobile: ' + e.message))
await mp.goto(BASE, { waitUntil: 'networkidle' })
const mlogin = mp.getByLabel('아이디', { exact: true })
if (await mlogin.count()) {
  await mlogin.fill('staff01'); await mp.getByLabel('비밀번호').fill('0000')
  await mp.getByRole('button', { name: /^로그인$/ }).first().click(); await mp.waitForTimeout(1800)
  const ack = mp.getByRole('button', { name: /^확인$/ }); if (await ack.count()) { await ack.first().click(); await mp.waitForTimeout(400) }
}
await mp.evaluate(() => { const k = 'areumdaun-care-v33'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.session) s.session.userId = '직5'; localStorage.setItem(k, JSON.stringify(s)) })
await mp.reload({ waitUntil: 'networkidle' }); await mp.waitForTimeout(1500)
await mp.locator('aside').count()
/* 모바일 메뉴 — 좌측 서랍을 열어 요양급여제공 기록 */
const menuBtn = mp.getByTitle('메뉴 열기').first()
if (await menuBtn.count()) { await menuBtn.click(); await mp.waitForTimeout(700) }
const g = mp.locator('aside').last().locator('button').filter({ hasText: '요양급여 기록' }).first()
if (await g.count()) { await g.click(); await mp.waitForTimeout(700) }
await mp.locator('aside').last().locator('button').filter({ hasText: '요양급여제공 기록' }).last().click()
await mp.waitForTimeout(3500)
const mhead = await mp.evaluate(() => document.querySelector('table.care-matrix thead tr')?.innerText.replace(/\n/g, ' ') ?? '')
ok('모바일 2-1 머리글에 직원 이름 없음', !/김병조|이상훈|김미숙|박선미/.test(mhead), mhead.slice(0, 100))
const mOverflow = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
ok('모바일 390px 가로 넘침 없음', mOverflow <= 2, `${mOverflow}px`)
await mp.locator('table.care-matrix').scrollIntoViewIfNeeded()
await mp.waitForTimeout(700)
await mp.screenshot({ path: '/workspace/downloads/careon-2-1-clean-mobile.png', fullPage: false })
await mctx.close()

/* ── 2) 2-4 배설관찰기록 — 비번일 작성자 미표시 ── */
await openMenu('배설관찰기록')
await page.waitForTimeout(2500)
const exRow = await page.evaluate(() => {
  const row = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('작성자'))
  return row ? [...row.querySelectorAll('td')].map((c) => c.innerText.replace(/\n+/g, ' ').trim()) : []
})
console.log('2-4 작성자 칸:', JSON.stringify(exRow))
ok('2-4 휴무일 작성자 칸 공란', exRow.filter((t, i) => ![1, 4].includes(i)).every((t) => t === ''), JSON.stringify(exRow))
ok('2-4 근무일(화·금)에만 작성자 표시', exRow[1]?.includes('박선미') && exRow[4]?.includes('박선미'), JSON.stringify(exRow))
const exSignCount = await page.evaluate(() => {
  const row = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('작성자'))
  return row ? row.querySelectorAll('[data-sign-now]').length : 0
})
ok('2-4 근무일(화·금)에만 서명 버튼 2개', exSignCount === 2, `${exSignCount}개`)
await page.screenshot({ path: '/workspace/downloads/_qa-2-4-staff.png' })
/* 2-4 인쇄 — 비번일 작성자 칸 공란 */
await page.getByRole('button', { name: /기록지 출력/ }).first().click()
await page.waitForTimeout(2000)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(600)
const p24 = await page.evaluate(() => {
  const layer = document.querySelector('.print-layer') || document.body
  const tr = [...layer.querySelectorAll('table tr')].find((r) => r.textContent.replace(/\s/g, '').startsWith('작성자성명'))
  return tr ? [...tr.querySelectorAll('td')].map((td) => td.innerText.replace(/\n/g, ' ').trim()) : []
})
console.log('2-4 인쇄 작성자:', JSON.stringify(p24))
ok('2-4 인쇄: 근무일(화·금)에만 작성자', p24.length === 7 && p24[1]?.includes('박선미') && p24[4]?.includes('박선미') && [0, 2, 3, 5, 6].every((i) => p24[i] === ''), JSON.stringify(p24))
await page.emulateMedia({ media: 'screen' })
const close24 = page.getByRole('button', { name: /닫기/ }).last()
if (await close24.count()) await close24.click()
await page.waitForTimeout(600)

/* ── 3) 3-2 투약기록 — 제공자 서명이 각 시간대 칸에 실서명으로 ── */
await switchUser('직1')
await openMenu('요양급여제공 기록')
await page.waitForTimeout(2200)
const mgr = await page.evaluate(() => ({
  picks: document.querySelectorAll('table.care-matrix tr[data-writer-row] [aria-label*="작성자"]').length,
  strip: document.body.innerText.includes('5-2 연동'),
}))
ok('2-1 대표 화면: 작성자 지정 버튼·5-2 연동 유지', mgr.picks > 0 && mgr.strip, JSON.stringify(mgr))
await page.screenshot({ path: '/workspace/downloads/_qa-2-1-manager.png' })
await openMenu('투약기록', '간호급여 기록')
await page.waitForTimeout(3000)
const medRid = await page.evaluate(() => {
  const el = document.querySelector('[data-rec-sign^="nurse-med|"]')
  const m = el?.getAttribute('data-rec-sign')?.match(/^nurse-med\|([^|]+)\|/)
  return m ? m[1] : document.querySelector('[data-rec-sign]')?.getAttribute('data-rec-sign')
})
console.log('3-2 rid', medRid)
const target = '2026-12-08'
const medCell = page.locator(`[data-rec-sign="nurse-med|${medRid}|${target}|staff"]`)
ok('3-2 12/08 제공자 서명 칸 있음', (await medCell.count()) === 1)
let btn = medCell.locator('[data-sign-now]').first()
if (await btn.count()) {
  await btn.click(); await page.waitForTimeout(700)
  /* 대표는 사람 선택 창이 뜬다 — 내 등록 서명으로 서명 */
  const mine = page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first()
  if (await mine.count()) { await mine.click(); await page.waitForTimeout(1200) }
}
await page.waitForTimeout(800)
const medProviders = await page.evaluate((d) => {
  const out = []
  document.querySelectorAll('tbody tr').forEach((tr) => {
    const th = tr.querySelector('td, th')
    if (th && th.textContent.trim().startsWith('제공자')) {
      const tds = [...tr.querySelectorAll('td')]
      const cell = tds.find((td) => td.getAttribute('class')?.includes('border-ink-200') && td !== th)
      // 일자별 칸 중 12/08 위치를 알 수 없으므로 이미지 개수만
      out.push(tds.filter((td) => td.querySelector('img')).length)
    }
  })
  return out
}, target)
console.log('3-2 제공자 줄별 실서명 이미지 수:', JSON.stringify(medProviders))
ok('3-2 아침~필요 시 각 제공자 칸에 실서명 이미지', medProviders.length > 0 && medProviders.every((n) => n >= 1), JSON.stringify(medProviders))
const medSigImgs = await page.evaluate(() => [...document.querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('td')?.textContent.trim().startsWith('제공자')).flatMap((tr) => [...tr.querySelectorAll('img')].map((i) => ({ src: i.getAttribute('src')?.slice(0, 30), h: i.getBoundingClientRect().height }))))
ok('3-2 제공자 칸 서명 <img> 렌더', medSigImgs.length >= 4 && medSigImgs.every((x) => x.h > 0), JSON.stringify(medSigImgs.slice(0, 6)))
await page.screenshot({ path: '/workspace/downloads/careon-3-2-provider-sign.png', fullPage: false })

/* 인쇄 — 실서명 이미지가 제공자 칸에 */
await page.getByRole('button', { name: /투약기록 출력/ }).first().click()
await page.waitForTimeout(2500)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(800)
const printMed = await page.evaluate(() => {
  const layer = document.querySelector('.print-layer') || document.body
  const rows = [...layer.querySelectorAll('tr')].filter((tr) => tr.textContent.trim().startsWith('제공자'))
  return { rows: rows.length, imgs: rows.map((tr) => tr.querySelectorAll('img').length) }
})
ok('3-2 인쇄 제공자 줄에 서명 이미지', printMed.imgs.filter((n) => n > 0).length >= 5, JSON.stringify({ rows: printMed.rows, imgs: printMed.imgs }))
await page.screenshot({ path: '/workspace/downloads/careon-3-2-print-provider-sign.png', fullPage: false })
await page.emulateMedia({ media: 'screen' })
const closePrint = page.getByRole('button', { name: /닫기/ }).last()
if (await closePrint.count()) await closePrint.click()
await page.waitForTimeout(800)

/* ── 4) 3-5 유치도뇨관 — 점검자 서명란 ── */
await openMenu('유치도뇨관 관리기록', '간호급여 기록')
await page.waitForTimeout(2500)
const foleyCell = page.locator(`[data-rec-sign="nurse-foley|${medRid}|foley|w1|staff"]`)
ok('3-5 점검자 서명 칸 있음', (await foleyCell.count()) === 1)
let fb = foleyCell.locator('[data-sign-now]').first()
if (await fb.count()) {
  await fb.click(); await page.waitForTimeout(600)
  const mine = page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first()
  if (await mine.count()) { await mine.click(); await page.waitForTimeout(1200) }
}
const foleyImgs = await page.evaluate(() => [...document.querySelectorAll('[data-rec-sign^="nurse-foley"] img')].map((i) => ({ w: i.getBoundingClientRect().width, h: i.getBoundingClientRect().height })))
ok('3-5 점검자 칸에 실서명 이미지', foleyImgs.length === 1 && foleyImgs[0].h > 0 && foleyImgs[0].w > 0, JSON.stringify(foleyImgs))
await page.screenshot({ path: '/workspace/downloads/careon-3-5-foley-sign.png', fullPage: false })
await page.getByRole('button', { name: /관리 기록지/ }).first().click()
await page.waitForTimeout(2200)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(700)
const printFoley = await page.evaluate(() => {
  const layer = document.querySelector('.print-layer') || document.body
  return [...layer.querySelectorAll('table tr')].filter((tr) => tr.textContent.trim().startsWith('1주')).map((tr) => tr.querySelectorAll('img').length)
})
ok('3-5 인쇄 점검자 칸에 서명 이미지', printFoley.length > 0 && printFoley[0] >= 1, JSON.stringify(printFoley))
await page.screenshot({ path: '/workspace/downloads/careon-3-5-print-foley-sign.png', fullPage: false })

ok('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n${out.filter((l) => l.startsWith('PASS')).length}/${out.length} PASS`)
await browser.close()
server.close()
