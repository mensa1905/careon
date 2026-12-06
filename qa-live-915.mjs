import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

/* 2026-12-06 라이브 확인 — 4번 직원교육(915) 3단 첨부 + 확인 사항 16개 체크리스트 */
const BASE = 'https://mensa1905.github.io/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const errors = []
const ok = (n, c, x = '') => {
  out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

async function session(viewport, mobile) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(25000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const login = page.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1800)
    const ack = page.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) {
      await ack.first().click()
      await page.waitForTimeout(400)
    }
  }
  await page.waitForTimeout(1200)
  if (mobile) {
    const opener = page.locator('header button[title*="메뉴"]').first()
    if (await opener.count()) {
      await opener.click()
      await page.waitForTimeout(800)
    }
    await page.locator('aside').last().locator('button').filter({ hasText: '평가 매뉴얼' }).first().click()
  } else {
    await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
  }
  await page.waitForTimeout(1400)
  return page
}

async function openWrite(page, word, no) {
  const row = page.locator('button[aria-expanded]').filter({ hasText: word }).first()
  if ((await row.getAttribute('aria-expanded')) !== 'true') {
    await row.click()
    await page.waitForTimeout(700)
  }
  const fr = page.locator(`[data-form-row="${no}"]`).first()
  await fr.waitFor({ state: 'visible', timeout: 10000 })
  await fr.locator('button').filter({ hasText: /수정|작성/ }).first().click()
  await page.waitForTimeout(1000)
}

/* ── 데스크톱 ── */
const page = await session({ width: 1440, height: 900 }, false)
const row = page.locator('button[aria-expanded]').filter({ hasText: '직원교육' }).first()
if ((await row.getAttribute('aria-expanded')) !== 'true') {
  await row.click()
  await page.waitForTimeout(700)
}
const pcheck = page.locator('[data-checklist="915"]').first()
ok('라이브 — 패널 확인 사항 묶음(915)', (await pcheck.count()) === 1)
ok('라이브 — 패널 16개 항목', (await pcheck.locator('button').count()) === 16, `${await pcheck.locator('button').count()}개`)

await openWrite(page, '직원교육', 915)
const modal = page.locator('div.fixed.inset-0.z-50').last()
const text = (await modal.textContent()) ?? ''
ok('라이브 — 915 작성 창', await modal.isVisible(), (await modal.locator('h3').first().textContent()) ?? '')
ok('라이브 — 제목 「비치·직원교육 확인 점검표」', /비치·직원교육 확인 점검표/.test(text))
const box = modal.locator('[data-attach-box="eval"]')
const tones = await box.evaluate((el) => [...el.querySelectorAll('[data-attach-slot]')].map((s) => getComputedStyle(s.querySelector('span[aria-hidden="true"]')).backgroundColor))
ok('라이브 — 세 칸 색 띠 다름(계획·결과·보고서)', (await box.locator('[data-attach-slot]').count()) === 3 && new Set(tones).size === 3, tones.join(' '))
ok('라이브 — 확인 사항 카드', (await modal.locator('[data-check-card]').count()) === 1)
ok('라이브 — 카운터 0 / 16', /0\s*\/\s*16/.test((await modal.locator('[data-check-count]').textContent()) ?? ''), (await modal.locator('[data-check-count]').textContent()) ?? '')
ok('라이브 — 확인 항목 16개', (await modal.locator('[data-check-card] [data-field-row]').count()) === 16)
ok('라이브 — 신규 직원 7일 이내 전체 교육(면담)', /신규 직원 급여 개시일로부터 7일 이내 전체 교육\(급여제공지침 13개 항목 포함\) 실시 및 내용 숙지 여부 확인 \(면담\)/.test(text))
ok('라이브 — (면담) 3곳', (await modal.locator('[data-check-card] [data-field-row] th').allTextContents()).filter((t) => t.includes('(면담)')).length === 3)
const b1 = modal.locator('[data-field-row="chk1"] button[aria-pressed]').first()
const s0 = await b1.getAttribute('aria-pressed')
await b1.click()
await page.waitForTimeout(250)
const s1 = await b1.getAttribute('aria-pressed')
await b1.click()
await page.waitForTimeout(200)
ok('라이브 — 체크 토글(확인 ↔ 해제)', s0 !== s1 && s0 === (await b1.getAttribute('aria-pressed')), `${s0}→${s1}`)
await modal.locator('input[data-attach-input="plan"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/운영위원회 회의록.hwp'])
await page.waitForTimeout(600)
await modal.locator('input[data-attach-input="result"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/2026_평가자료.pdf'])
await page.waitForTimeout(600)
await modal.locator('input[data-attach-input="report"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/회의사진.png'])
await page.waitForTimeout(900)
const counts = (await box.locator('[data-attach-count]').allTextContents()).map((c) => c.trim())
ok('라이브 — 칸별 건수 1·1·1', counts.join('/') === '1건/1건/1건', counts.join('/'))
await modal.locator('[data-check-card]').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-eval4-checklist.png', fullPage: false })
await box.scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-eval4-checklist-live.png', fullPage: false })
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

/* ── 모바일 ── */
const mp = await session({ width: 390, height: 844 }, true)
await openWrite(mp, '직원교육', 915)
const mm = mp.locator('div.fixed.inset-0.z-50').last()
ok('라이브 모바일 — 915 작성 창', await mm.isVisible())
const mbox = mm.locator('[data-attach-box="eval"]')
await mbox.scrollIntoViewIfNeeded()
await mp.waitForTimeout(300)
const mlay = await mbox.evaluate((el) => [...el.querySelectorAll('[data-attach-slot]')].map((s) => ({ w: Math.round(s.getBoundingClientRect().width), y: Math.round(s.getBoundingClientRect().y) })))
ok('라이브 모바일 — 세 칸이 위아래로', new Set(mlay.map((c) => c.y)).size === 3 && mlay.every((c) => c.w > 300), mlay.map((c) => `${c.w}@${c.y}`).join(' '))
const ov = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
ok('라이브 모바일 — 가로 넘침 0', ov <= 0, `${ov}px`)
ok('라이브 — 콘솔 오류 0건', errors.length === 0, errors.slice(0, 2).join(' | '))
console.log('\n--- RESULT ---')
const fails = out.filter((l) => l.startsWith('FAIL'))
console.log(fails.length ? fails.join('\n') : 'ALL PASS')
console.log(`${out.filter((l) => l.startsWith('PASS')).length} PASS / ${fails.length} FAIL`)
await browser.close()
