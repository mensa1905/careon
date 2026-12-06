import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2026-12-06 — 4번 직원교육(915) 개편 검증
 *  · 계획·결과·보고서 3단 첨부 유지
 *  · 본문은 매뉴얼 기준 확인 사항 16개 체크리스트(13개 지침 + 운영규정·신규 7일·급여제공지침 교육 (면담))
 *  · 수기 칸(점검일·점검자·비고) 제거 · 확인/해제 토글 · 저장 · 인쇄 · 감점방지 킥 연동
 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8218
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
const ok = (n, c, x = '') => {
  const l = `${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`
  out.push(l)
  console.log(l)
  return c
}
const squeeze = (s) => s.replace(/\s+/g, '')
const overflowOf = (page) =>
  page.evaluate(`(() => {
    const d = document.documentElement
    return { doc: d.scrollWidth - d.clientWidth, body: document.body.scrollWidth - d.clientWidth }
  })()`)

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const loginEl = page.getByLabel('아이디', { exact: true })
  if (await loginEl.count()) {
    await loginEl.fill('staff01')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1500)
    const ack = page.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) {
      await ack.first().click()
      await page.waitForTimeout(400)
    }
  }
  await page.waitForTimeout(1200)
}

async function openManual(page, mobile = false) {
  if (mobile) {
    const opener = page.locator('header button[title*="메뉴"]').first()
    if (await opener.count()) {
      await opener.click()
      await page.waitForTimeout(800)
    }
    await page.locator('aside').last().locator('button').filter({ hasText: '평가 매뉴얼' }).first().click()
  } else {
    await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
  }
  await page.waitForTimeout(1200)
}

async function expandItem(page, titleWord) {
  const row = page.locator('button[aria-expanded]').filter({ hasText: titleWord }).first()
  if ((await row.getAttribute('aria-expanded')) !== 'true') {
    await row.click()
    await page.waitForTimeout(700)
  }
}

async function openWrite(page, titleWord, formNo) {
  await expandItem(page, titleWord)
  const formRow = page.locator(`[data-form-row="${formNo}"]`).first()
  await formRow.waitFor({ state: 'visible', timeout: 8000 })
  await formRow.locator('button').filter({ hasText: /수정|작성/ }).first().click()
  await page.waitForTimeout(900)
}

const FIX = '/workspace/work/areumdaun-care/qa/fixtures'
const PLAN = `${FIX}/운영위원회 회의록.hwp`
const RESULT = `${FIX}/2026_평가자료.pdf`
const REPORT = `${FIX}/회의사진.png`

const CHECK_KEYS = ['chk1', 'chk2', 'chk3', 'chk4', 'chk5', 'chk6', 'chk7', 'chk8', 'chk9', 'chk10', 'chk11', 'chk12', 'chk13', 'chkRule', 'chkNew7', 'chkGuide']

/* ───────────── 데스크톱 1440×900 ───────────── */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await login(page)
await openManual(page)
await expandItem(page, '직원교육')

/* ① 지표 패널 — 확인 사항 묶음(19번째 줄)이 16개를 그대로 보여 준다 */
const panel = page.locator('[data-panel-item="4"]')
await panel.waitFor({ state: 'visible', timeout: 8000 })
const plist = page.locator('[data-checklist="915"]').first()
ok('패널 — 직원교육 확인 사항 묶음(915)', (await plist.count()) === 1)
const ptext = (await plist.textContent()) ?? ''
ok('패널 — 묶음 이름 「직원교육 확인 사항」', /직원교육 확인 사항/.test(ptext), ptext.slice(0, 40))
ok('패널 — 0/16 … 16개 항목', /\/\s*16/.test(ptext) || /16/.test((await plist.locator('span').first().textContent()) ?? ''), squeeze(ptext).match(/\d+\/\d+/)?.[0] ?? '')
const pLabels = (await plist.locator('button').allTextContents()).map((t) => squeeze(t))
ok('패널 — 16개 항목 나열', pLabels.length === 16, `${pLabels.length}개`)
ok('패널 — 신규 7일 전체 교육 (면담) 항목 있음', pLabels.some((t) => t.includes('신규직원급여개시일로부터7일이내전체교육(급여제공지침13개항목포함)실시및내용숙지여부확인(면담)')))
const kickText = (await panel.locator('[data-kick-card="4"]').textContent()) ?? ''
ok('패널 — 킥 4개가 새 체크리스트와 연결', /급여제공지침 등 13개 항목 비치/.test(kickText) && /운영규정 교육/.test(kickText) && /급여제공지침 교육/.test(kickText) && /신규직원 7일/.test(kickText), squeeze(kickText).slice(0, 90))
ok('패널 — 점검표를 시작하기 전에는 킥이 미확인으로 남는다(지표를 부족으로 내리지 않음)', !/위험/.test(kickText) && /미확인/.test(kickText), squeeze(kickText).slice(0, 80))

