import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

/* 1-0 수급자 개인 편철 — 데스크톱·모바일 검증
 *   · 메뉴 진입 / 수급자 전환(어1 → 어2) 즉시 반영
 *   · 섹션별 실제 데이터 / 완비율 / 일괄 출력 미리보기
 *   · 가로 넘침 0 · 콘솔 오류 0
 * 사용: BASE=http://127.0.0.1:8097/ node qa-binder.mjs
 */
const BASE = process.env.BASE ?? 'https://mensa1905.github.io/areumdaun-care/'
const OUT = '/workspace/work/areumdaun-care/screenshots/binder'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  const list = page.getByText('직원 목록에서 선택 (시제품용)')
  if (await list.count()) {
    await list.first().click()
    await page.waitForTimeout(300)
    await page.locator('button', { hasText: /김병조|이상훈/ }).first().click()
    await page.waitForTimeout(900)
  }
}

async function openBinder(page) {
  const search = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill('1-0')
  await page.waitForTimeout(350)
  await page.locator('nav button:visible').filter({ hasText: /1-0/ }).first().click()
  await page.waitForTimeout(800)
}

async function overflow(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const doc = document.documentElement
    const main = document.querySelector('main')
    const wide = []
    document.querySelectorAll('main *').forEach((el) => {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
        const scrollable = el.closest('.overflow-x-auto')
        if (!scrollable) wide.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), right: Math.round(r.right) })
      }
    })
    return {
      vw,
      docOverflow: doc.scrollWidth - vw,
      mainOverflow: main ? main.scrollWidth - main.clientWidth : -1,
      wide: wide.slice(0, 6),
    }
  })
}

const results = []

