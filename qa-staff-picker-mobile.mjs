import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8931/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const errors = []
const ok = (n, c, x = '') => {
  out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const login = page.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1800)
    const ack = page.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(400) }
  }
}

const sessionOf = (page) => page.evaluate(() => {
  for (const k of Object.keys(localStorage)) {
    if (!/careon|areumdaun|care/i.test(k)) continue
    try {
      const v = JSON.parse(localStorage.getItem(k))
      const s = v?.state ?? v
      if (s?.session) return { key: k, session: s.session }
    } catch {}
  }
  return null
})

/* ───────── 모바일 390×844 ───────── */
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
page.on('pageerror', (e) => errors.push(e.message))
await login(page)
await page.waitForTimeout(600)

const trig = page.locator('[data-staff-picker="1"]')
ok('390px: 헤더에 직원 전환 버튼 보임', (await trig.isVisible().catch(() => false)), '')
const geo390 = await page.evaluate(() => {
  const h = document.querySelector('header')
  return { docSw: document.documentElement.scrollWidth, docCw: document.documentElement.clientWidth, headSw: h?.scrollWidth, headCw: h?.clientWidth }
})
ok('390px: 가로 넘침 없음(문서)', geo390.docSw <= geo390.docCw + 2, JSON.stringify(geo390))
ok('390px: 가로 넘침 없음(헤더)', geo390.headSw <= geo390.headCw + 1, JSON.stringify(geo390))

const before = await sessionOf(page)
await trig.click()
await page.waitForTimeout(500)
const sheet = page.getByRole('dialog', { name: '직원 전환' })
ok('직원 배지 탭 → 직원 목록(바텀시트) 열림', await sheet.isVisible())
const opts = await page.locator('[data-staff-option]').count()
ok('직원 목록 7명 표시', opts === 7, `options=${opts}`)
ok('지금 접속 직원 표시(접속 중)', (await sheet.getByText('접속 중').count()) === 1)
ok('이름·직책 함께 표시(최은정 · 요양보호사)', (await sheet.getByText('최은정', { exact: true }).count()) === 1 && (await sheet.getByText('요양보호사', { exact: true }).count()) >= 1)
await page.screenshot({ path: '/workspace/downloads/careon-mobile-staff-picker.png' })

/* 다른 직원(최은정·요양보호사)으로 전환 */
await page.locator('[data-staff-option="직6"]').click()
await page.waitForTimeout(900)
ok('전환 후 시트 닫힘', (await sheet.isVisible().catch(() => false)) === false)
const after = await sessionOf(page)
ok('세션 직원 변경(직1 → 직6)', after?.session?.userId === '직6', JSON.stringify({ before: before?.session?.userId, after: after?.session?.userId }))
const flash = await page.getByText(/계정으로 전환했습니다/).count()
ok('전환 안내 문구 표시', flash >= 1, '')
const trigLabel = await trig.getAttribute('aria-label')
ok('헤더 직원 버튼이 최은정으로 바뀜(도움말에 이름)', (trigLabel ?? '').includes('최은정'), String(trigLabel))
ok('전환 직책(요양보호사)으로 화면 열림 — 요양급여 권한 확인', (await page.getByText('일일 현황').count()) >= 1)

/* 다시 열어 현재 직원이 접속 중으로 표시되는지 */
await trig.click()
await page.waitForTimeout(400)
const cur = await page.locator('[data-staff-option="직6"]').getAttribute('aria-current')
ok('다시 열면 최은정이 접속 중', cur === 'true', String(cur))

/* 배경 탭으로 닫기 */
await page.mouse.click(195, 80)
await page.waitForTimeout(400)
ok('배경 탭으로 닫힘', (await sheet.isVisible().catch(() => false)) === false)

/* 닫기 버튼 */
await trig.click(); await page.waitForTimeout(300)
await sheet.getByRole('button', { name: '닫기' }).click(); await page.waitForTimeout(300)
ok('닫기(×) 버튼으로 닫힘', (await sheet.isVisible().catch(() => false)) === false)