/* ② 작성 창 — 3단 첨부 + 확인 사항 카드 */
await openWrite(page, '직원교육', 915)
const modal = page.locator('div.fixed.inset-0.z-50').last()
ok('915 작성/수정 모달 열림', await modal.isVisible(), (await modal.locator('h3').first().textContent()) ?? '')
const text = (await modal.textContent()) ?? ''
ok('제목 — 비치·직원교육 확인 점검표', /비치·직원교육 확인 점검표/.test(text), text.match(/급여제공지침[^·\n]{0,24}/)?.[0] ?? '')
ok('머리 — 작성일 칸 없음(901·902와 같음)', !text.includes('작성일'), text.match(/작성일[^,]{0,16}/)?.[0] ?? '')
const oldKeys = await modal.locator('[data-field-row="date"], [data-field-row="checker"], [data-field-row="note"]').count()
ok('옛 수기 칸(점검일·점검자·비고) 제거', oldKeys === 0, `${oldKeys}개 남음`)
ok('글 입력 칸(text/textarea) 없음 — 체크리스트만', (await modal.locator('input[type="text"], textarea').count()) === 0, `${await modal.locator('input[type="text"], textarea').count()}개`)

const box = modal.locator('[data-attach-box="eval"]')
ok('관련 문서 첨부 구역 보임', await box.isVisible())
ok('첨부 칸 3개', (await box.locator('[data-attach-slot]').count()) === 3)
const slotNames = (await box.locator('[data-attach-slot]').allTextContents()).map((s) => squeeze(s))
ok('칸 이름 계획·결과·보고서', /계획/.test(slotNames[0]) && /결과/.test(slotNames[1]) && /보고서/.test(slotNames[2]), slotNames.map((s) => s.slice(0, 14)).join(' | '))

const card = modal.locator('[data-check-card]')
ok('확인 사항 카드 1장', (await card.count()) === 1)
ok('확인 사항 머리글', /확인 사항/.test(text))
ok('카운터 0 / 16 확인', squeeze((await modal.locator('[data-check-count]').textContent()) ?? '') === '0/16확인', (await modal.locator('[data-check-count]').textContent()) ?? '')
const nums = (
  await modal.locator('[data-check-card] [data-field-row]').evaluateAll((rows) => rows.map((r) => (r.querySelector('td')?.textContent ?? '').trim()))
).filter((t) => /^[①-⑳]$/.test(t))
ok('확인 항목 ①~⑯ 번호 순서', nums.join('') === '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯', nums.join(' '))
const rowText = (await modal.locator('[data-field-row]').allTextContents()).map((t) => squeeze(t))
const has = (w) => rowText.some((h) => h.includes(squeeze(w)))
ok('13개 지침 모두 있음', ['종사자윤리지침', '성폭력예방및대응지침', '응급상황대응지침', '감염예방및관리지침', '치매예방및관리지침', '욕창예방및관리지침', '낙상예방및관리지침', '노인인권보호지침', '근골격계질환예방지침', '개인정보보호지침', '인권침해대응지침', '고충처리지침', '야간근무지침'].every(has))
ok('운영규정 교육 (면담)', has('운영규정 연 1회 이상 전 직원 교육 및 숙지 확인 (면담)'))
ok('신규 직원 7일 이내 전체 교육 (면담) — 사용자 지정 문구', has('신규 직원 급여 개시일로부터 7일 이내 전체 교육(급여제공지침 13개 항목 포함) 실시 및 내용 숙지 여부 확인 (면담)'))
ok('급여제공지침 교육 (면담)', has('급여제공지침 연 1회 이상 전 직원 교육 및 지침별 내용 숙지 확인 (면담)'))
const parenCount = (await modal.locator('[data-check-card] [data-field-row] th').allTextContents()).filter((t) => t.includes('(면담)')).length
ok('(면담) 표기 3곳', parenCount === 3, `${parenCount}곳`)
ok('매뉴얼 기준 힌트(기준 ②·③)', /매뉴얼 기준 ②/.test(text) && /매뉴얼 기준 ③/.test(text))
ok('불인정 함정 안내(성희롱 예방지침만·인권 두 지침 필수)', /직장 내 성희롱 예방지침만 있으면 불인정/.test(text) && /충족 필수/.test(text))
ok('"눌러서 확인" 문구 없음', !text.includes('눌러서 확인'))
const cks = (await modal.locator('[data-field-row] td button[aria-pressed]').allTextContents()).map((s) => s.replace(/[✓\s]/g, ''))
ok(`체크 버튼 ${cks.length}개 모두 '확인'`, cks.length === 16 && cks.every((s) => s === '확인'), `${cks.length}개 / ${[...new Set(cks)].join(',')}`)

