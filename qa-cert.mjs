import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const PORT = 8172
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
const page = await (await br.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'ko-KR' })).newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

await page.goto(`http://127.0.0.1:${PORT}/careon/`, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(900)
const s = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await s.fill('1-1-2'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-1-2 "]').first().click()
await page.waitForTimeout(900)
await s.fill('')

let t = await page.locator('main').innerText()
ok('1-1-2 인정서 파일 영역', t.includes('공단 발행 인정서·표준이용계획서') && t.includes('파일 올리기'))

/* 스캔 이미지 업로드 */
await page.locator('input[type=file]').first().setInputFiles(`${ROOT}/screenshots/upload-sample.png`)
await page.waitForTimeout(1200)
t = await page.locator('main').innerText()
ok('파일 등록됨', t.includes('파일 등록됨') && t.includes('upload-sample.png'))

/* 인정 정보 저장 */
await page.getByLabel('급여종류').first().selectOption('시설급여(노인요양공동생활가정)')
await page.getByLabel('표준이용계획 핵심 내용').first().fill('주 5일 통원, 신체활동 지원 주 3회, 인지활동 주 2회')
await page.getByLabel('인정번호').first().fill('2026-0000123')
await page.getByRole('button', { name: /인정서 정보 저장/ }).first().click()
await page.waitForTimeout(700)

/* 새로고침 후 유지 */
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const saved = await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
  const d = st.certDocs?.['어2']
  return { hasFile: !!d?.dataUrl, serviceType: d?.serviceType, summary: d?.summary, certNo: st.residents?.find((r) => r.id === '어2')?.certNo }
})
ok('파일·정보 저장 유지', saved.hasFile && saved.serviceType === '시설급여(노인요양공동생활가정)' && saved.certNo === '2026-0000123', JSON.stringify(saved).slice(0, 160))
await page.screenshot({ path: `${OUT}/27-cert-file.png` })
ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(out.join('\n'))
await br.close(); server.close()
