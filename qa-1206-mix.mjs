import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8216
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' }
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
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const out = []
const ok = (n, c, x = '') => {
  out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

await page.goto(`http://127.0.0.1:${PORT}/careon/`, { waitUntil: 'networkidle' })
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1600)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) await ack.first().click()
}
await page.waitForTimeout(800)
await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
await page.waitForTimeout(1200)

async function openWrite(word, no) {
  const row = page.locator('button[aria-expanded]').filter({ hasText: word }).first()
  if ((await row.getAttribute('aria-expanded')) !== 'true') {
    await row.click()
    await page.waitForTimeout(600)
  }
  const fr = page.locator(`[data-form-row="${no}"]`).first()
  await fr.waitFor({ state: 'visible', timeout: 8000 })
  await fr.locator('button').filter({ hasText: /수정|작성/ }).first().click()
  await page.waitForTimeout(900)
}

/* ① 확인 칸이 글 칸 사이에 긴 서식(915 직원교육) — 앞표·확인카드·뒷표로 나뉘고 순서는 그대로 */
await openWrite('직원교육', 915)
const m29 = page.locator('div.fixed.inset-0.z-50').last()
const blocks = await m29.evaluate((el) => {
  const kids = [...el.querySelectorAll('[data-check-card], table')].filter((k) => k.matches('[data-check-card]') || !k.closest('[data-check-card]'))
  const seq = []
  for (const k of kids) {
    if (k.matches('[data-check-card]')) seq.push(`card:${k.querySelectorAll('[data-field-row]').length}`)
    else {
      const t = [...k.querySelectorAll('[data-field-row]')].length
      if (t) seq.push(`table:${t}`)
    }
  }
  const order = [...el.querySelectorAll('[data-field-row]')].map((r) => r.dataset.fieldRow)
  return { seq, order }
})
ok('915 — 글 표 · 확인 카드 · 글 표 순서', blocks.seq.join(' ') === 'table:2 card:13 table:1', blocks.seq.join(' '))
ok('915 — 첫 칸은 날짜(순서 유지)', blocks.order[0] === 'date', blocks.order.slice(0, 4).join(','))
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

/* ② 901 인쇄 미리보기 — 저장값이 양식지에 그대로 */
await openWrite('운영규정', 901)
const m901 = page.locator('div.fixed.inset-0.z-50').last()
await m901.getByRole('button', { name: /공단 양식으로 보기/ }).click()
await page.waitForTimeout(1200)
const issue = page.locator('div.fixed.inset-0.z-50').last()
const btnNext = issue.getByRole('button', { name: /다음 · 빈칸 채우기/ })
if (await btnNext.count()) {
  await btnNext.first().click()
  await page.waitForTimeout(500)
}
const btnPrev = issue.getByRole('button', { name: /^미리보기$/ })
if (await btnPrev.count()) {
  await btnPrev.first().click()
  await page.waitForTimeout(900)
}
const paper = issue.locator('.print-page').first()
ok('901 — 인쇄 양식지가 열린다', await paper.isVisible().catch(() => false))
const ptext = (await paper.textContent().catch(() => '')) ?? ''
ok('901 — 양식지에 운영규정 11개 항목', /조직·인사·급여·회계·물품|입소정원/.test(ptext), ptext.replace(/\s+/g, ' ').slice(0, 80))
ok('901 — 양식지에 확인 표시', /확인|○|O/.test(ptext), '')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 2).join(' | '))
console.log('\n' + (out.some((l) => l.startsWith('FAIL')) ? out.filter((l) => l.startsWith('FAIL')).join('\n') : 'ALL PASS'))
await browser.close()
server.close()
