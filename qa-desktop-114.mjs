import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const ROOT = process.env.ROOT ?? '/workspace/work/careon-114-sandbox/dist-114'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = createServer(async (req, res) => { try { const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'; const b = await readFile(normalize(join(ROOT, rel))); res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' }); res.end(b) } catch { res.writeHead(404); res.end('nf') } })
await new Promise((r) => server.listen(8170, '127.0.0.1', r))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })).newPage()
page.setDefaultTimeout(20000)
const errs = []; page.on('pageerror', (e) => errs.push(e.message))
const ok = (n, c, x = '') => console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
await page.goto('http://127.0.0.1:8170/careon/', { waitUntil: 'load' })
await page.waitForSelector('input')
const inp = page.locator('input'); await inp.nth(0).fill('staff02'); await inp.nth(1).fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click({ noWaitAfter: true }); await page.waitForTimeout(1200)
const ack = page.getByRole('button', { name: /^확인$/ }); if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(500) }
const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await search.fill('1-1-4'); await page.waitForTimeout(400)
await page.locator('aside nav button[title^="1-1-4 "]').first().click(); await page.waitForTimeout(1000)
const m = await page.evaluate(() => {
  const grid = [...document.querySelectorAll('main div')].find((d) => d.className.includes('grid-cols-1') && d.textContent?.includes('수급자'))
  const rail = [...document.querySelectorAll('main div')].find((d) => d.className.includes('grid-cols-2') && d.textContent?.includes('표준장기요양이용계획서'))
  return { gridCols: grid ? getComputedStyle(grid).gridTemplateColumns : 'none', railCols: rail ? getComputedStyle(rail).gridTemplateColumns : 'none', docOverflow: document.documentElement.scrollWidth - window.innerWidth }
})
ok('데스크톱 기본정보 4열', (m.gridCols.split(' ').length === 4), m.gridCols)
ok('데스크톱 문서 타일 6열', m.railCols.split(' ').length === 6, m.railCols)
ok('데스크톱 가로 넘침 0', m.docOverflow <= 0, String(m.docOverflow))
ok('페이지 오류 0', errs.length === 0, errs.slice(0, 3).join(' | '))
await page.screenshot({ path: '/workspace/downloads/careon-114-desktop.png' })
await browser.close(); server.close()
