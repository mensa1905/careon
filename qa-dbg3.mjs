import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const PORT = 8176
const ROOT = '/workspace/work/areumdaun-care'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch { res.writeHead(404); res.end('nf') }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await br.newContext({ viewport: { width: 1440, height: 1150 }, locale: 'ko-KR' })).newPage()
await page.goto(`http://127.0.0.1:${PORT}/careon/`, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(900)
const s = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await s.fill('1-1-3'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-1-3 "]').first().click()
await page.waitForTimeout(900); await s.fill('')
console.log('before click, 문서 본문?', (await page.locator('main').innerText()).includes('문서 본문'))
const priv = page.locator('main button[title*="눌러서 본문 보기"]', { hasText: '개인정보 수집·이용 및 제3자 제공 동의서' }).first()
await page.evaluate(() => {
  const b = [...document.querySelectorAll('main button')].find((x) => x.getAttribute('title')?.includes('개인정보 수집') && x.getAttribute('title')?.includes('눌러서 본문 보기'))
  b?.click()
})
await page.waitForTimeout(600)
console.log('after click, 문서 본문?', (await page.locator('main').innerText()).includes('문서 본문'))
await page.waitForTimeout(1500)
console.log('after 1.9s, 접기?', (await page.locator('main').innerText()).includes('본문 접기'))
/** 주변에서 상태 갱신이 일어나는지 확인 — 카드 수 */
console.log('cards:', await page.locator('main button[title*="눌러서 본문 보기"], main button[title*="본문 접기"]').count())
await br.close(); server.close()
