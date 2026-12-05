import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8196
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
}
const overflowOf = (page) =>
  page.evaluate(`(() => {
    const d = document.documentElement
    const list = [...document.querySelectorAll('main *, [class*="card"], .fixed *')]
    let worst = 0, who = ''
    for (const el of list) {
      const r = el.getBoundingClientRect()
      if (r.right > d.clientWidth + 1) { const over = r.right - d.clientWidth; if (over > worst) { worst = over; who = (el.className || '').toString().slice(0, 40) } }
    }
    return { doc: d.scrollWidth - d.clientWidth, body: document.body.scrollWidth - d.clientWidth, worst: Math.round(worst), who }
  })()`)

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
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

async function openForm8Write(page) {
  const row3 = page.locator('button[aria-expanded]').filter({ hasText: '운영위원회' }).first()
  const expanded = await row3.getAttribute('aria-expanded')
  if (expanded !== 'true') {
    await row3.click()
    await page.waitForTimeout(500)
  }
  await page.getByRole('button', { name: /칸으로/ }).first().click()
  await page.waitForTimeout(900)
}

const FIX = '/workspace/work/areumdaun-care/qa/fixtures'
const FILES = [`${FIX}/운영위원회 회의록.hwp`, `${FIX}/2026_평가자료.pdf`, `${FIX}/회의사진.png`]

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
await openForm8Write(page)

const modal = page.locator('div.fixed.inset-0.z-50').last()
const box = modal.locator('[data-attach-box="eval"]')
ok('작성 모달 열림', await modal.isVisible())
ok('파일 첨부 구역 — 모달에서 보임(스크롤 없이)', await box.isVisible())

const boxPos = await box.boundingBox()
const tablePos = await modal.locator('table').first().boundingBox()
ok('파일 첨부 — 입력 칸 표보다 위(상단 배치)', !!boxPos && !!tablePos && boxPos.y < tablePos.y, `첨부 y=${Math.round(boxPos?.y ?? -1)} / 표 y=${Math.round(tablePos?.y ?? -1)}`)

const input = modal.locator('input[data-attach-input="eval"]')
const accept = await input.getAttribute('accept')
ok('모든 형식 허용 — accept 제한 없음', accept === null, `accept=${accept}`)
ok('여러 건 선택 — multiple', (await input.getAttribute('multiple')) !== null)
ok('버튼 문구 — 파일 첨부', await box.getByRole('button', { name: /파일 첨부/ }).first().isVisible())
const bodyText = (await modal.textContent()) || ''
ok('옛 표현(사진·PDF 고르기/붙임 파일) 사라짐', !/사진·PDF 고르기|붙임 파일/.test(bodyText))

await input.setInputFiles(FILES)
const toast3 = await page
  .getByText('파일 3건을 첨부했습니다.')
  .first()
  .waitFor({ state: 'visible', timeout: 6000 })
  .then(() => true)
  .catch(() => false)
ok('첨부 토스트 — "파일 3건을 첨부했습니다."', toast3)
await page.waitForTimeout(300)
const count = (await modal.locator('[data-attach-count]').textContent())?.trim()
ok('첨부 건수 3건', count === '3건', count || '')
const listText = (await box.textContent()) || ''
ok('HWP·PDF·PNG 세 건 목록 표시', /운영위원회 회의록\.hwp/.test(listText) && /2026_평가자료\.pdf/.test(listText) && /회의사진\.png/.test(listText), listText.replace(/\s+/g, ' ').slice(0, 120))
ok('형식 배지 HWP·PDF·PNG', /HWP/.test(listText) && /PDF/.test(listText) && /PNG/.test(listText))
const dl = await box.getByRole('button', { name: /내려받기/ }).count()
ok('내려받기 버튼 3개(내용도 보관)', dl === 3, `${dl}개`)
const idb = await page.evaluate(
  () =>
    new Promise((res) => {
      const req = indexedDB.open('careon_files')
      req.onsuccess = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('files')) return res(0)
        const c = db.transaction('files').objectStore('files').count()
        c.onsuccess = () => res(c.result)
        c.onerror = () => res(-1)
      }
      req.onerror = () => res(-1)
    }),
)
ok('IndexedDB(careon_files)에 파일 내용 보관', idb >= 3, `${idb}건`)

