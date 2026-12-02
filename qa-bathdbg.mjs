import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const PORT = 8165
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
const s = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await s.fill('2-1'); await p.waitForTimeout(300)
await p.locator('aside nav button[title^="2-1 "]').first().click()
await p.waitForTimeout(900)
await s.fill('')
await p.getByRole('button', { name: /^수정$/ }).first().click()
await p.waitForTimeout(600)
const sel = p.getByLabel(/목욕 방법$/).first()
console.log('disabled?', await sel.isDisabled())
await sel.selectOption('샤워')
await p.waitForTimeout(500)
console.log('value after select:', await sel.inputValue())
console.log('storage:', await p.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
  return Object.keys(st.care).filter(k => k.startsWith('어2|')).map(k => [k, st.care[k].texts.bathMethod]).filter(x => x[1]).slice(0,3)
}))
await br.close(); server.close()
