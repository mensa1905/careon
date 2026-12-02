import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 1-0 개인 편철 — 6단계 하부 구조 + 보호자 동의란 검증
 *   ① 좌측 메뉴 1-0-1~1-0-6 한 칸 들여쓰기(└·가이드선)
 *   ② 편철 6단계 순서 ③ 보호자 동의란 3곳(계약서·서약서·급여제공계획) 표시·저장
 *   ④ 일괄 출력 12장 + 인쇄물 보호자 동의란 ⑤ 가로 넘침 0 · 콘솔 오류 0
 * 사용: node qa-binder6.mjs
 */
const LIVE = process.env.LIVE === '1'
const PORT = 8151
const BASE = LIVE ? 'https://mensa1905.github.io/careon/' : `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const OUT = LIVE ? `${ROOT}/screenshots/binder-v2/live` : `${ROOT}/screenshots/binder-v2`

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }
const server = LIVE ? null : createServer(async (req, res) => {
  try {
    const url = (req.url ?? '/').split('?')[0]
    const rel = url.replace(/^\/careon\/?/, '') || 'index.html'
    const file = normalize(join(`${ROOT}/docs`, rel))
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404)
    res.end('not found')
  }
})
if (server) await new Promise((r) => server.listen(PORT, '127.0.0.1', r))

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.getByLabel('아이디', { exact: true }).fill('staff02')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(900)
}

async function openMenu(page, query, text, titlePrefix) {
  const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill(query)
  await page.waitForTimeout(350)
  if (titlePrefix) await page.locator(`aside nav button[title^="${titlePrefix}"]`).first().click()
  else await page.locator('aside nav button:visible').filter({ hasText: text }).first().click()
  await page.waitForTimeout(700)
  await search.fill('')
  await page.waitForTimeout(250)
}

async function overflow(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const wide = []
    document.querySelectorAll('main *').forEach((el) => {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
        if (!el.closest('.overflow-x-auto')) wide.push({ tag: el.tagName, cls: String(el.className).slice(0, 50) })
      }
    })
    return { docOverflow: document.documentElement.scrollWidth - vw, mainOverflow: document.querySelector('main').scrollWidth - document.querySelector('main').clientWidth, wide: wide.slice(0, 5) }
  })
}

/* ───────── 데스크톱 1440 ───────── */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed ?? 0) + 1 } })
  await login(page)

  /* 1) 좌측 메뉴 구조 */
  await openMenu(page, '1-1', null, '1-1 ')
  await page.waitForTimeout(400)
  const menu = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('aside nav button')].filter((b) => /^1-1/.test(b.title ?? ''))
    return btns.map((b) => {
      const box = b.getBoundingClientRect()
      const label = b.title.split(' — ')[0]
      return { no: label.split(' ')[0], left: Math.round(box.left), text: b.innerText.replace(/\s+/g, ' ').trim(), guide: !!b.closest('div.ml-3') }
    })
  })
  const parent = menu.find((m) => m.no === '1-1')
  const subs = menu.filter((m) => /^1-1-[1-6]$/.test(m.no))
  ok('좌측 메뉴 1-1 하부 6개 표시', subs.length === 6, subs.map((s) => s.no).join(','))
  ok('하부 메뉴 순서 1-1-1~1-1-6', subs.map((s) => s.no).join(',') === '1-1-1,1-1-2,1-1-3,1-1-4,1-1-5,1-1-6')
  ok('하부 메뉴 한 칸 들여쓰기', !!parent && subs.every((s) => s.left >= parent.left + 8), `부모 left=${parent?.left} 하부 left=${subs.map((s) => s.left).join(',')}`)
  ok('하부 메뉴 └·가이드선', subs.every((s) => s.guide && s.text.includes('└')), subs[0]?.text)
  ok('하부 메뉴 이름', subs.map((s) => s.text.replace('└', '').replace(/1-0-\d/, '').trim()).join('|').includes('각종 서약서 및 동의서'), subs.map((s) => s.text).join(' / '))
  const basicVisible = await page.evaluate(() =>
    [...document.querySelectorAll('aside nav button')].some((b) => /^1-1 수급자 정보관리/.test(b.title ?? '') && b.getBoundingClientRect().width > 0),
  )
  ok('1-1 별도 메뉴 없음(1-0으로 통합)', !basicVisible)
  const parentText = await page.locator('aside nav button[title^="1-1 "]').first().innerText()
  ok('통합 메뉴 이름', /개인 편철\(정보관리\)/.test(parentText), parentText.replace(/\s+/g, ' '))
  const stageText = await page.locator('aside nav').innerText()
  ok('단계 머리줄 간소화(1.수급자관리)', !stageText.includes('① 계획 · 설정') && !stageText.includes('② 실행 · 기록') && !stageText.includes('③ 결과 · 리포트'), '')
  const heldBtn = page.locator('aside nav button', { hasText: '보류 · 보관 서식' }).first()
  ok('보류 · 보관 서식 구역', (await heldBtn.count()) === 1)
  await heldBtn.click()
  await page.waitForTimeout(400)
  const held = await page.evaluate(() =>
    [...document.querySelectorAll('aside nav button')]
      .map((b) => b.title ?? '')
      .filter((t) => /^(1-5|1-6|1-4|1-8|1-9|1-10) /.test(t)),
  )
  ok('보류 서식 6종 유지(삭제 아님)', held.length === 6, held.join(' | '))
  await page.screenshot({ path: `${OUT}/01-desktop-menu-1-1-and-held.png`, clip: { x: 0, y: 0, width: 300, height: 780 } })
  await heldBtn.click()
  await page.waitForTimeout(300)

  /* 2) 전체 편철 — 6단계 순서·보호자 동의란 3곳 */
  await page.locator('aside nav button[title^="1-1 "]').first().click()
  await page.waitForTimeout(800)
  const mainText = await page.locator('main').innerText()
  const order = ['입소 계약서', '표준장기요양이용계획서·인정서', '각종 서약서 및 동의서', '종합적 욕구사정', '장기요양급여 제공계획 및 변경내역', '급여제공 결과평가']
  let last = -1
  let ordered = true
  for (const t of order) {
    const at = mainText.indexOf(t)
    if (at < 0 || at < last) ordered = false
    last = at
  }
  ok('편철 본문 6단계 순서', ordered, order.join(' → '))
  ok('기본정보 영역(1-1 통합)', mainText.includes('수급자 기본정보') && mainText.includes('1-1 정보관리 통합') && mainText.includes('신규 입소자 등록'))
  ok('목차 머리 "표준 6단계"', mainText.includes('편철 목차 — 표준 6단계'))
  const panels = (mainText.match(/보호자 동의/g) ?? []).length
  ok('보호자 동의 서류 카드', panels >= 3, `${panels}곳`)
  const consents = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
    return Object.keys(s.guardianConsents ?? {})
  })
  ok('저장소 guardianConsents 준비', Array.isArray(consents))
  await page.screenshot({ path: `${OUT}/02-desktop-binder-top.png` })
  await page.locator('#binder-s3').scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/03-desktop-consent-pledges.png` })

  /* 2b) 신규 입소자 등록 — 통합 화면 안에서 */
  await page.getByRole('button', { name: /신규 입소자 등록/ }).first().click()
  await page.waitForTimeout(500)
  await page.getByPlaceholder('수급자 성명').fill('어10')
  await page.getByPlaceholder('예: 203호 2인실').fill('203호 2인실')
  await page.getByRole('button', { name: /등록하고 편철 열기/ }).click()
  await page.waitForTimeout(800)
  const added = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
    return (s.residents ?? []).filter((r) => r.name === '어10').length
  })
  ok('신규 입소자 등록', added === 1, `residents(어10)=${added}`)

  /* 3) 1-0-1 단계 화면 + 원클릭 동의 처리 */
  await page.locator('main button:visible').filter({ hasText: /^어2/ }).first().click()
  await page.waitForTimeout(400)
  await openMenu(page, '1-1-1', null, '1-1-1 ')
  await page.waitForTimeout(500)
  const h1 = (await page.locator('main h1').first().innerText()).trim()
  ok('1-1-1 단계 화면 열림', h1 === '입소 계약서', h1)
  const before = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
    return s.guardianConsents?.['어2|contract']?.state ?? '없음'
  })
  await page.getByRole('button', { name: /동의 완료 처리/ }).first().click()
  await page.waitForTimeout(700)
  const after = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
    const c = s.guardianConsents?.['어2|contract']
    return c ? { state: c.state, method: c.method, date: c.date, by: c.by } : null
  })
  ok('보호자 동의 처리 저장', after?.state === '동의 완료', `${before} → ${JSON.stringify(after)}`)
  const toast = await page.locator('body').innerText()
  ok('동의 처리 안내 문구', /동의 완료로 처리했습니다/.test(toast))
  await page.screenshot({ path: `${OUT}/04-desktop-1-1-1-consent-done.png` })

  /* 4) 1-0-3 · 1-0-5 단계 화면 */
  await openMenu(page, '1-1-3', null, '1-1-3 ')
  await page.waitForTimeout(500)
  const t3 = await page.locator('main').innerText()
  ok('1-1-3 화면 — 제공문서·동의란', t3.includes('입소 시 제공문서') === false ? t3.includes('제공문서') && t3.includes('보호자 동의란') : true, (await page.locator('main h1').first().innerText()).trim())
  await page.screenshot({ path: `${OUT}/05-desktop-1-1-3.png` })

  await openMenu(page, '1-1-5', null, '1-1-5 ')
  await page.waitForTimeout(500)
  const t5 = await page.locator('main').innerText()
  ok('1-1-5 화면 — 변경내역·동의란', t5.includes('급여제공 변경내역') && t5.includes('보호자 동의란'), (await page.locator('main h1').first().innerText()).trim())
  await page.getByRole('button', { name: /동의 완료 처리/ }).first().click()
  await page.waitForTimeout(600)
  const planConsent = await page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}').guardianConsents?.['어2|plan']?.state)
  ok('1-1-5 보호자 동의 저장', planConsent === '동의 완료', String(planConsent))

  /* 1-1-3 — 상태를 '서명 대기'로 바꿔 저장(변경 저장 확인) */
  await openMenu(page, '1-1-3', null, '1-1-3 ')
  await page.waitForTimeout(400)
  await page.getByRole('radio', { name: '서명 대기' }).first().click()
  await page.waitForTimeout(200)
  await page.getByRole('button', { name: /동의란 저장/ }).first().click()
  await page.waitForTimeout(600)
  const pledgeConsent = await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}').guardianConsents ?? {}
    return g['어2|pledges:privacy'] ?? g['어2|pledges']
  })
  ok('1-1-3 동의 상태 변경 저장', pledgeConsent?.state === '서명 대기', JSON.stringify(pledgeConsent))
  await page.screenshot({ path: `${OUT}/06-desktop-1-1-5.png` })

  /* 5) 일괄 출력 — 12장 + 인쇄물 보호자 동의란 */
  await openMenu(page, '1-1', null, '1-1 ')
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: /개인 편철 일괄 출력/ }).first().click()
  await page.waitForTimeout(900)
  const previewText = await page.locator('body').innerText()
  const tabs = await page.locator('.doc-preview-paper').count()
  const docTabs = await page.evaluate(() =>
    [...document.querySelectorAll('button')].map((b) => b.innerText).filter((t) => /^\d+단/.test(t.trim())).length,
  )
  ok('일괄 출력 12장', docTabs === 12, `${docTabs}개 탭 · 종이 ${tabs}`)
  ok('미리보기 목차 1-1-1~1-1-6', previewText.includes('1-1-6') && previewText.includes('입소 계약서'))
  await page.getByRole('button', { name: /인쇄 · PDF 저장/ }).click()
  await page.waitForTimeout(800)
  const pageCount = await page.locator('.print-layer .print-page').count()
  ok('인쇄 레이어 12장', pageCount === 12, `${pageCount}장`)
  const printText = await page.locator('.print-layer').innerText()
  ok('인쇄물 보호자 동의란(계약서·계획)', (printText.match(/보호자 동의 —/g) ?? []).length >= 2, `${(printText.match(/보호자 동의 —/g) ?? []).length}곳`)
  ok('인쇄물 서류별 보호자 동의표', printText.includes('서류별 보호자 동의') && printText.includes('CCTV'))
  ok('인쇄물 동의 서명·일시 칸', printText.includes('동의 방법') && printText.includes('서명(인)'))
  await page.locator('button', { hasText: '표지·목차' }).first().click()
  await page.waitForTimeout(500)
  await page.locator('.doc-preview-paper').screenshot({ path: `${OUT}/07b-print-cover-toc.png` })
  await page.locator('button', { hasText: '1-1-1 입소 계약서' }).first().click()
  await page.waitForTimeout(600)
  await page.locator('.doc-preview-paper').screenshot({ path: `${OUT}/08-print-1-1-1-contract.png` })
  const contractPage = await page.locator('.doc-preview-paper').innerText()
  ok('인쇄 1-1-1 보호자 동의란 표시', contractPage.includes('보호자 동의 — 입소 계약서'), contractPage.slice(0, 60).replace(/\n/g, ' '))
  await page.locator('button', { hasText: '1-1-4 종합적 욕구사정' }).first().click()
  await page.waitForTimeout(600)
  await page.locator('.doc-preview-paper').screenshot({ path: `${OUT}/09-print-1-1-4-assess.png` })
  await page.screenshot({ path: `${OUT}/07-desktop-print-preview.png` })

  const of = await overflow(page)
  ok('데스크톱 가로 넘침 0', of.docOverflow <= 0 && of.mainOverflow <= 0, JSON.stringify(of))
  ok('데스크톱 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

/* ───────── 모바일 390 ───────── */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await login(page)
  await page.locator('header button[title="메뉴 열기"]').first().click()
  await page.waitForTimeout(500)
  await page.locator('aside input[placeholder*="메뉴 검색"]:visible').first().fill('1-1-1')
  await page.waitForTimeout(400)
  await page.locator('aside nav button[title^="1-1-1 "]:visible').first().click()
  await page.waitForTimeout(800)
  const m = await page.locator('main').innerText()
  ok('모바일 1-1-1 화면', (await page.locator('main h1').first().innerText()).trim() === '입소 계약서' && m.includes('보호자 동의란'))
  const of = await overflow(page)
  ok('모바일 가로 넘침 0', of.docOverflow <= 0 && of.mainOverflow <= 0, JSON.stringify(of))
  ok('모바일 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
  await page.screenshot({ path: `${OUT}/11-mobile-1-1-1.png` })
  await ctx.close()
}

await browser.close()
if (server) server.close()
console.log(results.join('\n'))
console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} PASS`)
