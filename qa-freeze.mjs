import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8931/careon/'
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const ok = (n, c, x = '') => { out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); return c }

async function open(viewport, isMobile = true) {
  const ctx = await br.newContext({ viewport, locale: 'ko-KR', isMobile, hasTouch: isMobile, deviceScaleFactor: 2 })
  const p = await ctx.newPage()
  p.setDefaultTimeout(20000)
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(BASE, { waitUntil: 'networkidle' })
  const login = p.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01')
    await p.getByLabel('비밀번호').fill('0000')
    await p.getByRole('button', { name: /^로그인$/ }).first().click()
    await p.waitForTimeout(1500)
    const ack = p.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) { await ack.first().click(); await p.waitForTimeout(300) }
  }
  return { p, ctx, errs }
}

async function goMenu(p, no) {
  const opener = p.locator('header button[title*="메뉴"]').first()
  if (await opener.isVisible().catch(() => false)) { await opener.click(); await p.waitForTimeout(500) }
  const s = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await s.fill(no); await p.waitForTimeout(450)
  await p.locator(`aside nav button[title^="${no} "]`).first().click()
  await p.waitForTimeout(1200)
}

/* 표 머리행(날짜·요일) 윗변과, 그 표가 화면 위에 붙었는지 */
const probe = (p, pick) => p.evaluate((pick) => {
  const main = document.querySelector('main')
  const mtop = main.getBoundingClientRect().top
  const els = [...main.querySelectorAll('.freeze-tbl')]
  const el = pick ? els[pick] : els.find((e) => e.getBoundingClientRect().height > 80) ?? els[0]
  if (!el) return null
  const thead = el.querySelector('thead')
  const ths = [...(thead?.querySelectorAll('tr:first-child > *') ?? [])].filter((t) => {
    const b = t.getBoundingClientRect()
    return b.width > 0 && b.height > 0
  })
  const tops = ths.map((t) => Math.round(t.getBoundingClientRect().top))
  return {
    mainTop: Math.round(mtop),
    pinned: el.dataset.pinned === '1',
    headTop: tops.length ? Math.min(...tops) : null,
    headBottom: thead ? Math.round(thead.getBoundingClientRect().bottom) : null,
    boxTop: Math.round(el.getBoundingClientRect().top),
    boxBottom: Math.round(el.getBoundingClientRect().bottom),
    boxScrollTop: Math.round(el.scrollTop),
    boxScrollH: el.scrollHeight,
    boxClientH: el.clientHeight,
    mainScrollTop: Math.round(main.scrollTop),
    vh: window.innerHeight,
    headText: ths.map((t) => (t.textContent ?? '').replace(/\s+/g, ' ').trim()).slice(0, 4).join(' | '),
  }
}, pick)

async function scrollMainTo(p, y) {
  await p.evaluate((y) => { document.querySelector('main').scrollTop = y }, y)
  await p.waitForTimeout(350)
}
async function innerScroll(p, y) {
  await p.evaluate((y) => { const el = [...document.querySelectorAll('main .freeze-tbl')].find((e) => e.dataset.pinned === '1'); if (el) el.scrollTop = y }, y)
  await p.waitForTimeout(300)
}

const VIEWS = [
  { name: '모바일 세로 390×844', viewport: { width: 390, height: 844 }, mobile: true },
  { name: '모바일 가로 844×390', viewport: { width: 844, height: 390 }, mobile: true },
  { name: '데스크톱 1280×800', viewport: { width: 1280, height: 800 }, mobile: false },
]

for (const v of VIEWS) {
  const { p, ctx, errs } = await open(v.viewport, v.mobile)
  for (const [no, label] of [['2-1', '요양급여제공 기록지'], ['3-1', '간호일지']]) {
    await goMenu(p, no)
    const before = await probe(p)
    if (!before) { ok(`${v.name} ${no} 표 있음`, false); continue }
    ok(`${v.name} ${no} 표 머리행 확인`, /[월화수목금토일]/.test(before.headText) && /\d{2}\.\d{2}/.test(before.headText), before.headText)
    /* 화면을 내려 머리행이 화면 위에 닿게 */
    let s = 0
    for (let i = 0; i < 40; i++) {
      await scrollMainTo(p, s)
      const now = await probe(p)
      if (now.pinned) break
      s += 120
    }
    const pinned = await probe(p)
    ok(`${v.name} ${no} 머리행이 화면 위에 붙음(pinned)`, pinned.pinned, `mainScroll=${pinned.mainScrollTop} boxTop=${pinned.boxTop} mainTop=${pinned.mainTop}`)
    ok(`${v.name} ${no} 붙은 머리행이 탭줄 바로 아래`, Math.abs(pinned.headTop - pinned.mainTop) <= 6, `headTop=${pinned.headTop} mainTop=${pinned.mainTop}`)
    /* 표 안에서 손가락으로 더 내리기 */
    await innerScroll(p, 600)
    const after1 = await probe(p)
    await innerScroll(p, 1400)
    const after2 = await probe(p)
    ok(
      `${v.name} ${no} 표 안 스크롤해도 머리행 위치 고정`,
      Math.abs(after1.headTop - pinned.headTop) <= 2 && Math.abs(after2.headTop - pinned.headTop) <= 2,
      `before=${pinned.headTop} inner600=${after1.headTop} inner1400=${after2.headTop} (scrollTop ${after1.boxScrollTop}→${after2.boxScrollTop})`,
    )
    ok(`${v.name} ${no} 머리행이 화면 안(상단부)에 있음`, after2.headTop >= 0 && after2.headTop < after2.vh * 0.35, `headTop=${after2.headTop} vh=${after2.vh}`)
    const over = await p.evaluate(() => ({ d: document.documentElement.scrollWidth - window.innerWidth }))
    ok(`${v.name} ${no} 가로 넘침 없음`, over.d <= 2, JSON.stringify(over))
  }
  ok(`${v.name} 페이지 오류 없음`, errs.length === 0, errs.slice(0, 2).join(' / '))
  await ctx.close()
}

await br.close()
console.log('\n' + out.filter((l) => l.startsWith('FAIL')).length + ' FAIL / ' + out.length + ' checks')
