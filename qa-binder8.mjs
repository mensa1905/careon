import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const LIVE = process.env.LIVE === '1'
const PORT = 8154
const BASE = LIVE ? 'https://mensa1905.github.io/careon/' : `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const OUT = LIVE ? `${ROOT}/screenshots/binder-v2/live` : `${ROOT}/screenshots/binder-v2`
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = LIVE
  ? null
  : createServer(async (req, res) => {
      try {
        const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
        const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
        res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
        res.end(b)
      } catch {
        res.writeHead(404)
        res.end('nf')
      }
    })
if (server) await new Promise((r) => server.listen(PORT, '127.0.0.1', r))

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'ko-KR' })).newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(900)

async function openStep(no) {
  const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill(no)
  await page.waitForTimeout(350)
  await page.locator(`aside nav button[title^="${no} "]`).first().click()
  await page.waitForTimeout(800)
  await search.fill('')
  await page.waitForTimeout(200)
}

/* 1-1-1 입소 계약서 — 본문 펼침 + 작성/수정/서명 */
await openStep('1-1-1')
let body = await page.locator('main').innerText()
ok('1-1-1 계약서 본문 펼침', body.includes('장기요양급여 이용계약서') && body.includes('계약기간'))
ok('1-1-1 작성·수정 버튼', (await page.getByRole('button', { name: /^(작성|수정)$/ }).count()) > 0)
ok('1-1-1 보호자 서명 버튼', (await page.getByRole('button', { name: /보호자 서명/ }).count()) > 0)
ok('1-1-1 동의 완료 처리', (await page.getByRole('button', { name: /동의 완료 처리/ }).count()) > 0)
await page.screenshot({ path: `${OUT}/15-doc-contract.png` })

/* 1-1-3 서약서·동의서 — CCTV 포함 목록 */
await openStep('1-1-3')
body = await page.locator('main').innerText()
const labels = ['개인정보 수집·이용 및 제3자 제공 동의서', '초상권(사진·영상) 사용 동의서', '응급이송·응급처치 동의서', 'CCTV 촬영(영상정보처리기기) 동의서']
ok('1-1-3 동의서 4종 표시', labels.every((l) => body.includes(l)), labels.filter((l) => !body.includes(l)).join(','))
const cctv = page.locator('main button[title*="눌러서 본문 보기"]', { hasText: 'CCTV 촬영(영상정보처리기기) 동의서' }).first()
await cctv.click()
await page.waitForTimeout(500)
const cctvText = await page.locator('main').innerText()
ok('CCTV 본문 펼침', cctvText.includes('침실 4, 조리실 1') && cctvText.includes('영상정보처리기기'))
ok('CCTV 작성·서명 버튼', (await page.getByRole('button', { name: /^(작성|수정)$/ }).count()) > 0 && (await page.getByRole('button', { name: /보호자 서명/ }).count()) > 0)
const before = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
  return s.residents.find((r) => r.id === '어2')?.docs?.find((d) => d.key === 'cctv')?.state
})
/* CCTV 카드 안의 [작성] 버튼 — 카드 영역에서 찾는다 */
const cctvCard = page.locator('div', { has: page.locator('button', { hasText: 'CCTV 촬영(영상정보처리기기) 동의서' }) }).last()
const writeBtn = cctvCard.getByRole('button', { name: /^(작성|수정)$/ }).first()
if ((await writeBtn.count()) > 0) {
  await writeBtn.click()
  await page.waitForTimeout(700)
}
const after = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
  return s.residents.find((r) => r.id === '어2')?.docs?.find((d) => d.key === 'cctv')?.state
})
ok('CCTV 동의서 작성 저장', before !== '제공' && after === '제공', `${before} → ${after}`)
await page.screenshot({ path: `${OUT}/16-doc-cctv.png` })

/* 1-1-5 급여제공계획 — 본문 + 버튼 */
await openStep('1-1-5')
body = await page.locator('main').innerText()
ok('1-1-5 계획서 본문', body.includes('장기요양급여 제공계획서') && body.includes('필요영역'))
ok('1-1-5 서명·동의 버튼', (await page.getByRole('button', { name: /보호자 서명|동의 완료 처리/ }).count()) >= 2)
await page.screenshot({ path: `${OUT}/17-doc-plan.png` })

/* 1-1-3 메뉴 이름·표준약관 용어 정리 확인 */
const menuText = await page.locator('aside nav').innerText()
ok('메뉴에 “표준약관” 표기 없음', !menuText.includes('표준약관'))
const mainAll = await page.locator('main').innerText()
ok('본문에 “표준약관” 표기 없음', !mainAll.includes('표준약관'))

ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 4).join(' | '))
console.log(out.join('\n'))
await browser.close()
if (server) server.close()
