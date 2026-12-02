import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 1-1 개인 편철 — 편철 안에서 바로 작성·수정 검증
 *  · 좌측 메뉴에 1-3·1-3-1·1-3-2 중복 메뉴가 없는지
 *  · 1-1-1~1-1-6 각 단계에서 [수정]→입력→[저장]이 그 화면 안에서 되는지(화면 이동 없음)
 *  · 기본정보/단계 카드의 '이 자리에서 작성·수정' 펼침
 */
const LIVE = process.env.LIVE === '1'
const PORT = 8153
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
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const results = []
const ok = (n, c, x = '') => results.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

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
  await page.waitForTimeout(250)
}

/* 1) 중복 메뉴 제거 */
await page.locator('aside nav button[title^="1."]').first().click()
await page.waitForTimeout(500)
const menuTitles = await page.evaluate(() => [...document.querySelectorAll('aside nav button')].map((b) => b.title ?? ''))
ok('1-1·1-7·1-11·1-12·1-2·1-13 메뉴 유지', ['1-1 ', '1-7 ', '1-11 ', '1-12 ', '1-2 ', '1-13 '].every((p) => menuTitles.some((t) => t.startsWith(p))))
const dup = menuTitles.filter((t) => /^1-3(\s|-1\s|-2\s)/.test(t))
ok('1-3·1-3-1·1-3-2 메뉴 숨김', dup.length === 0, dup.join(' | '))
ok('1-1 하부 6단계 유지', menuTitles.filter((t) => /^1-1-[1-6] /.test(t)).length === 6)

/* 2) 단계별 편철 안 작성·수정 */
const steps = [
  ['1-1-1', '입소 계약서'],
  ['1-1-2', '표준장기요양이용계획서·인정서'],
  ['1-1-3', '각종 서약서 및 동의서'],
  ['1-1-4', '종합적 욕구사정'],
  ['1-1-5', '장기요양급여 제공계획 및 변경내역'],
  ['1-1-6', '급여제공 결과평가'],
]
for (const [no, title] of steps) {
  await openStep(no)
  const h1 = (await page.locator('main h1').first().innerText()).trim()
  ok(`${no} 화면 진입`, h1 === title, h1)
  const toolbar = page.getByRole('button', { name: /^(수정|작성하기)$/ }).first()
  const hasToolbar = (await toolbar.count()) > 0
  ok(`${no} 편집 도구 있음`, hasToolbar, hasToolbar ? '' : '수정 버튼 없음')
  if (!hasToolbar) continue
  await toolbar.click()
  await page.waitForTimeout(500)
  const enabled = await page.evaluate(() => {
    const main = document.querySelector('main')
    if (!main) return 0
    return [...main.querySelectorAll('input, textarea, select')].filter((el) => !el.disabled && el.offsetParent !== null).length
  })
  ok(`${no} 수정 모드에서 입력칸 열림`, enabled > 0, `${enabled}칸`)
  const saveBtn = page.getByRole('button', { name: /^저장$/ }).first()
  if ((await saveBtn.count()) > 0) {
    await saveBtn.click()
    await page.waitForTimeout(700)
  }
  const h1after = (await page.locator('main h1').first().innerText()).trim()
  ok(`${no} 저장해도 화면 그대로`, h1after === h1 && h1 === title, `${h1} → ${h1after}`)
  if (no === '1-1-1' || no === '1-1-4' || no === '1-1-5') {
    await page.screenshot({ path: `${OUT}/12-inline-${no}.png` })
  }
}

/* 3) 기본정보 카드 안에서 수정 */
await openStep('1-1')
await page.waitForTimeout(400)
await page.getByRole('button', { name: /기본정보 수정/ }).first().click()
await page.waitForTimeout(600)
const inlineBasic = await page.locator('main').innerText()
ok('기본정보 이 자리에서 열림', inlineBasic.includes('기소정보') || inlineBasic.includes('기초정보'), '')
ok('기본정보 화면 이동 없음', (await page.locator('main h1').first().innerText()).includes('개인 편철'))
const basicEdit = page.getByRole('button', { name: /^(수정|작성하기)$/ }).first()
if ((await basicEdit.count()) > 0) {
  await basicEdit.click()
  await page.waitForTimeout(400)
  const en = await page.evaluate(() => [...document.querySelectorAll('main input')].filter((el) => !el.disabled && el.offsetParent !== null).length)
  ok('기본정보 수정 모드 입력칸', en > 0, `${en}칸`)
  await page.getByRole('button', { name: /^저장$/ }).first().click().catch(() => {})
  await page.waitForTimeout(500)
}
await page.screenshot({ path: `${OUT}/13-inline-basic.png` })

/* 4) 전체 편철 카드에서 '이 자리에서 작성·수정' */
await openStep('1-1')
await page.waitForTimeout(500)
const toggles = await page.locator('main button', { hasText: '이 자리에서 작성·수정' }).count()
ok('전체 편철에 자리내 작성 버튼', toggles >= 6, `${toggles}개`)
await page.locator('main button', { hasText: '이 자리에서 작성·수정' }).first().click()
await page.waitForTimeout(600)
const expanded = await page.locator('main').innerText()
ok('카드 안 편집 펼침', expanded.includes('이 자리에서 작성·수정 —') || (await page.locator('main button', { hasText: '수정' }).count()) > 0)

/* 5) 모바일 390 — 편철 안 편집 */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR' })
const mp = await mctx.newPage()
const merr = []
mp.on('pageerror', (e) => merr.push(e.message))
mp.on('console', (m) => { if (m.type() === 'error') merr.push(m.text()) })
await mp.goto(BASE, { waitUntil: 'networkidle' })
await mp.getByLabel('아이디', { exact: true }).fill('staff02')
await mp.getByLabel('비밀번호').fill('0000')
await mp.getByRole('button', { name: /^로그인$/ }).first().click()
await mp.waitForTimeout(900)
await mp.locator('header button[title="메뉴 열기"]').first().click()
await mp.waitForTimeout(500)
await mp.locator('aside input[placeholder*="메뉴 검색"]:visible').first().fill('1-1-4')
await mp.waitForTimeout(400)
await mp.locator('aside nav button[title^="1-1-4 "]:visible').first().click()
await mp.waitForTimeout(900)
const mEdit = await mp.getByRole('button', { name: /^(수정|작성하기)$/ }).count()
ok('모바일 1-1-4 편집 도구', mEdit > 0, `${mEdit}개`)
const mof = await mp.evaluate(() => {
  const main = document.querySelector('main')
  return { doc: document.documentElement.scrollWidth - window.innerWidth, main: main.scrollWidth - main.clientWidth }
})
ok('모바일 가로 넘침 0', mof.doc <= 0 && mof.main <= 0, JSON.stringify(mof))
ok('모바일 콘솔 오류 0', merr.length === 0, merr.slice(0, 3).join(' | '))
await mp.screenshot({ path: `${OUT}/14-mobile-inline-1-1-4.png` })
await mctx.close()

ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 4).join(' | '))
console.log(results.join('\n'))
await browser.close()
if (server) server.close()
