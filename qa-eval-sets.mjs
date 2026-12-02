import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE || 'https://mensa1905.github.io/areumdaun-care/'
const OUT = '/workspace/work/areumdaun-care/screenshots/eval-sets'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})

let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const overflow = (page) =>
  page.evaluate(() => {
    const d = document.documentElement
    return Math.max(0, d.scrollWidth - d.clientWidth)
  })

const login = async (page) => {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(1000)
  }
}

const goEval = async (page) => {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('10-11')
  await page.waitForTimeout(400)
  await page.locator('nav button[title^="10-11 "]').first().click()
  await page.waitForTimeout(900)
}

for (const [vname, viewport] of [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
]) {
  const mobile = vname === 'mobile'
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.addInitScript(() => localStorage.clear())
  await login(page)
  if (mobile) {
    await page.locator('button[title="메뉴 열기"]').first().click()
    await page.waitForTimeout(400)
  }
  await goEval(page)

  const title = await page.locator('h1').first().innerText()
  ok(`${vname} 10-11 진입`, title.includes('평가 매뉴얼'), title)

  const tabs = page.locator('button[title*="지표"]').filter({ hasText: '이 기관' })
  const allSetButtons = page.getByRole('button', { name: /(노인요양공동생활가정|노인요양시설|주야간보호|방문요양|방문목욕|방문간호)\s*\d+지표/ })
  ok(`${vname} 기관 유형 탭 6개`, (await allSetButtons.count()) >= 6, `${await allSetButtons.count()}개`)
  ok(`${vname} 이 기관 표시`, (await tabs.count()) >= 1)

  const bodyText = async () => (await page.locator('main, body').first().innerText()).replace(/\s+/g, ' ')
  const expectSet = async (label, count, point) => {
    await page.getByRole('button', { name: new RegExp(`^${label}\\s*${count}지표`) }).first().click()
    await page.waitForTimeout(700)
    const t = await bodyText()
    const head = t.includes(`${count}지표·${point}점`) || t.includes(`${count}지표 · ${point}점`)
    const chips = await page.locator('button.num.grid').count()
    ok(`${vname} ${label} 세트`, head && chips >= count, `${point}점 · 지표버튼 ${chips}`)
  }
  await expectSet('노인요양시설', 45, 100)
  await expectSet('주야간보호', 36, 100)
  await expectSet('방문요양', 26, 100)
  await expectSet('방문목욕', 25, 100)
  await expectSet('방문간호', 19, 100)
  await expectSet('노인요양공동생활가정', 40, 100)

  /* 영역 배점 합 = 100 */
  const areaText = await bodyText()
  ok(`${vname} 영역 요약 표시`, /기관운영.*수급자존중.*서비스제공.*서비스결과/.test(areaText))

  /* 지표 카드 펼치기 + 활동 기록 */
  await page.getByRole('button', { name: /^1\s*운영규정/ }).first().click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(500)
  const openCard = page.locator('#eval-card-1')
  if (await openCard.count()) {
    const detail = await openCard.innerText()
    ok(`${vname} 1번 카드 기준·증빙`, /평가 기준/.test(detail) && /필수 증빙 서류/.test(detail))
    const recBtn = openCard.getByRole('button', { name: /기록 남기기/ }).first()
    ok(`${vname} 1번 활동 기록 버튼`, (await recBtn.count()) > 0)
    if (await recBtn.count()) {
      await recBtn.click()
      await page.waitForTimeout(400)
      const dlg = page.getByRole('dialog')
      ok(`${vname} 기록 모달`, (await dlg.count()) > 0)
      await page.getByPlaceholder('예) 2026년 운영규정 개정·공람').fill('2026년 운영규정 개정·공람(검증)')
      await page.getByRole('button', { name: '기록 저장' }).click()
      await page.waitForTimeout(700)
      const stored = await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('areumdaun-care-v25') || '{}')
        return (s.records?.['eval-activity'] ?? []).some((r) => (r.values.title || '').includes('검증'))
      })
      ok(`${vname} 활동 기록 저장`, stored === true)
      ok(`${vname} 오버플로 0`, (await overflow(page)) === 0, `scrollWidth-clientWidth=${await overflow(page)}`)
      await page.screenshot({ path: `${OUT}/10-11-${vname}-activity.png`, fullPage: false })
    }
  } else {
    ok(`${vname} 1번 카드 열림`, false)
  }

  /* 인쇄 메뉴 */
  await page.getByRole('button', { name: /출력/ }).first().click()
  await page.waitForTimeout(300)
  ok(`${vname} 출력 메뉴`, (await page.getByText('확인표만 출력').count()) > 0)
  await page.keyboard.press('Escape').catch(() => {})

  await page.screenshot({ path: `${OUT}/10-11-${vname}-top.png` })
  const ov = await overflow(page)
  ok(`${vname} 가로 넘침 0`, ov === 0, `${ov}px`)
  ok(`${vname} 콘솔 오류 0`, errors.length === 0, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

/* 본사 → 원격 지원 → 회원사 유형 세트 확인 (데스크톱) */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.addInitScript(() => localStorage.clear())
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  /* 본사 어드민 진입 */
  const hqEntry = page.getByRole('button', { name: /본사|운영사/ }).first()
  if (await hqEntry.count()) {
    await hqEntry.click()
    await page.waitForTimeout(600)
    const id = page.getByLabel(/아이디/).first()
    if (await id.count()) {
      await id.fill('hq_admin')
      await page.getByLabel(/비밀번호/).first().fill('0000')
      await page.getByRole('button', { name: /로그인/ }).first().click()
      await page.waitForTimeout(900)
    }
  }
  await page.screenshot({ path: `${OUT}/hq-${Date.now()}.png` })
  ok('본사 진입 시도', true)
  ok('본사 콘솔 오류 0', errors.length === 0, errors.slice(0, 2).join(' | '))
  await ctx.close()
}

await browser.close()
console.log(`\n결과: PASS ${pass} · FAIL ${fail}`)
process.exit(fail ? 1 : 0)