/* 서식 8 칸 순서 — 안건 → 회의 내용 → 결과 → 발언 요약 */
const heads = (await modal.locator('table').first().locator('tbody tr th').allTextContents()).map((t) => t.replace(/[\s*]/g, ''))
const idx = (w) => heads.findIndex((h) => h.includes(w))
const order = ['안건', '회의내용', '결과', '종사자대표발언요지', '보호자대표발언요지'].map(idx)
ok('서식 8 작성창 순서 — 안건→회의 내용→결과→발언 요약', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), `${order.join(' < ')} / ${heads.slice(0, 14).join(' | ')}`)

await page.screenshot({ path: '/workspace/downloads/careon-evalprep-attach-modal.png', fullPage: false })

/* 빼기 동작 */
await box.getByRole('button', { name: '빼기' }).first().click()
await page.waitForTimeout(400)
const count2 = (await modal.locator('[data-attach-count]').textContent())?.trim()
const listText2 = (await box.textContent()) || ''
ok('빼기 — 3건 → 2건', count2 === '2건', count2 || '')
ok('뺀 파일이 목록에서 사라짐', !/운영위원회 회의록\.hwp/.test(listText2), listText2.replace(/\s+/g, ' ').slice(0, 100))
const ovModal = await overflowOf(page)
ok('데스크톱 모달 가로 넘침 0px', ovModal.doc <= 0 && ovModal.body <= 0, JSON.stringify(ovModal))

await page.keyboard.press('Escape')
await page.waitForTimeout(500)

/* 서식 8 미리보기(종이) 순서 */
const titleEl = page.locator('span').filter({ hasText: '운영위원회 정기(수시) 회의록' }).first()
await titleEl.locator('xpath=../..').getByRole('button', { name: /출력/ }).first().click()
await page.waitForTimeout(800)
const issue = page.locator('div.fixed.inset-0.z-50').last()
await issue.getByRole('button', { name: /다음 · 빈칸 채우기/ }).click()
await page.waitForTimeout(500)
await issue.getByRole('button', { name: /^미리보기$/ }).click()
await page.waitForTimeout(900)
const paper = issue.locator('.print-page').first()
ok('서식 8 미리보기 종이 열림', await paper.isVisible())
const pHeads = (await paper.locator('table').first().locator('tbody tr th').allTextContents()).map((t) => t.replace(/[\s*]/g, ''))
const pIdx = (w) => pHeads.findIndex((h) => h.includes(w))
const pOrder = ['안건', '회의내용', '결과', '종사자대표발언요지', '보호자대표발언요지'].map(pIdx)
ok('서식 8 미리보기 순서 — 안건→회의 내용→결과→발언 요약', pOrder.every((v, i) => v >= 0 && (i === 0 || v > pOrder[i - 1])), `${pOrder.join(' < ')} / ${pHeads.slice(0, 14).join(' | ')}`)
await page.screenshot({ path: '/workspace/downloads/careon-evalprep-paper8-order.png', fullPage: false })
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
await openForm8Write(mpage)

const mmodal = mpage.locator('div.fixed.inset-0.z-50').last()
const mbox = mmodal.locator('[data-attach-box="eval"]')
ok('모바일 — 파일 첨부 구역 보임', await mbox.isVisible())
const mBoxPos = await mbox.boundingBox()
ok('모바일 — 파일 첨부 상단 노출(뷰포트 안)', !!mBoxPos && mBoxPos.y < 844, `y=${Math.round(mBoxPos?.y ?? -1)}`)
await mmodal.locator('input[data-attach-input="eval"]').setInputFiles([`${FIX}/2026_평가자료.pdf`])
await mpage.waitForTimeout(500)
const mcount = (await mmodal.locator('[data-attach-count]').textContent())?.trim()
ok('모바일 — 첨부 1건 반영', mcount === '1건', mcount || '')
const ov2 = await overflowOf(mpage)
ok('모바일 모달 가로 넘침 0px', ov2.doc <= 0 && ov2.body <= 0, JSON.stringify(ov2))
await mpage.screenshot({ path: '/workspace/downloads/careon-evalprep-attach-mobile.png', fullPage: false })

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log('\n--- RESULT ---')
console.log(out.filter((l) => l.startsWith('FAIL')).length ? out.filter((l) => l.startsWith('FAIL')).join('\n') : 'ALL PASS')
await browser.close()
server.close()