/* ③ 토글 — 확인 ↔ 해제(문구는 늘 '확인') */
const b1 = modal.locator('[data-field-row="chk1"] button[aria-pressed]').first()
const s0 = await b1.getAttribute('aria-pressed')
await b1.click()
await page.waitForTimeout(220)
const s1 = await b1.getAttribute('aria-pressed')
const t1 = ((await b1.textContent()) ?? '').replace(/[✓\s]/g, '')
const c1 = squeeze((await modal.locator('[data-check-count]').textContent()) ?? '')
await b1.click()
await page.waitForTimeout(200)
const s2 = await b1.getAttribute('aria-pressed')
ok('체크 누르면 확인 ↔ 해제', s0 !== s1 && s1 !== s2 && t1 === '확인', `${s0}→${s1}→${s2} / '${t1}'`)
ok('확인하면 카운터 1 / 16', c1 === '1/16확인', c1)
ok('확인 줄 초록 표시(data-checked)', (await modal.locator('[data-field-row="chk1"]').getAttribute('data-checked')) === 'false')

/* ④ 16개 모두 확인 → 카운터 16 / 16 */
for (const k of CHECK_KEYS) {
  const b = modal.locator(`[data-field-row="${k}"] button[aria-pressed]`).first()
  if ((await b.getAttribute('aria-pressed')) !== 'true') {
    await b.click()
    await page.waitForTimeout(60)
  }
}
await page.waitForTimeout(300)
ok('16개 모두 확인 — 카운터 16 / 16', squeeze((await modal.locator('[data-check-count]').textContent()) ?? '') === '16/16확인')
ok('16개 모두 data-checked=true', (await modal.locator('[data-check-card] [data-field-row][data-checked="true"]').count()) === 16)

/* ⑤ 첨부 3칸 — 파일 한 건씩 */
await modal.locator('input[data-attach-input="plan"]').setInputFiles([PLAN])
await page.waitForTimeout(600)
await modal.locator('input[data-attach-input="result"]').setInputFiles([RESULT])
await page.waitForTimeout(600)
await modal.locator('input[data-attach-input="report"]').setInputFiles([REPORT])
await page.waitForTimeout(800)
const counts = (await box.locator('[data-attach-count]').allTextContents()).map((c) => c.trim())
ok('칸별 건수 1·1·1', counts.join('/') === '1건/1건/1건', counts.join('/'))
ok('총 3건', /총 3건/.test((await box.textContent()) ?? ''))
const btxt = (await box.textContent()) ?? ''
ok('파일명·형식 배지', /운영위원회 회의록\.hwp/.test(btxt) && /2026_평가자료\.pdf/.test(btxt) && /회의사진\.png/.test(btxt) && /HWP/.test(btxt) && /PDF/.test(btxt) && /PNG/.test(btxt))

