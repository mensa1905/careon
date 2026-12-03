import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2-1 요양급여제공 기록 + 2-2~2-5 원본 기록지 — 데스크톱·모바일 점검 */
const LIVE = process.env.LIVE === '1'
const PORT = 8171
const BASE = LIVE ? 'https://mensa1905.github.io/careon/' : `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const SHOT = '/workspace/downloads'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = LIVE
  ? null
  : createServer(async (req, res) => {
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
if (server) await new Promise((r) => server.listen(PORT, '127.0.0.1', r))

const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

/* 넘침 점검 — 화면 밖으로 나간 요소(스크롤 표 안쪽은 제외) */
const overflowOf = (page) =>
  page.evaluate(() => {
    const inScroll = (el) => {
      let p = el.parentElement
      while (p && p !== document.body) {
        const s = getComputedStyle(p)
        if (/(auto|scroll)/.test(s.overflowX)) return true
        p = p.parentElement
      }
      return false
    }
    const bad = []
    document.querySelectorAll('main *').forEach((el) => {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return
      if (r.right > window.innerWidth + 2 && !inScroll(el)) bad.push(`${el.tagName}.${String(el.className).slice(0, 50)}`)
      if (r.left < -2 && !inScroll(el)) bad.push(`L:${el.tagName}.${String(el.className).slice(0, 50)}`)
    })
    return { doc: document.documentElement.scrollWidth - window.innerWidth, bad: [...new Set(bad)].slice(0, 6) }
  })

const openMenu = async (page, no) => {
  const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill(no)
  await page.waitForTimeout(300)
  const btn = page.locator(`aside nav button[title^="${no} "]`).first()
  await btn.click()
  await page.waitForTimeout(800)
  await search.fill('')
}

/* ═══════════ 데스크톱 1440 ═══════════ */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1000)

/* 2번 메뉴가 정확히 5개인가 — 그룹을 펼친 뒤 센다 */
await page.locator('aside button[title="2.요양급여 기록"]').first().click()
await page.waitForTimeout(400)
const menuNos = await page.evaluate(() =>
  [...document.querySelectorAll('aside nav button[title]')]
    .map((b) => b.getAttribute('title'))
    .filter((t) => /^2-\d+ /.test(t))
    .map((t) => t.split(' ')[0])
    .filter((v, i, a) => a.indexOf(v) === i),
)
ok('2번 메뉴 5개(2-1~2-5)', JSON.stringify(menuNos.filter((v, i, a) => a.indexOf(v) === i).sort()) === JSON.stringify(['2-1', '2-2', '2-3', '2-4', '2-5']), menuNos.join(','))

const screens = [
  ['2-2', '식이형태 및 섭취량', 'careon-22-diet.png'],
  ['2-3', '구강관리', 'careon-23-oral.png'],
  ['2-4', '배설관찰기록', 'careon-24-excretion.png'],
  ['2-5', '목욕기록', 'careon-25-bath.png'],
]

for (const [no, title, shot] of screens) {
  await openMenu(page, no)
  const h1 = (await page.locator('h1').first().textContent())?.trim()
  ok(`${no} 화면 열림`, h1 === title, h1)
  const o = await overflowOf(page)
  ok(`${no} 데스크톱 넘침 없음`, o.doc <= 1 && o.bad.length === 0, `doc=${o.doc} ${o.bad.join(' | ')}`)
  await page.screenshot({ path: `${SHOT}/${shot}`, fullPage: false })
  await page.screenshot({ path: `${ROOT}/screenshots/${shot}`, fullPage: false })
  /* 인쇄물(A4) 확인 */
  await page.getByRole('button', { name: /기록지 출력/ }).first().click()
  await page.waitForTimeout(800)
  const ptext = await page.locator('.print-layer').innerText()
  ok(`${no} 인쇄물 내용`, ptext.includes('아름다운요양원') && ptext.length > 60, String(ptext.length))
  await page.emulateMedia({ media: 'print' })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${ROOT}/screenshots/print-${shot}` })
  await page.emulateMedia({ media: 'screen' })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
}

