import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const PORT = 8157
const ROOT = '/workspace/work/areumdaun-care'
const OUT = `${ROOT}/screenshots/binder-v2`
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
await p.locator('aside nav button[title^="1."]').first().click()
await p.waitForTimeout(300)
await p.locator('aside nav button[title^="1-1-3 "]').first().click()
await p.waitForTimeout(900)
await p.screenshot({ path: `${OUT}/18-pledges-list.png` })
/* 인쇄 1-1-3 */
await p.getByRole('button', { name: /개인 편철 일괄 출력/ }).first().click()
await p.waitForTimeout(900)
await p.locator('button', { hasText: '1-1-3 서약서·동의서' }).first().click()
await p.waitForTimeout(700)
await p.locator('.doc-preview-paper').screenshot({ path: `${OUT}/19-print-1-1-3.png` })
const t = await p.locator('.doc-preview-paper').innerText()
console.log('print has CCTV:', t.includes('CCTV'), '| rows:', (t.match(/동의 완료|미동의/g) ?? []).length)
await br.close()
server.close()
