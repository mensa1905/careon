import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2026-12-07 — 평가서식 [결과 보기] 통합 미리보기 · 필수 확인사항 · 감점 방지 통합 검증 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8431)
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.mjs': 'text/javascript',
}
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
const FILES = '/workspace/work/areumdaun-care/tmp/qa-files'

let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const LIBDIR = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu'
process.env.LD_LIBRARY_PATH = [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'], env: { ...process.env } })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1500)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await page.waitForTimeout(400)
  }
}
await page.waitForTimeout(800)

await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
await page.waitForTimeout(1400)

const rowOf = (no) => page.locator(`button[aria-expanded]`).filter({ hasText: new RegExp(`^\\s*${no}\\b`) }).first()
const panel = (no) => page.locator(`[data-panel-item="${no}"]`)

async function expand(no) {
  const row = rowOf(no)
  if (!row?.count()) return false
  const exp = await row.getAttribute('aria-expanded')
  if (exp !== 'true') {
    await row.click()
    await page.waitForTimeout(500)
  }
  return (await panel(no).count()) > 0
}

/* ── ① 1번 운영규정 — 버튼·필수 확인사항·감점 통합 ── */
ok('1번 지표 펼침', await expand(1))
const p1 = panel(1)
const btnTexts1 = await p1.locator('[data-form-row="901"] button').allInnerTexts()
ok('901 서류 줄에 [결과 보기]', btnTexts1.some((t) => t.includes('결과 보기')), btnTexts1.join(' / '))
ok('901 서류 줄에 [출력] 없음', !btnTexts1.some((t) => t.trim() === '출력'), btnTexts1.join(' / '))
const req1 = await p1.locator('[data-required-checks="1"]').count()
ok('필수 확인사항 카드', req1 === 1)
const reqTitle = await p1.locator('[data-required-checks="1"]').innerText()
ok('제목이 "필수 확인사항"', reqTitle.includes('필수 확인사항'))
ok('"하위 점검" 문구 없음', !(await page.locator('body').innerText()).includes('하위 점검'))
ok('감점 방지가 같은 카드 안에 있음', (await p1.locator('[data-required-checks="1"] [data-kick-inline="1"]').count()) === 1)
ok('따로 떨어진 감점 방지 박스 없음', (await p1.locator('[data-kick-card]').count()) === 0)
const kickTxt = await p1.locator('[data-kick-inline="1"]').innerText()
ok('감점 포인트 설명 노출', kickTxt.includes('감점 포인트'))
await p1.locator('[data-required-checks="1"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await p1.screenshot({ path: '/workspace/downloads/careon-required-checks.png' })
ok('스크린샷 저장(careon-required-checks.png)', true)

/* ── ② 901 작성 — 계획(PDF)/결과(4쪽 PDF)/보고서(HWPX) 첨부 + 확인 + 저장 ── */
await p1.locator('[data-form-row="901"] button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(900)
const modal = page.locator('.fixed.inset-0').last()
ok('901 작성 창 열림', (await modal.locator('[data-attach-slots="3"]').count()) === 1)
await modal.locator('input[data-attach-input="plan"]').setInputFiles(`${FILES}/계획공문.pdf`)
await page.waitForTimeout(900)
await modal.locator('input[data-attach-input="result"]').setInputFiles(`${FILES}/결과공문.pdf`)
await page.waitForTimeout(1600)
await modal.locator('input[data-attach-input="report"]').setInputFiles(`${FILES}/운영규정.hwpx`)
await page.waitForTimeout(1600)
const slotCounts = await modal.locator('[data-attach-count]').allInnerTexts()
ok('세 칸 첨부 1건씩', slotCounts.join(',') === '1건,1건,1건', slotCounts.join(','))
/* 확인 사항 — 아직 확인하지 않은 칸만 눌러 12/12 로 만든 뒤 저장 */
const checks = modal.locator('[data-check-card] button[aria-pressed="false"]')
const nCheck = await checks.count()
for (let i = 0; i < nCheck; i++) await checks.nth(0).click().catch(() => {})
await page.waitForTimeout(400)
await modal.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(1400)
ok('901 저장 후 창 닫힘', (await page.locator('[data-attach-slots="3"]').count()) === 0)

/* ── ③ [결과 보기] — 순서·실제 미리보기 ── */
await p1.locator('[data-form-row="901"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(1000)
const rv = page.locator('[data-result-view="901"]')
ok('결과 보기 열림', (await rv.count()) === 1)
const bodyText = await page.locator('body').innerText()
ok('"다음 빈칸 채우기" 없음', !bodyText.includes('다음 빈칸 채우기'))
const secs = await rv.locator('[data-result-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-result-section')))
ok('계획 → 결과 → 보고서 → 확인 사항 순서', secs.join('>') === 'plan>result>report>check', secs.join('>'))

/* PDF 렌더 — 결과공문 4쪽 + 계획공문 1쪽 */
await page.waitForTimeout(6000)
const pdfPages = await rv.locator('[data-pdf-page]').count()
ok('PDF 모든 쪽 렌더(1쪽+4쪽=5)', pdfPages === 5, `pages=${pdfPages}`)
const pdfOk = await rv.locator('[data-pdf-page]').evaluateAll((els) => els.every((e) => e.getAttribute('src')?.startsWith('data:image/jpeg') && e.clientWidth > 500))
ok('PDF 쪽이 실제 이미지로 선명하게', pdfOk)
const hwpxNotice = await rv.innerText()
ok('한글 안내 문구 표시', hwpxNotice.includes('한글 파일은 시제품에서 1쪽 미리보기/텍스트 요약으로 표시됩니다'))
ok('HWPX 1쪽 썸네일 또는 본문 텍스트', (await rv.locator('[data-hwp-thumb]').count()) + (await rv.locator('[data-hwp-text]').count()) > 0)
const hwpxText = await rv.locator('[data-hwp-text]').innerText().catch(() => '')
ok('HWPX 본문 텍스트에 한글', /[가-힣]/.test(hwpxText), hwpxText.replace(/\n/g, ' ').slice(0, 60))
const checkSummary = await rv.locator('[data-check-summary]').innerText().catch(() => '')
ok('확인 사항 요약(12/12)', checkSummary.replace(/\s/g, '').includes('12/12'), checkSummary)
await rv.scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
const scroller = await rv.evaluateHandle((el) => {
  let p = el.parentElement
  while (p && !(p.scrollHeight > p.clientHeight + 40)) p = p.parentElement
  return p ?? document.scrollingElement
})
await page.screenshot({ path: '/workspace/downloads/careon-result-preview.png' })
await rv.locator('[data-result-section="result"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(400)
await page.screenshot({ path: '/workspace/downloads/careon-result-preview-pdf.png' })
await rv.locator('[data-result-section="check"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(400)
await page.screenshot({ path: '/workspace/downloads/careon-result-preview-check.png' })
await scroller.evaluate((el) => {
  el.scrollTop = 0
})
await page.waitForTimeout(300)

/* ── ④ 출력 — 인쇄 레이어에 통합 미리보기 전체 ── */
await page.getByRole('button', { name: /^출력$/ }).last().click()
await page.waitForTimeout(3000)
const printInfo = await page.evaluate(() => {
  const layer = document.querySelector('.print-layer')
  return {
    sections: [...(layer?.querySelectorAll('[data-print-section]') ?? [])].map((e) => e.getAttribute('data-print-section')),
    pages: layer?.querySelectorAll('.print-page').length ?? 0,
    imgs: layer?.querySelectorAll('img').length ?? 0,
  }
})
ok('인쇄물에 계획·결과·보고서·확인 사항', printInfo.sections.join('>') === '①>②>③>check', JSON.stringify(printInfo.sections))
ok('인쇄물 이미지(한글 썸네일·PDF 4쪽)', printInfo.imgs >= 4, `imgs=${printInfo.imgs}`)
await page.emulateMedia({ media: 'print' })
await page.keyboard.press('Escape')
await page.waitForTimeout(700)
await page.emulateMedia({ media: 'screen' })
await page.waitForTimeout(400)

/* ── ⑤ 2번 사업계획(902) — HWP 미리보기 ── */
ok('2번 지표 펼침', await expand(2))
const p2 = panel(2)
await p2.locator('[data-form-row="902"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(800)
const rv2 = page.locator('[data-result-view="902"]')
ok('902 결과 보기 열림', (await rv2.count()) === 1)
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
await p2.locator('[data-form-row="902"] button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(900)
const m2 = page.locator('.fixed.inset-0').last()
await m2.locator('input[data-attach-input="plan"]').setInputFiles(`${FILES}/사업계획서.hwp`)
await page.waitForTimeout(1600)
await m2.locator('input[data-attach-input="result"]').setInputFiles(`${FILES}/계획이미지.png`)
await page.waitForTimeout(1200)
await m2.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(1200)
await p2.locator('[data-form-row="902"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(3500)
const rv2b = page.locator('[data-result-view="902"]')
const t2 = await rv2b.innerText()
ok('HWP 안내 문구', t2.includes('한글 파일은 시제품에서'))
ok('HWP 1쪽 썸네일', (await rv2b.locator('[data-hwp-thumb]').count()) >= 1)
ok('HWP 본문 텍스트', (await rv2b.locator('[data-hwp-text]').count()) >= 1)
const hwpText = (await rv2b.locator('[data-hwp-text]').innerText().catch(() => '')).slice(0, 80)
ok('HWP 텍스트에 한글', /[가-힣]/.test(hwpText), hwpText.replace(/\n/g, ' '))
ok('이미지 첨부 렌더', (await rv2b.locator('img[src^="data:image"]').count()) >= 1)
await rv2b.locator('[data-result-section="plan"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(400)
await page.screenshot({ path: '/workspace/downloads/careon-result-hwp.png' })
await page.emulateMedia({ media: 'screen' })
await page.keyboard.press('Escape')
await page.waitForTimeout(600)

/* ── ⑤-1 4번 직원교육(915)·12번 시설안전(931·933)도 같은 흐름 ── */
ok('4번 지표 펼침', await expand(4))
const p4 = panel(4)
const b915 = await p4.locator('[data-form-row="915"] button').allInnerTexts()
ok('915 [결과 보기]', b915.some((t) => t.includes('결과 보기')))
await p4.locator('[data-form-row="915"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(700)
ok('915 결과 보기 — 16개 확인사항', (await page.locator('[data-result-view="915"] [data-check-row]').count()) === 16, `rows=${await page.locator('[data-result-view="915"] [data-check-row]').count()}`)
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
ok('12번 지표 펼침', await expand(12))
const p12 = panel(12)
const fsBtns = await p12.locator('[data-facility-safety] button').allInnerTexts()
ok('시설안전 931·933 [결과 보기]', fsBtns.filter((t) => t.includes('결과 보기')).length >= 2, fsBtns.join(' / '))

/* ── ⑥ 40지표 전체 — 필수 확인사항·감점 통합·결과 보기 적용 ── */
const noKickCard = []
const noReq = []
const resultForms = []
let items = 0
for (let no = 1; no <= 40; no++) {
  if (!(await rowOf(no).count())) continue
  await expand(no)
  const p = panel(no)
  if (!(await p.count())) continue
  items++
  if ((await p.locator('[data-required-checks]').count()) === 0) noReq.push(no)
  if ((await p.locator('[data-kick-card]').count()) > 0) noKickCard.push(no)
  const btns = await p.locator('[data-docs-card] button').allInnerTexts()
  if (btns.some((t) => t.includes('결과 보기'))) resultForms.push(no)
  await rowOf(no).click()
  await page.waitForTimeout(90)
}
ok('40지표 모두 필수 확인사항 카드', noReq.length === 0, `잔여=${noReq.join(',')} (확인 ${items}지표)`)
ok('감점 방지 별도 박스 0', noKickCard.length === 0, noKickCard.join(','))
console.log('INFO 결과 보기 버튼이 있는 지표:', resultForms.join(','))

ok('콘솔 오류 없음', errors.filter((e) => !/favicon|ResizeObserver/.test(e)).length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n== ${pass} PASS / ${fail} FAIL ==`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