/* ── 2-2 입력·저장·새로고침 유지 ── */
await openMenu(page, '2-2')
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(500)
const kindBtn = page.getByRole('checkbox', { name: /일반식$/ }).first()
const before = await kindBtn.getAttribute('aria-checked')
await kindBtn.click()
await page.waitForTimeout(300)
const after = await kindBtn.getAttribute('aria-checked')
ok('2-2 식사종류 찍기', before !== after, `${before} → ${after}`)
const wInput = page.getByLabel(/아침 물\(ml\)/).first()
await wInput.fill('155')
await page.waitForTimeout(200)
await page.keyboard.press('Tab')
const iBtn = page.getByRole('radio', { name: /아침 섭취량 ½이상$/ }).first()
await iBtn.click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(400)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await openMenu(page, '2-2')
const dietStored = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v28') ?? '{}')
  const m = s.careDiet ?? {}
  const k = Object.keys(m).find((x) => x.startsWith('어2|'))
  return k ? { k, v: m[k] } : null
})
const dietHit = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v28') ?? '{}')
  return Object.entries(s.careDiet ?? {})
    .filter(([k, v]) => k.startsWith('어2|') && v['am.w'] === '155')
    .map(([k, v]) => ({ k, v }))
})
ok('2-2 저장 유지', dietHit.length === 1 && dietHit[0].v['am.i'] === '½이상', JSON.stringify(dietHit[0]?.v ?? {}))
ok('2-2 새로고침 후 화면 표시', (await page.getByLabel(/아침 물\(ml\)/).first().inputValue()) === '155')

/* ── 2-3 입력 ── */
await openMenu(page, '2-3')
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(500)
await page.getByRole('checkbox', { name: /틀니세척\/관리$/ }).first().click()
const cnt = page.getByLabel(/제공회수$/).first()
await cnt.fill('4')
await page.waitForTimeout(200)
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(400)
const oralStored = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v28') ?? '{}')
  const m = s.careOral ?? {}
  return Object.entries(m).find(([k]) => k.startsWith('어2|'))?.[1] ?? null
})
ok('2-3 저장', !!oralStored && oralStored.m4 === '✓' && oralStored.count === '4', JSON.stringify(oralStored ?? {}))

/* ── 2-4 분 칸: 00~60 빠른 선택 + 직접 입력 ── */
await openMenu(page, '2-4')
const signBtn24 = page.getByRole('button', { name: '서명하기' }).first()
ok('2-4 조회 모드에서 서명 가능', (await signBtn24.count()) > 0 && (await signBtn24.isEnabled().catch(() => false)))
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(500)
const minBox = page.getByLabel(/^월 07시 분$/).first()
ok('2-4 분 칸 존재', (await minBox.count()) > 0)
await minBox.click()
await page.waitForTimeout(400)
const picker = page.getByRole('listbox', { name: /분 선택/ })
ok('2-4 00~60 선택판 열림', await picker.isVisible().catch(() => false))
const optCount = await page.locator('[role="option"]').count()
ok('2-4 선택판 00~60 (61개)', optCount === 61, String(optCount))
await page.screenshot({ path: `${ROOT}/screenshots/careon-24-minute.png` })
await page.getByRole('option', { name: '25', exact: true }).click()
await page.waitForTimeout(300)
ok('2-4 분 선택 반영', (await minBox.inputValue()) === '25', await minBox.inputValue())
await minBox.fill('7')
await page.keyboard.press('Tab')
await page.waitForTimeout(300)
ok('2-4 직접 입력 두 자리 보정', (await minBox.inputValue()) === '07', await minBox.inputValue())
const uBtn = page.getByRole('radio', { name: /월 07시 소변 ○$/ }).first()
await uBtn.click()
await page.waitForTimeout(200)
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(500)
const exStored = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v28') ?? '{}')
  const m = s.careExcretion ?? {}
  const k = Object.keys(m).filter((x) => /^어2\|\d{4}-\d{2}-\d{2}$/.test(x)).sort()[0]
  return { k, v: k ? m[k]['07'] : null }
})
ok('2-4 저장', String(exStored.v ?? '').startsWith('07|○'), String(exStored.v))

/* ── 2-4 인쇄 ── */
await page.getByRole('button', { name: /기록지 출력/ }).first().click()
await page.waitForTimeout(900)
const pTxt = await page.locator('.print-layer').innerText()
ok('2-4 인쇄 표·결재란', pTxt.includes('배설관찰기록') && pTxt.includes('담당자') && pTxt.includes('01:') && pTxt.includes('24:'))
await page.keyboard.press('Escape')

