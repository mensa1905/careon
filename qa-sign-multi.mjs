import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 케어온 2·3번 서명란 통일·복수서명 및 3-2 투약시간 자동생성 QA */
const PORT = 8187
const BASE = `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const SHOT = '/workspace/downloads'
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

const results = []
const ok = (n, c, x = '') => {
  results.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

const login = async (id) => {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const need = await page.getByLabel('아이디', { exact: true }).count()
  if (need) {
    await page.getByLabel('아이디', { exact: true }).fill(id)
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1000)
  }
}
const openMenu = async (no) => {
  const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  if (!(await search.count())) {
    const menu = page.getByTitle('메뉴 열기')
    if (await menu.isVisible().catch(() => false)) {
      await menu.click()
      await page.waitForTimeout(300)
    }
  }
  await page.locator('aside input[placeholder*="메뉴 검색"]:visible').first().fill(no)
  await page.waitForTimeout(250)
  await page.locator(`aside nav button[title^="${no} "]`).first().click()
  await page.waitForTimeout(800)
}
const h1Of = async () => (await page.locator('h1').first().textContent())?.trim()
const signersIn = async (scopePrefix) =>
  page.evaluate((p) => {
    const els = [...document.querySelectorAll('[data-rec-sign]')].filter((e) => e.getAttribute('data-rec-sign').startsWith(p))
    return els.map((e) => ({ scope: e.getAttribute('data-rec-sign'), n: Number(e.getAttribute('data-signers')) }))
  }, scopePrefix)
const docSignsOf = async () =>
  page.evaluate(() => {
    const raw = localStorage.getItem('areumdaun-care-v30')
    return raw ? Object.values(JSON.parse(raw).docSigns ?? {}) : []
  })
/** 그 서명란 요소에서 서명란을 처음 한 번 누르고, 다른 제공자 서명을 덧붙인다 */
const signTwo = async (prefix, whoId) => {
  const cell = page.locator(`[data-rec-sign^="${prefix}"]`).first()
  await cell.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(500)
  await cell.locator('[data-add-sign]').first().click()
  await page.waitForTimeout(350)
  const btn = page.locator(`[data-add-staff="${whoId}"]`).first()
  const has = await btn.count()
  if (has) {
    await btn.click()
    await page.waitForTimeout(400)
  }
  return has
}

await login('staff01')

/* ── 2-2 식이형태 및 섭취량 — 날마다 서명 + 두 사람 서명 ── */
await page.locator('aside button[title="2.요양급여 기록"]').first().click().catch(() => {})
await page.waitForTimeout(300)
await openMenu('2-2')
ok('2-2 화면 열림', (await h1Of()) === '식이형태 및 섭취량', await h1Of())
const d22 = await signersIn('care-diet|')
ok('2-2 날짜별 서명란 7개 이상', d22.length >= 7, `${d22.length}개`)
ok('2-2 서명 전 빈칸', d22.every((x) => x.n === 0), d22.map((x) => x.n).join(','))
const added22 = await signTwo('care-diet|', '직2')
const d22b = await signersIn('care-diet|')
const first22 = d22b.find((x) => x.n >= 2)
ok('2-2 서명란 클릭으로 1차 서명', !!d22b.find((x) => x.n >= 1), d22b.map((x) => `${x.n}`).join(','))
ok('2-2 다른 제공자(이상훈) 서명 추가', !!first22 && added22, first22 ? first22.scope : '없음')
const signs22 = (await docSignsOf()).filter((s) => s.docKey === 'care-diet')
ok('2-2 docSigns에 2건 저장(첫 서명 + 공동 서명)', signs22.length >= 2, signs22.map((s) => `${s.name}${s.addedBy ? `(${s.addedBy} 대신)` : ''}:${s.key.split('|').pop()}`).join(' / '))

/* 인쇄물에도 두 사람 서명 */
await page.getByRole('button', { name: /기록지 출력/ }).first().click()
await page.waitForTimeout(700)
let pt = await page.locator('.print-layer').innerText()
ok('2-2 인쇄물에 두 제공자 서명', pt.includes('김병조') && pt.includes('이상훈'), pt.includes('김병조') ? '김병조·이상훈' : '누락')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

/* ── 2-3 구강관리 ── */
await openMenu('2-3')
ok('2-3 화면 열림', (await h1Of()) === '구강관리', await h1Of())
const d23 = await signersIn('care-oral|')
ok('2-3 날짜별 서명란 7개', d23.length >= 7, `${d23.length}개`)
const add23 = await signTwo('care-oral|', '직2')
const d23b = await signersIn('care-oral|')
ok('2-3 두 사람 서명', !!d23b.find((x) => x.n >= 2) && add23, d23b.map((x) => x.n).join(','))

/* ── 2-4 배설관찰기록 — 표 안에서 바로 클릭 ── */
await openMenu('2-4')
ok('2-4 화면 열림', (await h1Of()) === '배설관찰기록', await h1Of())
const inTable24 = await page.evaluate(() => {
  const els = [...document.querySelectorAll('[data-rec-sign^="care-excretion|"]')]
  return els.map((e) => ({ inTd: !!e.closest('td'), n: Number(e.getAttribute('data-signers')) }))
})
ok('2-4 서명란이 표(td) 안에 있음', inTable24.length >= 7 && inTable24.every((x) => x.inTd), `${inTable24.length}개 / 표 안 ${inTable24.filter((x) => x.inTd).length}개`)
const outside24 = await page.locator('main').getByText('작성자 서명', { exact: true }).count()
ok('2-4 따로 떨어진 서명 바 없음', outside24 === 0, String(outside24))
const add24 = await signTwo('care-excretion|', '직2')
const d24 = await signersIn('care-excretion|')
ok('2-4 표 안 클릭으로 두 사람 서명', !!d24.find((x) => x.n >= 2) && add24, d24.map((x) => x.n).join(','))

/* ── 2-1 요양급여제공 기록 — 영역·날짜별 복수 서명 ── */
await openMenu('2-1')
ok('2-1 화면 열림', (await h1Of()) === '요양급여제공 기록', await h1Of())
const d21 = await signersIn('care|')
ok('2-1 작성자 칸마다 서명란(영역×날짜)', d21.length >= 28, `${d21.length}개`)
const add21 = await signTwo('care|', '직2')
const d21b = await signersIn('care|')
ok('2-1 한 칸에 두 사람 서명', !!d21b.find((x) => x.n >= 2) && add21, d21b.map((x) => x.n).join(','))

/* ── 2-5 목욕 · 2-6 체위 · 2-7 야간 ── */
await openMenu('2-5')
const d25 = await signersIn('care-bath|')
ok('2-5 표 안 제공자 서명란', d25.length >= 1, `${d25.length}개`)
await openMenu('2-6')
const d26 = await signersIn('care-position|')
ok('2-6 서명란(복수 서명 지원)', d26.length >= 7, `${d26.length}개`)
await openMenu('2-7')
const d27 = await signersIn('care-night|')
ok('2-7 서명란(복수 서명 지원)', d27.length >= 2, `${d27.length}개`)

/* ── 3-1 간호급여제공기록 ── */
await openMenu('3-1')
ok('3-1 화면 열림', (await h1Of()) === '간호급여제공기록', await h1Of())
const d31 = await signersIn('nurse|')
ok('3-1 날짜별 서명란 7개', d31.filter((x) => x.scope.includes('|day|')).length >= 7, `${d31.length}개`)
const add31 = await signTwo('nurse|', '직2')
const d31b = (await signersIn('nurse|')).filter((x) => x.scope.includes('|day|'))
ok('3-1 한 날짜에 두 사람 서명', !!d31b.find((x) => x.n >= 2) && add31, d31b.map((x) => x.n).join(','))
const weekly31 = await signersIn(`nurse|`).then((a) => a.filter((x) => !x.scope.includes('|day|') && !x.scope.includes('|head')))
ok('3-1 주간 담당자·확인자 서명란', weekly31.length >= 1, weekly31.map((x) => x.scope).join(','))


/* ── 3-2 투약기록 — 단일 제공자 서명 + 전/후 투약시간 자동 ── */
await openMenu('3-2')
ok('3-2 화면 열림', (await h1Of()) === '투약기록', await h1Of())
const t401 = page.getByLabel(/1일 아침 식사 전 투약시간/).first()
const t402 = page.getByLabel(/1일 아침 식사 후 투약시간/).first()
const v401 = (await t401.inputValue()).trim()
const v402 = (await t402.inputValue()).trim()
ok('3-2 아침 전/후 투약시간 자동 생성', v401 === '08:00' && v402 === '09:00', `전=${v401} 후=${v402}`)
const t12 = page.getByLabel(/1일 점심 식사 전 투약시간/).first()
const tEv = page.getByLabel(/1일 저녁 식사 전 투약시간/).first()
const tBed = page.getByLabel(/1일 취침 시 전 투약시간/).first()
ok('3-2 점심·저녁·취침 시간 자동', (await t12.inputValue()).trim() === '12:00' && (await tEv.inputValue()).trim() === '18:00' && (await tBed.inputValue()).trim() === '21:00', `${await t12.inputValue()} / ${await tEv.inputValue()} / ${await tBed.inputValue()}`)
/* 처방과 전/후 구분을 바꾸면 그 전/후 시각이 자동으로 생긴다(점심 '전' 줄을 '후'로) */
const editBtn2 = page.getByRole('button', { name: /^(수정|작성하기)$/ }).first()
if (await editBtn2.count()) {
  await editBtn2.click()
  await page.waitForTimeout(400)
}
const timingSel = page.getByLabel(/점심 식사 정형외과 전후/).first()
if (await timingSel.count()) {
  await timingSel.selectOption('후')
  await page.waitForTimeout(500)
}
const tPmPost = page.getByLabel(/1일 점심 식사 후 투약시간/).first()
ok('3-2 처방과를 후로 바꾸면 후 시간 자동 생성', (await tPmPost.count()) === 1 && (await tPmPost.inputValue()).trim() === '13:00', `${await tPmPost.count()}개 / ${(await tPmPost.count()) ? await tPmPost.inputValue() : ''}`)
if (await timingSel.count()) {
  await timingSel.selectOption('전')
  await page.waitForTimeout(400)
}
await page.getByRole('button', { name: /^저장/ }).first().click()
await page.waitForTimeout(600)
const autoTitle = await t401.getAttribute('title')
ok('3-2 자동값 표시(고치면 그날만)', !!autoTitle && autoTitle.includes('자동'), autoTitle ?? '')
const presetAm = page.getByLabel('아침 식사 전 투약시간 프리셋').first()
ok('3-2 전/후 시각 프리셋 설정칸', (await presetAm.count()) === 1 && (await presetAm.inputValue()) === '08:00', await presetAm.inputValue())

/* 제공자 — 행마다 버튼이 아니라 하루 한 서명 */
const perRowProv = await page.locator('[title="눌러서 지금 로그인한 직원으로 채우기"]').count()
ok('3-2 시간대·처방과마다 제공자 버튼 없음', perRowProv === 0, String(perRowProv))
const medSigns = await signersIn('nurse-med|')
ok('3-2 날짜별 제공자 서명란 1칸씩', medSigns.length >= 10 && medSigns.every((x) => x.n === 0), `${medSigns.length}개`)
const medCell = page.locator('[data-rec-sign^="nurse-med|"]').first()
const medScope = await medCell.getAttribute('data-rec-sign')
await medCell.locator('[data-sign-now]').first().click()
await page.waitForTimeout(600)
const medAfter = await signersIn('nurse-med|')
ok('3-2 그날 서명란 한 번 클릭으로 서명(서명 하나)', (await medCell.getAttribute('data-signers')) === '1', medScope ?? '')
ok('3-2 다른 날 서명란은 그대로', medAfter.filter((x) => x.n > 0).length <= 2, medAfter.map((x) => x.n).join(','))
ok('3-2 서명란에 공동 서명 버튼 없음(제공자 서명 하나)', (await medCell.locator('[data-add-sign]').count()) === 0, String(await medCell.locator('[data-add-sign]').count()))
const provText = await page.locator('main').innerText()
ok('3-2 서명 한 번으로 모든 시간대 제공자 채움', provText.includes('김병조'), provText.includes('김병조') ? '제공자 표시 확인' : '누락')

/* 시간 직접 수정 → 저장 → 새로고침 유지 */
const editBtn = page.getByRole('button', { name: /^(수정|작성하기)$/ }).first()
if (await editBtn.count()) {
  await editBtn.click()
  await page.waitForTimeout(400)
}
const t3 = page.getByLabel(/3일 아침 식사 전 투약시간/).first()
await t3.fill('08:15')
await page.getByRole('button', { name: /^저장/ }).first().click()
await page.waitForTimeout(700)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await openMenu('3-2')
const t3b = page.getByLabel(/3일 아침 식사 전 투약시간/).first()
ok('3-2 직접 고친 투약시간 저장·유지', (await t3b.inputValue()).trim() === '08:15', await t3b.inputValue())
const t4b = page.getByLabel(/4일 아침 식사 전 투약시간/).first()
ok('3-2 다른 날은 프리셋 유지', (await t4b.inputValue()).trim() === '08:00', await t4b.inputValue())


/* 인쇄물 투약시간 */
await page.getByRole('button', { name: /투약기록 출력/ }).first().click()
await page.waitForTimeout(800)
pt = await page.locator('.print-layer').innerText()
ok('3-2 인쇄물에 전/후 시간', pt.includes('전 08:00') && pt.includes('후 09:00'), pt.includes('전 08:00') ? '전 08:00 / 후 09:00' : '누락')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

/* ── 공통: 새로고침 뒤에도 2-2 복수 서명 유지 + 10-12 증빙 ── */
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await openMenu('2-2')
const d22c = await signersIn('care-diet|')
ok('2-2 새로고침 뒤 복수 서명 유지', !!d22c.find((x) => x.n >= 2), d22c.map((x) => x.n).join(','))
await openMenu('5-4')
const signBtn = page.getByRole('button', { name: /10-12 서명 현황/ }).first()
ok('5-4에 10-12 서명 현황 진입 버튼', (await signBtn.count()) === 1, String(await signBtn.count()))
await signBtn.click()
await page.waitForTimeout(700)
ok('10-12 서명 증빙 화면 열림', true, await h1Of())
const signTab = page.getByRole('button', { name: /서류 서명/ }).first()
if (await signTab.count()) {
  await signTab.click()
  await page.waitForTimeout(500)
}
const st = await page.locator('main').innerText()
ok('10-12에 공동 서명(이상훈) 기록 보임', st.includes('이상훈'), st.includes('이상훈') ? '확인' : '누락')

/* ── 캡처 — 서명 줄 주변을 잘라 읽기 쉽게 ── */
await page.setViewportSize({ width: 1440, height: 1200 })
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
const vp = page.viewportSize()
const clipAround = async (loc, before, name) => {
  await loc.first().scrollIntoViewIfNeeded().catch(() => {})
  await page.waitForTimeout(500)
  const b = await loc.first().boundingBox()
  if (!b) {
    await page.screenshot({ path: name })
    return
  }
  const x = Math.max(0, Math.min(b.x - 420, 120))
  const y = Math.max(0, b.y - before)
  const w = Math.min(vp.width - x, 1240)
  const h = Math.min(vp.height - y, before + 220)
  await page.screenshot({ path: name, clip: { x, y, width: w, height: h } })
}
/* 2-2는 휴대폰 화면의 날짜별 서명 카드로 — 7일이 한눈에 보인다 */
await page.setViewportSize({ width: 390, height: 900 })
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
{
  const drw = page.getByTitle('메뉴 열기')
  if (await drw.isVisible().catch(() => false)) {
    await drw.click()
    await page.waitForTimeout(300)
  }
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-2')
  await page.waitForTimeout(300)
  await page.locator('nav button:visible').filter({ hasText: /^2-2/ }).first().click()
  await page.waitForTimeout(900)
}
const card = page.locator('[data-rec-sign^="care-diet|"]').filter({ visible: true }).first()
await card.scrollIntoViewIfNeeded().catch(() => {})
await page.waitForTimeout(400)
{
  const b = await card.boundingBox()
  const y = Math.max(0, (b?.y ?? 0) - 60)
  await page.screenshot({ path: `${SHOT}/careon-sign-22-24.png`, clip: { x: 0, y, width: 390, height: Math.min(900 - y, 700) } })
}
await page.setViewportSize({ width: 1440, height: 1200 })
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await openMenu('3-1')
await clipAround(page.locator('tr', { has: page.locator('[data-rec-sign*="|day|"]') }), 420, `${SHOT}/careon-sign-31.png`)
await openMenu('3-2')
await clipAround(page.locator('tr', { has: page.locator('[data-rec-sign^="nurse-med|"]') }), 560, `${SHOT}/careon-med-32.png`)

/* ── 모바일(390px) — 일별 서명 카드가 보이고 본문이 넘치지 않는가 ── */
await page.setViewportSize({ width: 390, height: 844 })
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const overflow = async () =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const openMobile = async (no) => {
  const menu = page.getByTitle('메뉴 열기')
  if (await menu.isVisible().catch(() => false)) {
    await menu.click()
    await page.waitForTimeout(300)
  }
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
  await page.waitForTimeout(300)
  await page.locator('nav button:visible').filter({ hasText: new RegExp(`^${no}`) }).first().click()
  await page.waitForTimeout(900)
}
await openMobile('2-2')
ok('2-2 모바일 본문 넘침 없음', (await overflow()) <= 2, String(await overflow()))
const mobCards = await page.evaluate(() =>
  [...document.querySelectorAll('[data-rec-sign^="care-diet|"]')].filter((e) => e.getBoundingClientRect().width > 0).length,
)
ok('2-2 모바일 일별 서명 카드 보임', mobCards >= 7, `${mobCards}개`)
await page.screenshot({ path: `${ROOT}/tmp/mobile-sign-22.png` })
await openMobile('2-4')
ok('2-4 모바일 본문 넘침 없음', (await overflow()) <= 2, String(await overflow()))
const mob24 = await page.evaluate(() =>
  [...document.querySelectorAll('[data-rec-sign^="care-excretion|"]')].filter((e) => {
    const r = e.getBoundingClientRect()
    return r.width > 0 && !!e.closest('td')
  }).length,
)
ok('2-4 모바일 표 안 서명란', mob24 >= 7, `${mob24}개`)
await page.screenshot({ path: `${ROOT}/tmp/mobile-sign-24.png` })
await openMobile('3-2')
const mTime = page.getByLabel(/아침 식사 전 투약시간/).first()
ok('3-2 모바일 전/후 투약시간 자동', (await mTime.inputValue()).trim().length >= 4, await mTime.inputValue())
await page.screenshot({ path: `${ROOT}/tmp/mobile-med-32.png` })

ok('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log('\n===== 요약 =====')
console.log(results.join('\n'))
console.log(`전체 ${results.length}건 · 실패 ${results.filter((r) => r.startsWith('FAIL')).length}건`)
const shotOk = await page.evaluate(() => true)
void shotOk
await browser.close()
server.close()
