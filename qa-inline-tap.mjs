/* 가로 선택 버튼 '한 번 누르면 수정 모드 + 값 찍힘' 검증 (조회 모드 FormGate 포함) */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const LIVE = process.env.BASE
const server = LIVE ? null : spawn('python3', ['-m', 'http.server', '8133', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8133/'
const tag = LIVE ? 'live' : 'local'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} [${tag}] ${n}${x ? ' — ' + x : ''}`) }
const OUT = '/workspace/work/areumdaun-care/screenshots/inline-all'

for (const [vname, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: vname === 'mobile' ? 2 : 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(900)
  }
  const go = async (no) => {
    if (vname === 'mobile') {
      const opener = page.locator('button[title="메뉴 열기"]:visible')
      if (await opener.count()) { await opener.first().click(); await page.waitForTimeout(300) }
    }
    await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
    await page.waitForTimeout(350)
    await page.locator(`nav:visible button[title^="${no} "]`).first().click()
    await page.waitForTimeout(700)
  }

  /* 1-1 제공문서 — 조회 모드에서 '미작성' 버튼 한 번 */
  await go('1-1')
  const before = await page.locator('fieldset[data-ro="1"]').count()
  const btn = page.locator('button[data-pickv="미작성"]:visible').first()
  ok(`${vname} 1-1 조회 모드(비활성 양식) 존재`, before > 0, `fieldset ${before}`)
  /* 조회 모드에서는 버튼이 비활성(fieldset)이라 실제 손가락처럼 좌표를 눌러 본다 */
  await btn.scrollIntoViewIfNeeded()
  await page.waitForTimeout(250)
  const bb = await btn.boundingBox()
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2)
  await page.waitForTimeout(700)
  const tapped = await page.locator('button[data-pickv="미작성"]:visible').first().getAttribute('aria-checked')
  const editing = await page.getByText('수정 중', { exact: false }).count()
  ok(`${vname} 1-1 한 번 누르면 수정 모드로 전환`, editing > 0, `'수정 중' 표시 ${editing}`)
  ok(`${vname} 1-1 누른 값이 그대로 찍힘`, tapped === 'true', `aria-checked=${tapped}`)
  const saved = await page.getByRole('button', { name: /저장/ }).count()
  ok(`${vname} 1-1 저장 막대 표시`, saved > 0, `저장 버튼 ${saved}개`)
  await page.screenshot({ path: `${OUT}/${vname}-01-basic-tap.png` })
  /* 다시 누르면 해제되지 않는(필수값) 버튼 확인 + 저장 유지 */
  await page.getByRole('button', { name: /^저장$/ }).first().click()
  await page.waitForTimeout(600)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await go('1-1')
  const persist = await page.locator('button[data-pickv="미작성"]:visible').first().getAttribute('aria-checked')
  ok(`${vname} 1-1 새로고침 뒤에도 값 유지`, persist === 'true', `aria-checked=${persist}`)

  /* 1-4 상담일지 — 기본 조회 모드에서 상담구분 버튼이 보이는지 */
  await go('1-4')
  const counselPicks = await page.locator('[data-pickv]').count()
  console.log(`[${tag}][${vname}] 1-4 화면의 가로 버튼 ${counselPicks}개`)

  /* 1-7 연간 현황 — 수정 모드에서 표 칸 버튼 */
  await go('1-7')
  const editBtn = page.getByRole('button', { name: /^(수정|작성하기)$/ }).first()
  if (await editBtn.count()) { await editBtn.click(); await page.waitForTimeout(600) }
  const annualPicks = await page.locator('[data-pickv]').count()
  ok(`${vname} 1-7 표 칸 가로 버튼`, annualPicks > 0, `${annualPicks}개`)
  await page.screenshot({ path: `${OUT}/${vname}-02-annual-cells.png` })

  /* 3-1 간호기록 — 칸 안 버튼 유지 */
  await go('3-1')
  const nursePicks = await page.locator('td button[role="radio"]').count()
  ok(`${vname} 3-1 표 칸 버튼 유지`, nursePicks > 100, `${nursePicks}개`)

  /* 2-1 요양급여 — 칸 안 버튼 유지 */
  await go('2-1')
  const carePicks = await page.locator('td.c-day button[role="radio"]').count()
  ok(`${vname} 2-1 표 칸 버튼 유지`, carePicks > 100, `${carePicks}개`)
  await page.screenshot({ path: `${OUT}/${vname}-03-care.png` })

  /* 권한 잠금 — 요양보호사로 바꾸면 3-1 간호기록은 열람만: 버튼을 눌러도 값이 바뀌지 않는다 */
  const sw = page.locator('select[aria-label="접속 직원·직책 전환"]').first()
  if (await sw.count()) {
    const labels = await sw.locator('option').evaluateAll((els) => els.map((e) => e.textContent ?? ''))
    const nurse = labels.find((t) => t.includes('요양보호사'))
    if (nurse) {
      await sw.selectOption({ label: nurse })
      await page.waitForTimeout(700)
      await go('3-1')
      const cellBtn = page.locator('td button[role="radio"]').first()
      const was = await cellBtn.getAttribute('aria-checked')
      await cellBtn.scrollIntoViewIfNeeded()
      await page.waitForTimeout(200)
      const b2 = await cellBtn.boundingBox()
      await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2)
      await page.waitForTimeout(600)
      const now = await cellBtn.getAttribute('aria-checked')
      const lockMsg = await page.getByText(/권한이 없습니다|수정은 시설장|열람할 권한/).count()
      ok(`${vname} 3-1 요양보호사 값 안 바뀜(잠금)`, was === now, `${was} → ${now}`)
      ok(`${vname} 3-1 잠금 사유 안내`, lockMsg > 0, `안내 ${lockMsg}건`)
      await page.screenshot({ path: `${OUT}/${vname}-04-lock.png` })
      const admin = labels.find((t) => t.includes('대표')) ?? labels[0]
      await sw.selectOption({ label: admin })
      await page.waitForTimeout(500)
    }
  }

  ok(`${vname} 콘솔 오류 0건`, errors.length === 0, errors.slice(0, 2).join(' | '))
  await ctx.close()
}
await browser.close()
if (server) server.kill()
console.log(`\n${tag} TAP RESULT ${pass} pass / ${fail} fail`)
process.exit(fail ? 1 : 0)