/* ── 2-5 목욕: 2-1 marks.bath 연동 ── */
await openMenu(page, '2-5')
const signBtn25 = page.getByRole('button', { name: '서명하기' }).first()
ok('2-5 조회 모드에서 서명 가능', (await signBtn25.count()) > 0 && (await signBtn25.isEnabled().catch(() => false)))
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(500)
const bathToggle = page.getByRole('radio', { name: /목욕 여부 제공$/ }).first()
ok('2-5 목욕일 행', (await bathToggle.count()) > 0)
await bathToggle.click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(400)
const bathStored = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v28') ?? '{}')
  const rows = Object.entries(s.care ?? {}).filter(([k, v]) => k.startsWith('어2|') && v.marks?.bath === '✓')
  return rows.map(([k]) => k)
})
ok('2-5 → 2-1 marks.bath 저장', bathStored.length > 0, bathStored.join(','))
await page.getByRole('button', { name: /기록지 출력/ }).first().click()
await page.waitForTimeout(900)
const bTxt = await page.locator('.print-layer').innerText()
ok('2-5 인쇄 표·결재란', bTxt.includes('목욕 제공 기록') && bTxt.includes('담당자') && bTxt.includes('상태관찰'))
await page.keyboard.press('Escape')

/* ── 2-1: 하단 배설/목욕 카드가 사라지고 주간 표·특이사항만 ── */
await openMenu(page, '2-1')
const t21 = await page.locator('main').innerText()
ok('2-1 배설·목욕 카드 분리', !t21.includes('배설 관찰 기록') && t21.includes('주간 특이사항 및 조치사항'))
ok('2-1 뒷면 기록지 이동 버튼', t21.includes('식이형태 및 섭취량') && t21.includes('배설관찰기록'))
await page.getByRole('button', { name: /주간 기록지/ }).first().click()
await page.waitForTimeout(900)
const p21 = await page.locator('.print-layer').innerText()
ok('2-1 인쇄(별지 제16호서식)', p21.includes('장기요양급여 제공기록지') && p21.includes('주간 특이사항 및 조치사항') && !p21.includes('목욕 제공 기록'))
await page.keyboard.press('Escape')

ok('데스크톱 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
await ctx.close()

/* ═══════════ 모바일 390 ═══════════ */
const mctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ko-KR',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
})
const mp = await mctx.newPage()
const mErrors = []
mp.on('console', (m) => { if (m.type() === 'error') mErrors.push(m.text()) })
mp.on('pageerror', (e) => mErrors.push('PAGEERROR ' + e.message))
await mp.goto(BASE, { waitUntil: 'networkidle' })
await mp.getByLabel('아이디', { exact: true }).fill('staff02')
await mp.getByLabel('비밀번호').fill('0000')
await mp.getByRole('button', { name: /^로그인$/ }).first().click()
await mp.waitForTimeout(1000)
for (const [no, title, shot] of screens) {
  await mp.getByTitle('메뉴 열기').click()
  await mp.waitForTimeout(400)
  const search = mp.locator('input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill(no)
  await mp.waitForTimeout(300)
  await mp.locator(`nav button[title^="${no} "]:visible`).first().click()
  await mp.waitForTimeout(900)
  const h1 = (await mp.locator('h1').first().textContent())?.trim()
  ok(`모바일 ${no} 화면`, h1 === title, h1)
  const o = await overflowOf(mp)
  ok(`모바일 ${no} 넘침 없음`, o.doc <= 1 && o.bad.length === 0, `doc=${o.doc} ${o.bad.join(' | ')}`)
  await mp.screenshot({ path: `${ROOT}/screenshots/m-${shot}` })
}
/* 모바일 2-4: 분 선택판이 화면 안에 뜨는가 */
await mp.getByTitle('메뉴 열기').click()
await mp.waitForTimeout(300)
{
  const search = mp.locator('input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill('2-4')
  await mp.waitForTimeout(300)
  await mp.locator('nav button[title^="2-4 "]:visible').first().click()
  await mp.waitForTimeout(800)
}
await mp.getByRole('button', { name: /수정|작성하기/ }).first().click()
await mp.waitForTimeout(500)
const mBox = mp.getByLabel(/^월 07시 분$/).first()
await mBox.scrollIntoViewIfNeeded()
await mBox.click()
await mp.waitForTimeout(400)
const mPick = mp.getByRole('listbox', { name: /분 선택/ })
const vis = await mPick.isVisible().catch(() => false)
const box = await mPick.boundingBox()
ok('모바일 분 선택판 화면 안', vis && !!box && box.x >= 0 && box.x + box.width <= 391, JSON.stringify(box))
await mp.screenshot({ path: `${ROOT}/screenshots/m-careon-24-minute.png` })
await mp.getByRole('option', { name: '40', exact: true }).click()
await mp.waitForTimeout(300)
ok('모바일 분 선택 반영', (await mBox.inputValue()) === '40', await mBox.inputValue())

ok('모바일 콘솔 오류 0', mErrors.length === 0, mErrors.slice(0, 3).join(' | '))
await browser.close()
if (server) server.close()
console.log(out.join('\n'))
console.log(`\n${out.filter((l) => l.startsWith('PASS')).length}/${out.length} PASS`)