/* ───────── 좁은 화면 360×800 ───────── */
const ctx2 = await browser.newContext({ viewport: { width: 360, height: 800 }, locale: 'ko-KR', isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const p2 = await ctx2.newPage()
p2.setDefaultTimeout(20000)
p2.on('pageerror', (e) => errors.push(e.message))
await login(p2)
await p2.waitForTimeout(600)
const geo360 = await p2.evaluate(() => {
  const h = document.querySelector('header')
  const t = document.querySelector('[data-staff-picker="1"]')?.getBoundingClientRect()
  const x = document.querySelector('header [aria-label="로그아웃"]')?.getBoundingClientRect()
  return {
    docSw: document.documentElement.scrollWidth, docCw: document.documentElement.clientWidth,
    headSw: h?.scrollWidth, headCw: h?.clientWidth,
    trig: t && { left: Math.round(t.left), right: Math.round(t.right), w: Math.round(t.width) },
    out: x && { left: Math.round(x.left), right: Math.round(x.right), w: Math.round(x.width) },
  }
})
ok('360px: 가로 넘침 없음(문서)', geo360.docSw <= geo360.docCw + 2, JSON.stringify(geo360))
ok('360px: 가로 넘침 없음(헤더)', geo360.headSw <= geo360.headCw + 1, JSON.stringify(geo360))
ok('360px: 직원 버튼·로그아웃 겹치지 않음', !!geo360.trig && !!geo360.out && geo360.trig.right <= geo360.out.left + 0.5, JSON.stringify({ trig: geo360.trig, out: geo360.out }))
ok('360px: 직원 버튼이 화면 안', !!geo360.trig && geo360.trig.left >= 0 && geo360.trig.right <= 360, JSON.stringify(geo360.trig))
await p2.locator('[data-staff-picker="1"]').click()
await p2.waitForTimeout(500)
ok('360px: 시트 열림', await p2.getByRole('dialog', { name: '직원 전환' }).isVisible())
const sheet1360 = await p2.evaluate(() => {
  const d = document.querySelector('[role="dialog"][aria-label="직원 전환"]')
  const b = d?.querySelector('.absolute.inset-x-0.bottom-0')
  return { sw: d?.scrollWidth, cw: d?.clientWidth, bw: b?.getBoundingClientRect().width }
})
ok('360px: 시트 가로 넘침 없음', sheet1360.sw <= sheet1360.cw + 1, JSON.stringify(sheet1360))
await p2.screenshot({ path: '/workspace/downloads/careon-mobile-staff-picker-360.png' })
/* 김미숙(직3)으로 전환 */
await p2.locator('[data-staff-option="직3"]').click()
await p2.waitForTimeout(800)
const s360 = await sessionOf(p2)
ok('360px: 김미숙으로 전환', s360?.session?.userId === '직3', JSON.stringify(s360?.session))

/* ───────── 데스크톱 회귀 1280 ───────── */
const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR' })
const p3 = await ctx3.newPage()
p3.setDefaultTimeout(20000)
p3.on('pageerror', (e) => errors.push(e.message))
await login(p3)
await p3.waitForTimeout(500)
const sel = p3.locator('header select[aria-label="접속 직원·직책 전환"]')
ok('데스크톱: 기존 직원 select 보임', await sel.isVisible())
ok('데스크톱: 모바일 직원 버튼 숨김', !(await p3.locator('[data-staff-picker="1"]').isVisible()))
await sel.selectOption('직6')
await p3.waitForTimeout(600)
const d = await sessionOf(p3)
ok('데스크톱: select 전환 정상(직6)', d?.session?.userId === '직6', JSON.stringify(d?.session?.userId))

/* ───────── 직원이 많은 회원사(검색) · 잠금 계정 ───────── */
const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const p4 = await ctx4.newPage()
p4.setDefaultTimeout(20000)
p4.on('pageerror', (e) => errors.push(e.message))
await login(p4)
await p4.evaluate(() => {
  const key = 'areumdaun-care-v33'
  const s = JSON.parse(localStorage.getItem(key))
  s.staff[2].locked = true // 김미숙
  const base = s.staff[2]
  for (const [id, name, roles] of [['직A', '정하늘', ['간호조무사']], ['직B', '오세라', ['요양보호사']], ['직C', '문지훈', ['조리원']]]) {
    s.staff.push({ ...base, id, name, roles, locked: false })
  }
  localStorage.setItem(key, JSON.stringify(s))
})
await p4.reload({ waitUntil: 'networkidle' })
await p4.waitForTimeout(800)
await p4.locator('[data-staff-picker="1"]').click()
await p4.waitForTimeout(400)
ok('직원 10명: 시트에 찾기 입력 보임', await p4.getByLabel('직원 찾기').isVisible())
ok('직원 10명: 전원 나열', (await p4.locator('[data-staff-option]').count()) === 10, String(await p4.locator('[data-staff-option]').count()))
const lockedRow = p4.locator('[data-staff-option="직3"]')
ok('잠금 계정은 전환 불가(비활성)', await lockedRow.isDisabled())
await p4.getByLabel('직원 찾기').fill('간호')
await p4.waitForTimeout(350)
const filtered = await p4.locator('[data-staff-option]').allInnerTexts()
ok('이름·직책으로 찾기(간호 → 간호조무사만)', filtered.length >= 2 && filtered.every((t) => t.includes('간호조무사')), JSON.stringify(filtered.map((t) => t.replace(/\s+/g, ' '))))
await p4.getByLabel('직원 찾기').fill('정하늘')
await p4.waitForTimeout(350)
ok('이름으로 찾기(정하늘 1명)', (await p4.locator('[data-staff-option]').count()) === 1)
await p4.locator('[data-staff-option="직A"]').click()
await p4.waitForTimeout(700)
const sA = await sessionOf(p4)
ok('찾아서 전환(정하늘·간호조무사)', sA?.session?.userId === '직A', JSON.stringify(sA?.session))

ok('콘솔 오류 없음', errors.length === 0, errors.join(' | '))
console.log(`\n${out.filter((l) => l.startsWith('PASS')).length}/${out.length} PASS`)
await browser.close()
