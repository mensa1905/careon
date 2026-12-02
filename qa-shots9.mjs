import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const PORT = 8174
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
const page = await (await br.newContext({ viewport: { width: 1440, height: 1150 }, locale: 'ko-KR' })).newPage()
await page.goto(`http://127.0.0.1:${PORT}/careon/`, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(900)
const s = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()

/* 1) 좌측 메뉴 — 10. 부가서비스 없음 (1군 펼침) */
await page.locator('aside nav button', { hasText: '수급자관리' }).first().click()
await page.waitForTimeout(600)
await page.screenshot({ path: `${OUT}/28-menu-merged.png` })

/* 2) 1-1-2 인정서 파일·입력 */
await s.fill('1-1-2'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-1-2 "]').first().click()
await page.waitForTimeout(900); await s.fill('')
await page.screenshot({ path: `${OUT}/29-cert-panel.png` })

/* 3) 1-1-3 실제 동의서 — 개인정보 본문 펼침 */
await s.fill('1-1-3'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-1-3 "]').first().click()
await page.waitForTimeout(900); await s.fill('')
/* 개인정보 카드는 1-1-3 화면에서 기본으로 펼쳐져 있다 — 그대로 찍는다 */
await page.screenshot({ path: `${OUT}/30-privacy-real.png` })

/* 4) 1-1-1 약관 전문 */
await s.fill('1-1-1'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-1-1 "]').first().click()
await page.waitForTimeout(900); await s.fill('')
await page.locator('summary', { hasText: '약관 전문 보기' }).first().click()
await page.waitForTimeout(600)
await page.screenshot({ path: `${OUT}/31-contract-terms.png` })

/* 5) 1-7 호전현황 탭 */
await s.fill('1-7'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-7 "]').first().click()
await page.waitForTimeout(900); await s.fill('')
await page.getByRole('button', { name: /관절 · 욕창 호전현황/ }).first().click()
await page.waitForTimeout(700)
await page.screenshot({ path: `${OUT}/32-recovery-tab.png` })

await br.close(); server.close()
console.log('shots done')