/* ───── 데스크톱 1440 ───── */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed ?? 0) + 1 } })
  await login(page)
  await openBinder(page)

  const h1 = (await page.locator('main h1').first().innerText()).trim()
  const cover = await page.locator('main').innerText()
  const rate = cover.match(/(\d+)\/(\d+) 항목 완료/)
  /* 대분류 이름 — 2026-12-02 지시대로 간결하게 바뀌었는지 (검색어를 지우고 전체 목록에서 읽는다) */
  await page.locator('aside input[placeholder*="메뉴 검색"]:visible').first().fill('')
  await page.waitForTimeout(400)
  const groups = await page.evaluate(() =>
    [...document.querySelectorAll('aside nav > div > button')].map((b) => b.querySelector('span:nth-child(2)')?.textContent?.trim() ?? '').filter(Boolean),
  )
  const status = await page.evaluate(() => ({
    hasBasic: /기본정보 · 입소계약서/.test(document.querySelector('main').innerText),
    hasAssess: /기초평가 \(낙상/.test(document.querySelector('main').innerText),
    hasPlan: /급여제공계획서 \(보호자 동의\)/.test(document.querySelector('main').innerText),
    hasSupply: /요양 · 간호 · 물리치료 · 프로그램 제공 현황/.test(document.querySelector('main').innerText),
    intro: document.querySelector('main').innerText.includes('이번 달'),
  }))
  await page.screenshot({ path: `${OUT}/01-desktop-1440-top.png` })

  /* 어2로 전환 — 표지 이름이 즉시 바뀌는지 */
  await page.locator('main button', { hasText: /^어2/ }).first().click()
  await page.waitForTimeout(500)
  const after = await page.locator('main').innerText()
  const switched = after.includes('어2') && !/편철 완비율[\s\S]{0,80}어1/.test(after)
  const cover2 = after.match(/어2\s*·?\s*(\d+)\/(\d+) 항목 완료/)
  await page.screenshot({ path: `${OUT}/02-desktop-1440-resident2.png` })

  /* 서류가 빈 어르신(어5) — 보완 필요 표시 */
  await page.locator('main button', { hasText: /^어5/ }).first().click()
  await page.waitForTimeout(500)
  const t5 = await page.locator('main').innerText()
  const gapOk = t5.includes('보완 필요') && t5.includes('미비')
  await page.screenshot({ path: `${OUT}/02b-desktop-1440-resident5-gap.png` })

  /* 오른쪽 수급자 목록(패널)에서 바꿔도 즉시 전환되는지 */
  const railRow = page.locator('aside button.rail-row', { hasText: '어1' }).first()
  await railRow.click()
  await page.waitForTimeout(500)
  const railSwitched = /어1\s*·?/.test(await page.locator('main').innerText())

  /* 섹션으로 이동(목차 클릭) 후 확인 */
  await page.locator('main button', { hasText: /기초평가 \(낙상/ }).first().click()
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${OUT}/03-desktop-1440-section2.png` })

  /* 섹션별 화면 — main 스크롤로 내려가며 촬영 */
  for (const [i, id] of ['s1', 's3', 's4', 's5'].entries()) {
    await page.evaluate((sid) => document.getElementById(`binder-${sid}`)?.scrollIntoView({ block: 'start' }), id)
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${OUT}/0${6 + i}-desktop-1440-${id}.png` })
  }

  /* 1-1 수급자 정보관리에서 [개인 편철 열기] 진입 */
  await page.locator('main button', { hasText: /기본정보 · 입소계약/ }).first().click()
  await page.locator('main button', { hasText: /해당 서식에서 수정/ }).first().click()
  await page.waitForTimeout(700)
  const fromBasic = (await page.locator('main h1').first().innerText()).trim()
  await page.locator('main button', { hasText: /개인 편철 열기/ }).first().click()
  await page.waitForTimeout(700)
  const backToBinder = (await page.locator('main h1').first().innerText()).trim()

  const ov = await overflow(page)

  /* 일괄 출력 미리보기 */
  await page.getByRole('button', { name: /개인 편철 일괄 출력/ }).first().click()
  await page.waitForTimeout(700)
  const modal = page.locator('div.fixed.inset-0.z-50').last()
  const modalTitle = (await modal.locator('h3').first().innerText()).trim()
  const tabCount = await modal.locator('button').filter({ hasText: /단/ }).count()
  await page.screenshot({ path: `${OUT}/04-desktop-1440-print-cover.png` })
  await modal.locator('button').filter({ hasText: /^3단/ }).first().click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/05-desktop-1440-print-assess.png` })
  await modal.getByRole('button', { name: /인쇄 · PDF 저장/ }).click()
  await page.waitForTimeout(500)
  const printed = await page.evaluate(() => window.__printed ?? 0)
  const printPages = await page.evaluate(() => document.querySelectorAll('.print-layer .print-page').length)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  /* 바뀐 대분류 이름이 화면 머리줄에도 그대로 나오는지 — 2-1 요양급여제공 기록 */
  const s2 = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
  await s2.fill('2-1')
  await page.waitForTimeout(350)
  await page.locator('nav button:visible').filter({ hasText: /2-1/ }).first().click()
  await page.waitForTimeout(800)
  const crumb = await page.locator('main').innerText()
  const crumbOk = crumb.includes('요양급여 기록')
  await page.screenshot({ path: `${OUT}/14-desktop-1440-group2-breadcrumb.png` })

  results.push({
    view: 'desktop-1440',
    h1,
    groups: groups.join(' / '),
    groupsOk: ['요양급여 기록', '간호급여 기록', '물리(작업)치료 기록', '프로그램', '식단·위생/점검'].every((g) => groups.includes(g)),
    rate: rate ? `${rate[1]}/${rate[2]}` : 'none',
    ...status,
    switched,
    cover2: cover2 ? `${cover2[1]}/${cover2[2]}` : 'none',
    gapOk,
    railSwitched,
    modalTitle,
    printTabs: tabCount,
    printed,
    printPages,
    fromBasic,
    backToBinder,
    crumbOk,
    overflow: ov,
    errors: errors.slice(0, 4),
  })
  await ctx.close()
}

/* ───── 모바일 390 ───── */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed ?? 0) + 1 } })
  await login(page)
  await page.getByTitle('메뉴 열기').click()
  await page.waitForTimeout(400)
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('1-0')
  await page.waitForTimeout(350)
  await page.locator('nav button:visible').filter({ hasText: /1-0/ }).first().click()
  await page.waitForTimeout(900)

  const h1 = (await page.locator('main h1').first().innerText()).trim()
  const ov = await overflow(page)
  await page.screenshot({ path: `${OUT}/11-mobile-390-top.png` })

  await page.locator('main button', { hasText: /^어3/ }).first().click()
  await page.waitForTimeout(500)
  const t = await page.locator('main').innerText()
  const switched = t.includes('어3') && t.match(/(\d+)\/(\d+) 항목 완료/)
  await page.screenshot({ path: `${OUT}/12-mobile-390-resident3.png` })

  await page.getByRole('button', { name: /개인 편철 일괄 출력/ }).first().click()
  await page.waitForTimeout(700)
  const modal = page.locator('div.fixed.inset-0.z-50').last()
  await page.screenshot({ path: `${OUT}/13-mobile-390-print.png` })
  const ovModal = await page.evaluate(() => {
    const vw = window.innerWidth
    const m = document.querySelector('div.fixed.inset-0.z-50 .doc-preview-wrap')?.parentElement
    return m ? m.scrollWidth - m.clientWidth : -1
  })
  await page.keyboard.press('Escape')

  results.push({
    view: 'mobile-390',
    h1,
    switched: !!switched,
    overflow: ov,
    modalPaperOverflow: ovModal,
    errors: errors.slice(0, 4),
  })
  await ctx.close()
}

console.log(JSON.stringify(results, null, 2))
await browser.close()
