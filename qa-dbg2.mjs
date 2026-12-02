import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const PORT = 8170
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
const p = await (await br.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'ko-KR' })).newPage()
await p.goto(`http://127.0.0.1:${PORT}/careon/`, { waitUntil: 'networkidle' })
await p.getByLabel('아이디', { exact: true }).fill('staff02')
await p.getByLabel('비밀번호').fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).first().click()
await p.waitForTimeout(900)
console.log('NAV>>>', (await p.locator('aside nav').innerText()).replace(/\n/g, ' | ').slice(0, 700))
const s = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await s.fill('1-1-3'); await p.waitForTimeout(300)
await p.locator('aside nav button[title^="1-1-3 "]').first().click()
await p.waitForTimeout(800); await s.fill('')
const btn = p.locator('main button', { hasText: '개인정보 수집·이용 및 제3자 제공 동의서' }).first()
console.log('btn count', await p.locator('main button', { hasText: '개인정보 수집·이용 및 제3자 제공 동의서' }).count())
await btn.click(); await p.waitForTimeout(600)
const t = await p.locator('main').innerText()
console.log('HAS 제15조:', t.includes('제15조'), '| HAS 제3자:', t.includes('제3자 제공'))
const idx = t.indexOf('개인정보 수집·이용 및 제3자 제공 동의서')
console.log(t.slice(idx, idx + 700))
await br.close(); server.close()
