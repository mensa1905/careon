import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const PORT = 8182, ROOT = '/workspace/work/areumdaun-care'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch { res.writeHead(404); res.end('nf') }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

const visit = async (id, no) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ko-KR' })
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(`http://127.0.0.1:${PORT}/careon/`, { waitUntil: 'networkidle' })
  await p.getByLabel('아이디', { exact: true }).fill(id)
  await p.getByLabel('비밀번호').fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).first().click()
  await p.waitForTimeout(900)
  const s = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await s.fill(no)
  await p.waitForTimeout(300)
  const hit = await p.locator(`aside nav button[title^="${no} "]:visible`).count()
  if (!hit) { await ctx.close(); return { hit: 0, denied: true, errs } }
  await p.locator(`aside nav button[title^="${no} "]:visible`).first().click()
  await p.waitForTimeout(700)
  const txt = await p.locator('main').innerText()
  await ctx.close()
  return { hit, denied: txt.includes('접근 권한이 없습니다'), txt: txt.slice(0, 60), errs }
}
for (const [id, expect] of [['staff03', 'allow'], ['staff07', 'deny'], ['staff01', 'allow']]) {
  const r = await visit(id, '2-2')
  const denied = r.hit === 0 || r.denied
  ok(`${id} 2-2 ${expect === 'deny' ? '차단' : '접근'}`, expect === 'deny' ? denied : !denied, JSON.stringify({ hit: r.hit, denied: r.denied }))
}
/* 조리원도 2-4는 막히는지 */
const r4 = await visit('staff07', '2-4')
ok('staff07 2-4 차단', r4.hit === 0 || r4.denied, JSON.stringify({ hit: r4.hit }))
await browser.close(); server.close()
console.log(out.join('\n'))
