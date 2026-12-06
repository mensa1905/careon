/* 라이브 반영 확인 — 가로 모드 메뉴 펼침 · 일지 표 날짜/요일 머리행 틀 고정 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/careon/'
const out = []
const ok = (n, c, x = '') => { out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`) }
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
async function open(vp, m) {
  const ctx = await br.newContext({ viewport: vp, locale: 'ko-KR', isMobile: m, hasTouch: m, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); p.setDefaultTimeout(25000)
  const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(BASE, { waitUntil: 'networkidle' })
  const login = p.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01'); await p.getByLabel('비밀번호').fill('0000')
    await p.getByRole('button', { name: /^로그인$/ }).first().click(); await p.waitForTimeout(1800)
    const ack = p.getByRole('button', { name: /^확인$/ }); if (await ack.count()) { await ack.first().click(); await p.waitForTimeout(400) }
  }
  return { p, ctx, errs }
}
async function goMenu(p, no) {
  const opener = p.locator('header button[title*="메뉴"]').first()
  if (await opener.isVisible().catch(() => false)) { await opener.click(); await p.waitForTimeout(500) }
  const s = p.locator('aside:visible input[placeholder*="메뉴 검색"]').first()
  await s.fill(no); await p.waitForTimeout(450)
  const b = p.locator(`aside:visible nav button[title^="${no} "]`).first()
  await b.scrollIntoViewIfNeeded(); await b.click(); await p.waitForTimeout(1600)
}
async function pin(p) {
  for (let y = 0; y < 12000; y += 70) {
    await p.evaluate((v) => { document.querySelector('main').scrollTop = v }, y); await p.waitForTimeout(60)
    if (await p.evaluate(() => !!document.querySelector('main .freeze-tbl[data-pinned="1"]'))) return
  }
}
const head = (p) => p.evaluate(() => {
  const main = document.querySelector('main')
  const el = document.querySelector('main .freeze-tbl[data-pinned="1"]')
  if (!el) return null
  const tops = []
  ;[...el.querySelectorAll('thead tr')].forEach((tr) => [...tr.children].forEach((c) => { const b = c.getBoundingClientRect(); if (b.width > 0 && b.height > 0) tops.push(Math.round(b.top)) }))
  return { head: Math.min(...tops), mainTop: Math.round(main.getBoundingClientRect().top) }
})

/* 가로 모드 메뉴 */
{
  const { p, ctx, errs } = await open({ width: 844, height: 390 }, true)
  await p.locator('header button[title*="메뉴"]').first().click(); await p.waitForTimeout(700)
  const navH = await p.evaluate(() => Math.round([...document.querySelectorAll('aside')].pop().querySelector('nav').clientHeight))
  ok('라이브 가로 844×390 메뉴 목록 높이', navH >= 250, `${navH}px / 390px`)
  await p.locator('aside:visible nav > div > button').filter({ hasText: '간호급여 기록' }).first().click()
  await p.waitForTimeout(700)
  const vis = await p.evaluate(() => {
    const aside = [...document.querySelectorAll('aside')].pop(); const nav = aside.querySelector('nav'); const nr = nav.getBoundingClientRect()
    const bs = [...aside.querySelectorAll('nav button[title^="3-"]')]
    return { n: bs.length, inView: bs.filter((b) => { const r = b.getBoundingClientRect(); return r.top >= nr.top - 1 && r.bottom <= nr.bottom + 1 }).length }
  })
  ok('라이브 가로 모드 하위 메뉴 펼침', vis.n >= 8 && vis.inView >= 5, `${vis.inView}/${vis.n} 보임`)
  await p.locator('aside:visible nav button[title^="3-1 "]').first().click(); await p.waitForTimeout(1500)
  ok('라이브 가로 모드 하위 메뉴 이동', /간호/.test(await p.evaluate(() => document.querySelector('h1')?.textContent ?? '')))
  ok('라이브 가로 모드 오류 없음', errs.length === 0, errs.slice(0, 1).join(''))
  await ctx.close()
}
/* 세로·가로·데스크톱 틀 고정 */
for (const [nm, vp, m] of [['390×844', { width: 390, height: 844 }, true], ['844×390', { width: 844, height: 390 }, true], ['1280×800', { width: 1280, height: 800 }, false]]) {
  const { p, ctx, errs } = await open(vp, m)
  for (const [no, label] of [['2-1', '요양급여제공 기록지'], ['3-1', '간호일지']]) {
    await goMenu(p, no)
    await pin(p)
    const a = await head(p)
    if (!a) { ok(`라이브 ${nm} ${no} ${label} 틀 고정`, false, '표 머리가 붙지 않음'); continue }
    const max = await p.evaluate(() => { const el = document.querySelector('main .freeze-tbl[data-pinned="1"]'); return el.scrollHeight - el.clientHeight })
    await p.evaluate((v) => { document.querySelector('main .freeze-tbl[data-pinned="1"]').scrollTop = v }, Math.round(max * 0.6))
    await p.waitForTimeout(350)
    const b = await head(p)
    ok(`라이브 ${nm} ${no} ${label} — 날짜·요일 줄 고정`, Math.abs(a.head - b.head) <= 2 && b.head >= b.mainTop - 2, `붙은 자리=${a.head} 내린 뒤=${b.head} 탭줄=${b.mainTop}`)
  }
  ok(`라이브 ${nm} 오류 없음`, errs.length === 0, errs.slice(0, 1).join(''))
  await ctx.close()
}
await br.close()
console.log('\n' + out.filter((l) => l.startsWith('FAIL')).length + ' FAIL / ' + out.length)
