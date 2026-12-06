import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8931/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const errors = []
const ok = (n, c, x = '') => {
  out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(25000)
page.on('pageerror', (e) => errors.push(e.message))

async function login(id, pw = '0000') {
  const f = page.getByLabel('아이디', { exact: true })
  await f.waitFor({ state: 'visible' })
  await f.fill(id)
  await page.getByLabel('비밀번호').fill(pw)
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(2200)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await page.waitForTimeout(500)
  }
  await page.waitForTimeout(900)
}

async function goto21() {
  const target = page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).first()
  if (!(await target.count())) {
    const group = page.locator('aside button').filter({ hasText: '요양급여 기록' }).first()
    if (await group.count()) {
      await group.click()
      await page.waitForTimeout(700)
    }
  }
  await page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).first().click()
  await page.waitForTimeout(2000)
}

async function logout() {
  await page.getByRole('button', { name: '로그아웃' }).first().click()
  await page.waitForTimeout(1500)
}

await page.goto(BASE, { waitUntil: 'networkidle' })
await login('staff01')
await goto21()

/* ── ① 영역별 「작성자 성명」 줄 위치 ── */
const rows = await page.$$eval('table.care-matrix tbody tr', (trs) =>
  trs.map((tr, i) => {
    const label = tr.querySelector('.c-svc')?.textContent?.trim().replace(/\s+/g, ' ') ?? ''
    return { i, writer: tr.getAttribute('data-writer-row'), label: label.slice(0, 40), days: tr.querySelectorAll('td.c-day').length }
  }),
)
const writerRows = rows.filter((r) => r.writer)
ok('작성자 성명 줄 4개', writerRows.length === 4, writerRows.map((r) => r.writer).join(','))
ok('영역 순서 body→cog→health→func', writerRows.map((r) => r.writer).join(',') === 'body,cog,health,func')
const wantNote = { body: '신체활동 지원 특이사항', cog: '인지관리 및 의사소통 특이사항', health: '건강 및 간호관리 특이사항', func: '기능회복훈련 특이사항' }
for (const w of writerRows) {
  const prev = rows[w.i - 1]
  ok(`  ${w.writer}: 바로 위 줄 = 그 영역 특이사항`, !!prev && prev.label.startsWith(wantNote[w.writer]), prev?.label)
}
const ioIdx = rows.findIndex((r) => r.label.includes('입·퇴소') || r.label.includes('외출시간'))
ok('입·퇴소 줄은 기능회복훈련 작성자 줄 아래(표 맨 끝)', ioIdx > writerRows[3].i, `io=${ioIdx}, last=${writerRows[3].i}`)
ok('모든 줄이 요일 7칸', rows.every((r) => r.days === 7 || r.days === 0))
const healthLabel = await page.locator('tr[data-writer-row="health"] .c-svc').first().innerText()
ok('건강 영역 작성자 줄에 간호조무사 표시', healthLabel.includes('간호조무사'), healthLabel.replace(/\s+/g, ' '))

for (const key of ['body', 'cog', 'health', 'func']) {
  const n = await page.locator(`tr[data-writer-row="${key}"] [data-sign-now]`).count()
  ok(`  시설장 ${key} 서명 버튼 있음`, n > 0, `${n}개`)
}

/* 시설장이 건강 영역 첫 칸에 서명 → 나중에 요양보호사가 '조회'되는지 확인할 재료 */
const hRow = page.locator('tr[data-writer-row="health"]')
const hCells = hRow.locator('td.c-day')
let hIdx = -1
for (let i = 0; i < (await hCells.count()); i++) {
  if ((await hCells.nth(i).locator('[data-sign-now]').count()) > 0) {
    hIdx = i
    break
  }
}
ok('시설장: 건강 영역 서명할 칸 찾음', hIdx >= 0, `col=${hIdx}`)
if (hIdx >= 0) {
  await hCells.nth(hIdx).locator('[data-sign-now]').first().click()
  await page.waitForTimeout(900)
  /* 대표·시설장은 「서명할 사람 선택」 창이 뜬다 → 내 등록 서명으로 날인 */
  const mineBtn = page.getByRole('button', { name: /내 등록 서명으로 서명|내 휴대폰으로 서명/ }).first()
  if (await mineBtn.count()) {
    await mineBtn.click()
    await page.waitForTimeout(1500)
  }
  const imgs = await hCells.nth(hIdx).locator('img').count()
  ok('시설장: 건강 영역에 서명이 찍힘', imgs > 0, `${imgs}개`)
}

