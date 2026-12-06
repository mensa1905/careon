import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

/* 라이브(GitHub Pages) 확인 — 새 3단 첨부 카드·확인 사항 카드가 실제 배포본에 올라왔는지 */
const BASE = 'https://mensa1905.github.io/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const out = []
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
await openWrite(page, '운영규정', 901)
const modal = page.locator('div.fixed.inset-0.z-50').last()
const box = modal.locator('[data-attach-box="eval"]')
ok('라이브 — 901 작성 창', await modal.isVisible())
const tones = await box.evaluate((el) =>
  [...el.querySelectorAll('[data-attach-slot]')].map((s) => getComputedStyle(s.querySelector('span[aria-hidden="true"]')).backgroundColor),
)
ok('라이브 — 세 칸 색 띠 다름', new Set(tones).size === 3, tones.join(' '))
ok('라이브 — 확인 사항 카드', (await modal.locator('[data-check-card]').count()) === 1)
ok('라이브 — 카운터', /확인$/.test(((await modal.locator('[data-check-count]').textContent()) ?? '').trim()), (await modal.locator('[data-check-count]').textContent()) ?? '')
await modal.locator('input[data-attach-input="plan"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/운영위원회 회의록.hwp'])
await page.waitForTimeout(600)
await modal.locator('input[data-attach-input="result"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/2026_평가자료.pdf'])
await page.waitForTimeout(600)
await modal.locator('input[data-attach-input="report"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/회의사진.png'])
await page.waitForTimeout(900)
const counts = await box.locator('[data-attach-count]').allTextContents()
ok('라이브 — 칸별 건수 1·1·1', counts.map((c) => c.trim()).join('/') === '1건/1건/1건', counts.map((c) => c.trim()).join('/'))
await box.scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-901-v2-desktop-live.png', fullPage: false })
await modal.locator('[data-check-card]').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-901-v2-checklist-live.png', fullPage: false })
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
await openWrite(page, '사업계획', 902)
const m2 = page.locator('div.fixed.inset-0.z-50').last()
await m2.locator('input[data-attach-input="plan"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/운영위원회 회의록.hwp'])
await page.waitForTimeout(700)
await m2.locator('[data-attach-box="eval"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-902-v2-desktop-live.png', fullPage: false })

/* ── 모바일 ── */
const mp = await session({ width: 390, height: 844 }, true)
await openWrite(mp, '운영규정', 901)
const mm = mp.locator('div.fixed.inset-0.z-50').last()
const mbox = mm.locator('[data-attach-box="eval"]')
await mm.locator('input[data-attach-input="plan"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/운영위원회 회의록.hwp'])
await mp.waitForTimeout(600)
await mm.locator('input[data-attach-input="report"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/2026_평가자료.pdf'])
await mp.waitForTimeout(800)
const mlay = await mbox.evaluate((el) =>
  [...el.querySelectorAll('[data-attach-slot]')].map((s) => ({ w: Math.round(s.getBoundingClientRect().width), y: Math.round(s.getBoundingClientRect().y) })),
)
ok('라이브 모바일 — 세 칸이 위아래로', new Set(mlay.map((c) => c.y)).size === 3 && mlay.every((c) => c.w > 300), mlay.map((c) => `${c.w}@${c.y}`).join(' '))
const ov = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
ok('라이브 모바일 — 가로 넘침 0', ov <= 0, `${ov}px`)
await mbox.scrollIntoViewIfNeeded()
await mp.waitForTimeout(300)
await mp.screenshot({ path: '/workspace/downloads/careon-901-v2-mobile-live.png', fullPage: false })

ok('라이브 — 콘솔 오류 0건', errors.length === 0, errors.slice(0, 2).join(' | '))
console.log('\n' + (out.some((l) => l.startsWith('FAIL')) ? out.filter((l) => l.startsWith('FAIL')).join('\n') : 'ALL PASS'))
await browser.close()
