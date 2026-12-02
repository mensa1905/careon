import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8811/'
const D = process.env.QA_SHOTS || '/workspace/work/areumdaun-care/screenshots/multi-role'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

const errors = []
async function session(phone, label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] ${m.text()}`) })
  page.on('pageerror', (e) => errors.push(`[${label}] PAGEERROR ${e.message}`))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const ph = page.getByPlaceholder('010-0000-0001')
  if (await ph.count() && phone === '010-0000-0002') {
    await ctx.storageState({ path: '/tmp/qa-login.json' })
    await page.screenshot({ path: `${D}/00-login-screen.png` })
  }
  if (await ph.count()) {
    await page.getByLabel('휴대폰 번호').fill(phone)
    await page.getByRole('button', { name: '로그인', exact: true }).click()
    await page.waitForTimeout(800)
  }
  const go = async (no) => {
    await page.getByPlaceholder(/메뉴 검색/).fill(no)
    await page.waitForTimeout(220)
    await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click()
    await page.waitForTimeout(600)
  }
  const shot = (n) => page.screenshot({ path: `${D}/${n}.png` })
  return { page, ctx, go, shot }
}

/* ───── ① + ② + ④  이상훈(대표·간호조무사) ───── */
{
  const { page, ctx, go, shot } = await session('010-0000-0002', '이상훈')
  const badge = await page.locator('header span[title$="대표(원장)·간호조무사"], header span[title*="간호조무사"]').first().innerText().catch(() => '?')
  console.log('① 이상훈 배지:', badge)
  await shot('00-login-list')
  await page.screenshot({ path: `${D}/00b-login-list.png` })
  await shot('01-header-badge-ceo')

  await go('8-1')
  const staff = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button')).map((b) => b.innerText.replace(/\n/g, ' / ')).filter((t) => /입사 20/.test(t)),
  )
  console.log('① 8-1 명부 7명:', staff.length)
  staff.forEach((t) => console.log('   ', t))
  await shot('02-8-1-seven')

  await go('8-2')
  await page.getByRole('button', { name: '직원별 보기' }).click()
  await page.waitForTimeout(600)
  const shift = await page.evaluate(() =>
    Array.from(document.querySelectorAll('tbody tr')).map((tr) => {
      const t = tr.innerText.split('\t').map((x) => x.trim())
      return { who: t[0], marks: t.slice(1, 8).join(' '), days: t[t.length - 2], hours: t[t.length - 1] }
    }),
  )
  console.log('① 8-2 (12월):')
  shift.forEach((r) => console.log('   ', JSON.stringify(r)))
  await shot('03-8-2-shift-dec')

  /* ② 8-11 대표 권한 — 실제로 켜고 끄기가 되는지 */
  await go('8-11')
  const mode = await page.locator('span', { hasText: /대표\(원장\) 모드|시설장 관리 모드|열람 전용/ }).first().innerText()
  const toggleInfo = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('tbody tr'))
    const row = rows.find((r) => r.innerText.includes('1-3') && r.innerText.includes('기초평가'))
    const btns = row ? Array.from(row.querySelectorAll('button')) : []
    return { found: !!row, enabled: btns.filter((b) => !b.disabled).length, checked: btns.filter((b) => /bg-brand-500|bg-danger-500/.test(b.className)).length }
  })
  console.log('② 8-11 모드:', mode, '| 1-3 행 조작가능:', toggleInfo.enabled, '| 켜진 칸:', toggleInfo.checked)
  await shot('04-8-11-ceo')

  /* ② 3-1 간호기록 — 작성자＝이상훈, 수정·서명 가능 */
  await go('3-1')
  const author = await page.locator('select').filter({ has: page.locator('option', { hasText: '이상훈' }) }).first().inputValue().catch(() => '?')
  const hasEdit = await page.getByRole('button', { name: /^수정$/ }).first().count()
  if (hasEdit) { await page.getByRole('button', { name: /^수정$/ }).first().click(); await page.waitForTimeout(500) }
  const saveBtn = await page.getByRole('button', { name: /^저장$/ }).first().count()
  console.log('② 3-1 간호기록 — 수정 버튼:', hasEdit, '| 저장 버튼(편집중):', saveBtn, '| 서명 영역:', await page.locator('text=서명하기').count())
  await shot('05-3-1-nurse-ceo')

  /* ② 대표 전체 권한 — 1-3 계획 수정 */
  await go('1-3')
  console.log('② 1-3 수정 버튼:', await page.getByRole('button', { name: /^수정$/ }).first().count())
  await shot('06-1-3-ceo')

  await ctx.close()
}

/* ───── ④ 8-1 복수 직책 실시간 반영 (새 세션) ───── */
{
  const { page, ctx, go, shot } = await session('010-0000-0002', '직책토글')
  /* ④ 8-1 복수 직책 실시간 반영 */
  await go('8-1')
  await page.locator('button', { hasText: '요양보호사1' }).first().click()
  await page.waitForTimeout(350)
  await page.getByRole('button', { name: /^수정$/ }).first().click()
  await page.getByRole('button', { name: /^저장$/ }).first().waitFor({ timeout: 5000 })
  await page.waitForTimeout(300)
  console.log('   [debug] aria-pressed chips:', JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('button[aria-pressed]')).map((b) => `${b.getAttribute('aria-pressed')}:${b.textContent}`))))
  console.log('   [debug] toolbar:', JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('button')).map((b) => b.innerText.replace(/\n/g, '/')).filter((t) => /수정|저장|취소/.test(t)))))
  const chip = page.locator('[data-role-chip="조리원"]')
  const readChip = async () => ({ pressed: await chip.getAttribute('aria-pressed'), cls: await chip.getAttribute('class') })
  const before = await readChip()
  const listBefore = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map((b) => b.innerText.replace(/\n/g, ' / ')).find((t) => t.includes('요양호보사1') || (t.includes('요양보호사1') && t.includes('입사'))))
  const unionBefore = await page.locator('text=합쳐진 직책').first().locator('..').innerText()
  await chip.click()
  await page.waitForTimeout(600)
  const after = await readChip()
  const listAfter = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map((b) => b.innerText.replace(/\n/g, ' / ')).find((t) => t.includes('요양보호사1') && t.includes('입사')))
  const unionAfter = await page.locator('text=합쳐진 직책').first().locator('..').innerText()
  console.log('④ 직책 체크 전:', before.pressed, '→ 후:', after.pressed)
  console.log('   목록 전:', listBefore)
  console.log('   목록 후:', listAfter)
  console.log('   합산 전:', unionBefore.replace(/\n/g, ' '))
  console.log('   합산 후:', unionAfter.replace(/\n/g, ' '))
  await shot('07-8-1-role-added')
  await chip.click()
  await page.waitForTimeout(600)
  console.log('④ 직책 해제 후 pressed:', await chip.getAttribute('aria-pressed'))
  await shot('08-8-1-role-reverted')
  await page.getByRole('button', { name: /^취소$/ }).first().click().catch(() => {})
  await ctx.close()
}

/* ───── ③ 김병조(시설장) ───── */
{
  const { page, ctx, go, shot } = await session('010-0000-0001', '김병조')
  const badge = await page.locator('header span[title*="김병조"]').first().innerText().catch(() => '?')
  console.log('③ 김병조 배지:', badge)
  const checks = []
  for (const no of ['1-3', '3-1', '8-1', '8-2', '8-6', '1-4']) {
    await go(no)
    const edit = await page.getByRole('button', { name: /^수정$/ }).first().count()
    const write = await page.getByRole('button', { name: /^작성하기$/ }).first().count()
    checks.push(`${no}:${edit ? '수정' : write ? '작성' : '권한없음'}`)
  }
  console.log('③ 김병조 문서별 동작:', checks.join(' · '))
  await go('3-1')
  await page.getByRole('button', { name: /^수정$/ }).first().click().catch(() => {})
  await page.waitForTimeout(500)
  console.log('③ 3-1 편집 진입 후 저장 버튼:', await page.getByRole('button', { name: /^저장$/ }).first().count())
  await shot('09-3-1-director-edit')
  await ctx.close()
}

console.log('⑤ 콘솔 오류:', errors.length)
errors.slice(0, 8).forEach((e) => console.log('   ', e))
await browser.close()