await page.locator('table.care-matrix').scrollIntoViewIfNeeded()
await page.waitForTimeout(500)
await page.screenshot({ path: '/workspace/downloads/careon-2-1-sign-positions.png', fullPage: true })
await page.locator('table.care-matrix').screenshot({ path: '/workspace/downloads/careon-2-1-sign-table.png' })
console.log('shot saved')

/* ── ② 요양보호사(김미숙) 로그인 ── */
await logout()
await login('staff03')
await goto21()
const pRow = page.locator('tr[data-writer-row="health"]')
ok('요양보호사: 건강 영역에 [내 서명] 버튼 없음', (await pRow.locator('[data-sign-now]').count()) === 0)
const hpTxt = await pRow.innerText()
ok('요양보호사: 건강 영역에 「간호조무사 서명」 라벨', hpTxt.includes('간호조무사 서명'), hpTxt.replace(/\s+/g, ' ').slice(0, 120))
const pImgs = await pRow.locator('img').count()
ok('요양보호사: 시설장이 찍은 건강 서명은 그대로 보임', pImgs > 0, `${pImgs}개`)
const bp = await page.locator('tr[data-writer-row="body"] [data-sign-now]').count()
ok('요양보호사: 다른 영역(신체활동) [내 서명]은 그대로', bp > 0, `${bp}개`)
await pRow.screenshot({ path: '/workspace/downloads/careon-2-1-health-ro-poa.png' })

/* ── ③ 간호조무사(비관리자) 로그인 — 시연 명부에 순수 간호조무사가 없어 김미숙(직3)을 간호조무사로 바꿔 시험 ── */
await page.evaluate(() => {
  const key = 'areumdaun-care-v33'
  const s = JSON.parse(localStorage.getItem(key))
  s.staff.find((x) => x.id === '직3').roles = ['간호조무사']
  localStorage.setItem(key, JSON.stringify(s))
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
if (await page.getByLabel('아이디', { exact: true }).count()) await login('staff03')
await goto21()
const nRow = page.locator('tr[data-writer-row="health"]')
const nCells = nRow.locator('td.c-day')
const nBtn = await nRow.locator('[data-sign-now]').count()
ok('간호조무사: 건강 영역에 [내 서명] 노출', nBtn > 0, `${nBtn}개`)
let nIdx = -1
for (let i = 0; i < (await nCells.count()); i++) {
  if ((await nCells.nth(i).locator('[data-sign-now]').count()) > 0) {
    nIdx = i
    break
  }
}
if (nIdx >= 0) {
  const before = await nCells.nth(nIdx).locator('img').count()
  await nCells.nth(nIdx).locator('[data-sign-now]').first().click()
  await page.waitForTimeout(1600)
  const after = await nCells.nth(nIdx).locator('img').count()
  const flashOk = (await page.locator('text=바로 날인했습니다').count()) > 0
  ok('간호조무사: 눌러서 본인 서명이 들어감', after > before, `before=${before}, after=${after}`)
  ok('간호조무사: 날인 안내 문구 표시', flashOk)
  const signedName = await nCells.nth(nIdx).innerText()
  ok('간호조무사: 서명 아래 이름 표시', signedName.includes('김미숙'), signedName.replace(/\s+/g, ' ').slice(0, 80))
  await nRow.screenshot({ path: '/workspace/downloads/careon-2-1-health-nurse.png' })
}
ok('간호조무사: 다른 영역 [내 서명] 그대로', (await page.locator('tr[data-writer-row="body"] [data-sign-now]').count()) > 0)
/* 저장 후에도 남는지 — 새로고침해서 확인 */
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
if (await page.getByLabel('아이디', { exact: true }).count()) await login('staff03')
await goto21()
ok('간호조무사: 새로고침 뒤에도 건강 영역 서명 유지', (await page.locator('tr[data-writer-row="health"] img').count()) > 0)

await browser.close()
ok('페이지 오류 없음', errors.length === 0, errors.join(' | '))
console.log('\n===== SUMMARY =====')
console.log(out.join('\n'))