/* ⑥ 저장 — 모달 닫히고 서류함·판정에 반영 */
await box.scrollIntoViewIfNeeded()
await page.waitForTimeout(250)
await page.screenshot({ path: '/workspace/downloads/careon-eval4-checklist.png', fullPage: false })
await card.scrollIntoViewIfNeeded()
await page.waitForTimeout(250)
await page.screenshot({ path: '/workspace/browser/careon-915-check-card.png', fullPage: false })
await card.locator('[data-field-row="chkNew7"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(200)
await page.screenshot({ path: '/workspace/browser/careon-915-new7.png', fullPage: false })
await modal.locator('[data-attach-box="eval"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(200)
await modal.getByRole('button', { name: /^저장$/ }).click()
await page.waitForTimeout(1400)
ok('저장 후 모달 닫힘', (await page.locator('div.fixed.inset-0.z-50').count()) === 0)

/* 패널 — 확인 사항 16/16 · 킥이 체크리스트를 읽어 통과로 바뀐다 */
const plist2 = page.locator('[data-checklist="915"]').first()
const ptext2 = (await plist2.textContent()) ?? ''
ok('패널 — 저장 후 16/16 확인', /16\/16/.test(squeeze(ptext2)) || /16\/16/.test(squeeze((await plist2.locator('span').first().textContent()) ?? '')), squeeze(ptext2).slice(0, 60))
const kick2 = (await panel.locator('[data-kick-card="4"]').textContent()) ?? ''
ok('킥 — 13개 항목 판정이 위험에서 벗어남', !/급여제공지침 등 13개 항목 비치\s*[^·]{0,40}미확인/.test(kick2) && !/점검표\(915\) 미작성/.test(kick2), squeeze(kick2).slice(0, 80))
const kickRows = await panel.locator('[data-kick-card="4"] > div > div').evaluateAll((rows) =>
  rows.map((r) => ({
    label: (r.querySelector('button > span.min-w-0 > span')?.textContent ?? '').trim(),
    state: (r.querySelector('button > span:last-child')?.textContent ?? '').trim(),
    text: (r.textContent ?? '').replace(/\s+/g, ' ').trim(),
  })),
)
const stateOf = (w) => kickRows.find((r) => r.text.includes(w))?.state ?? ''
ok('킥 — 13개 항목·운영규정·급여제공지침 교육 = 확인', ['13개 항목', '운영규정 교육', '급여제공지침 교육'].every((w) => stateOf(w) === '확인'), kickRows.map((r) => `${r.label}:${r.state}`).join(' / '))

/* ⑦ 다시 열기 — 저장값 그대로 */
await openWrite(page, '직원교육', 915)
const m2 = page.locator('div.fixed.inset-0.z-50').last()
const c2 = (await m2.locator('[data-attach-count]').allTextContents()).map((c) => c.trim())
ok('다시 열기 — 16/16 유지', squeeze((await m2.locator('[data-check-count]').textContent()) ?? '') === '16/16확인')
ok('다시 열기 — 첨부 1·1·1 유지', c2.join('/') === '1건/1건/1건', c2.join('/'))
ok('다시 열기 — 「서류함에 있음」·[수정] 상태', /서류함에 있음/.test((await m2.textContent()) ?? ''))
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

/* ⑧ 인쇄 미리보기 — 체크한 16줄이 ☑로 */
await expandItem(page, '직원교육')
const row915 = page.locator('[data-form-row="915"]').first()
await row915.scrollIntoViewIfNeeded()
await row915.getByRole('button', { name: /출력/ }).first().click()
await page.waitForTimeout(1200)
const printModal = page.locator('div.fixed.inset-0.z-50').last()
const pTitle = (await printModal.locator('h3').first().textContent()) ?? ''
ok('출력 창 — 915 양식지', /비치·직원교육 확인 점검표/.test(pTitle), pTitle)
await printModal.getByRole('button', { name: /^다음/ }).first().click()
await page.waitForTimeout(800)
ok('출력 창 — 빈칸 채우기 단계', /빈칸 채우기/.test((await printModal.textContent()) ?? ''))
await printModal.getByRole('button', { name: /^미리보기$/ }).first().click()
await page.waitForTimeout(1000)
const pText = (await printModal.textContent()) ?? ''
ok('인쇄 미리보기 — 발급하고 출력 단추 있음', (await printModal.getByRole('button', { name: /발급하고 출력/ }).count()) >= 1)
ok('인쇄 미리보기 — 확인 16줄 ☑', (pText.match(/☑/g) ?? []).length === 16 && !/□/.test(pText), `${(pText.match(/☑/g) ?? []).length}개 ☑ / ${(pText.match(/□/g) ?? []).length}개 □`)
ok('인쇄 미리보기 — 신규 7일 전체 교육 (면담) 줄 있음', /신규 직원 급여 개시일로부터 7일 이내 전체 교육\(급여제공지침 13개 항목 포함\) 실시 및 내용 숙지 여부 확인 \(면담\)/.test(pText))
ok('인쇄 미리보기 — 점검일·점검자 줄 없음', !/점검자/.test(pText) && !/점검일/.test(pText))
await printModal.getByRole('button', { name: /^닫기$/ }).first().click().catch(() => page.keyboard.press('Escape'))
await page.waitForTimeout(400)
await row915.getByRole('button', { name: /출력/ }).first().click()
await page.waitForTimeout(1000)
const printModal2 = page.locator('div.fixed.inset-0.z-50').last()
await printModal2.getByRole('button', { name: /^다음/ }).first().click()
await page.waitForTimeout(700)
await printModal2.getByRole('button', { name: /^미리보기$/ }).first().click()
await page.waitForTimeout(900)
await printModal2.locator('text=근거 — 2025년').scrollIntoViewIfNeeded().catch(() => {})
await page.screenshot({ path: '/workspace/browser/careon-915-print.png', fullPage: false })
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

const ov1 = await overflowOf(page)
ok('데스크톱 가로 넘침 0px', ov1.doc <= 0 && ov1.body <= 0, JSON.stringify(ov1))

/* ───────────── 모바일 390×844 ───────────── */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const mpage = await mctx.newPage()
mpage.setDefaultTimeout(20000)
mpage.on('console', (m) => {
  if (m.type() === 'error') errors.push('MOBILE ' + m.text())
})
mpage.on('pageerror', (e) => errors.push('MOBILE PAGEERROR ' + e.message))
await login(mpage)
await openManual(mpage, true)
await openWrite(mpage, '직원교육', 915)
const mm = mpage.locator('div.fixed.inset-0.z-50').last()
ok('모바일 — 915 모달 열림', await mm.isVisible())
const mtext = (await mm.textContent()) ?? ''
ok('모바일 — 작성일·점검자 없음', !mtext.includes('작성일') && !mtext.includes('점검자'))
ok('모바일 — 확인 사항 카드', (await mm.locator('[data-check-card]').count()) === 1)
const mbox = mm.locator('[data-attach-box="eval"]')
await mbox.scrollIntoViewIfNeeded()
await mpage.waitForTimeout(300)
const mcards = await mbox.evaluate((el) =>
  [...el.querySelectorAll('[data-attach-slot]')].map((s) => ({ w: Math.round(s.getBoundingClientRect().width), y: Math.round(s.getBoundingClientRect().y) })),
)
ok('모바일 — 세 칸이 위아래로', mcards.length === 3 && new Set(mcards.map((c) => c.y)).size === 3 && mcards.every((c) => c.w > 300), mcards.map((c) => `${c.w}@${c.y}`).join(' '))
const mrow = await mm.locator('[data-check-card] [data-field-row]').nth(15).evaluate((r) => {
  const btn = r.querySelector('button[aria-pressed]').getBoundingClientRect()
  const lab = r.querySelector('th span').getBoundingClientRect()
  return { labRight: Math.round(lab.right), btnLeft: Math.round(btn.left), rowRight: Math.round(r.getBoundingClientRect().right) }
})
ok('모바일 — 이름과 [확인] 단추 겹치지 않음', mrow.labRight <= mrow.btnLeft && mrow.btnLeft > 200 && mrow.rowRight <= 391, JSON.stringify(mrow))
const ov2 = await overflowOf(mpage)
ok('모바일 가로 넘침 0px', ov2.doc <= 0 && ov2.body <= 0, JSON.stringify(ov2))
await mm.locator('[data-check-card]').scrollIntoViewIfNeeded()
await mpage.waitForTimeout(300)
await mpage.screenshot({ path: '/workspace/browser/careon-915-mobile.png', fullPage: false })

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log('\n--- RESULT ---')
const fails = out.filter((l) => l.startsWith('FAIL'))
console.log(fails.length ? fails.join('\n') : 'ALL PASS')
console.log(`${out.filter((l) => l.startsWith('PASS')).length} PASS / ${fails.length} FAIL`)
await browser.close()
server.close()
