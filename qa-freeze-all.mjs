import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8931/careon/'
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const ok = (n, c, x = '') => { out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); return c }

async function open(viewport, isMobile) {
  const ctx = await br.newContext({ viewport, locale: 'ko-KR', isMobile, hasTouch: isMobile, deviceScaleFactor: isMobile ? 2 : 1 })
  const p = await ctx.newPage(); p.setDefaultTimeout(20000)
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(BASE, { waitUntil: 'networkidle' })
  const login = p.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01'); await p.getByLabel('비밀번호').fill('0000')
    await p.getByRole('button', { name: /^로그인$/ }).first().click(); await p.waitForTimeout(1500)
    const ack = p.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) { await ack.first().click(); await p.waitForTimeout(300) }
  }
  return { p, ctx, errs }
}
async function goMenu(p, no) {
  const opener = p.locator('header button[title*="메뉴"]').first()
  if (await opener.isVisible().catch(() => false)) { await opener.click(); await p.waitForTimeout(500) }
  const s = p.locator('aside:visible input[placeholder*="메뉴 검색"]').first()
  await s.fill(no); await p.waitForTimeout(450)
  const btn = p.locator(`aside:visible nav button[title^="${no} "]`).first()
  await btn.scrollIntoViewIfNeeded()
  await btn.click(); await p.waitForTimeout(1300)
}
const state = (p) => p.evaluate(() => {
  const main = document.querySelector('main')
  const mtop = main.getBoundingClientRect().top
  const vis = [...main.querySelectorAll('.freeze-tbl')].filter((e) => e.getBoundingClientRect().height > 60)
  const el = vis.find((e) => e.dataset.pinned === '1') ?? vis[0]
  if (!el) return null
  const thead = el.querySelector('thead')
  const rows = [...thead.querySelectorAll('tr')]
  const tops = []
  rows.forEach((tr) => [...tr.children].forEach((c) => { const b = c.getBoundingClientRect(); if (b.width > 0 && b.height > 0) tops.push(Math.round(b.top)) }))
  return {
    mainTop: Math.round(mtop), pinned: el.dataset.pinned === '1',
    headTop: tops.length ? Math.min(...tops) : null,
    rows: rows.length,
    room: Math.round(window.innerHeight - mtop),
    tall: el.scrollHeight > Math.round(window.innerHeight - mtop) + 8,
    sh: el.scrollHeight, ch: el.clientHeight, st: Math.round(el.scrollTop),
    text: rows[rows.length - 1].textContent.replace(/\s+/g, ' ').trim().slice(0, 46),
  }
})
async function pin(p) {
  for (let y = 0; y < 12000; y += 70) {
    await p.evaluate((v) => { document.querySelector('main').scrollTop = v }, y)
    await p.waitForTimeout(50)
    if (await p.evaluate(() => !!document.querySelector('main .freeze-tbl[data-pinned="1"]'))) return true
  }
  return false
}

const VIEWS = [
  { n: '390×844', vp: { width: 390, height: 844 }, m: true },
  { n: '844×390', vp: { width: 844, height: 390 }, m: true },
  { n: '1280×800', vp: { width: 1280, height: 800 }, m: false },
]
const PAGES = ['2-1', '2-2', '2-3', '2-4', '2-5', '2-6', '2-7', '2-8', '3-1', '3-2', '4-1']

for (const v of VIEWS) {
  const { p, ctx, errs } = await open(v.vp, v.m)
  for (const no of PAGES) {
    await goMenu(p, no)
    const got = await pin(p)
    const s0 = await state(p)
    if (!s0) { ok(`${v.n} ${no} 표 확인`, false, '표 없음'); continue }
    if (!got) {
      const why = s0.tall ? `표 머리가 화면에 닿지 않음(sh=${s0.sh} room=${s0.room})` : `표가 화면보다 짧아 고정 불필요(sh=${s0.sh} ≤ room=${s0.room})`
      ok(`${v.n} ${no} ${s0.tall ? '틀 고정' : '짧은 표 — 고정 불필요(정상)'}`, !s0.tall, why)
      continue
    }
    const a = await state(p)
    const max = await p.evaluate(() => { const el = document.querySelector('main .freeze-tbl[data-pinned="1"]'); return el.scrollHeight - el.clientHeight })
    for (const frac of [0.45, 0.75]) {
      await p.evaluate((v) => { const el = document.querySelector('main .freeze-tbl[data-pinned="1"]'); el.scrollTop = v }, Math.round(max * frac))
      await p.waitForTimeout(250)
      const b = await state(p)
      ok(`${v.n} ${no} 머리행 고정(표 안 ${Math.round(frac * 100)}%)`, Math.abs(a.headTop - b.headTop) <= 2 && b.headTop >= b.mainTop - 2, `기준=${a.headTop} 지금=${b.headTop} mainTop=${b.mainTop} rows=${a.rows} "${b.text}"`)
    }
  }
  ok(`${v.n} 오류 없음`, errs.length === 0, errs.slice(0, 2).join(' / '))
  await ctx.close()
}
await br.close()
console.log('\n' + out.filter((l) => l.startsWith('FAIL')).length + ' FAIL / ' + out.length + ' checks')
