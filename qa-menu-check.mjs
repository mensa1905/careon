import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'http://127.0.0.1:8931/careon/'
const out = []
const ok = (n, c, x = '') => { out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`) }
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
async function open(vp, m) {
  const ctx = await br.newContext({ viewport: vp, locale: 'ko-KR', isMobile: m, hasTouch: m, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); p.setDefaultTimeout(20000)
  await p.goto(BASE, { waitUntil: 'networkidle' })
  const login = p.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01'); await p.getByLabel('비밀번호').fill('0000')
    await p.getByRole('button', { name: /^로그인$/ }).first().click(); await p.waitForTimeout(1500)
    const ack = p.getByRole('button', { name: /^확인$/ }); if (await ack.count()) { await ack.first().click(); await p.waitForTimeout(300) }
  }
  return { p, ctx }
}
for (const [nm, vp] of [['가로 844×390', { width: 844, height: 390 }], ['가로 667×375', { width: 667, height: 375 }], ['세로 390×844', { width: 390, height: 844 }]]) {
  const { p, ctx } = await open(vp, true)
  await p.locator('header button[title*="메뉴"]').first().click(); await p.waitForTimeout(600)
  const geo = () => p.evaluate(() => {
    const aside = [...document.querySelectorAll('aside')].pop()
    const nav = aside.querySelector('nav')
    return { navH: Math.round(nav.clientHeight), headH: Math.round(nav.getBoundingClientRect().top), sh: nav.scrollHeight, vh: window.innerHeight }
  })
  const g0 = await geo()
  ok(`${nm} 메뉴 목록 자리 확보`, g0.navH >= g0.vh * 0.5, JSON.stringify(g0))
  // 3번 대분류 펼치기
  const grp = p.locator('aside:visible nav > div > button').filter({ hasText: '간호급여 기록' }).first()
  await grp.click(); await p.waitForTimeout(600)
  const items = await p.evaluate(() => {
    const aside = [...document.querySelectorAll('aside')].pop()
    const nav = aside.querySelector('nav')
    const nr = nav.getBoundingClientRect()
    return [...aside.querySelectorAll('nav button[title^="3-"]')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.title.split(' ')[0], inView: r.top >= nr.top - 1 && r.bottom <= nr.bottom + 1 } })
  })
  ok(`${nm} 3번 하위 메뉴 펼침`, items.length >= 8, `${items.length}개`)
  ok(`${nm} 펼친 하위 메뉴가 화면 안`, items.slice(0, 5).every((i) => i.inView), items.map((i) => `${i.t}${i.inView ? '' : '(밖)'}`).join(' '))
  // 하위 메뉴 눌러 이동
  const sub = p.locator('aside:visible nav button[title^="3-1 "]').first()
  await sub.scrollIntoViewIfNeeded(); await sub.click(); await p.waitForTimeout(1300)
  const gone = await p.evaluate(() => !document.querySelector('aside')?.closest('.fixed'))
  const title = await p.evaluate(() => document.querySelector('h1')?.textContent ?? '')
  ok(`${nm} 하위 메뉴 클릭 → 화면 이동·서랍 닫힘`, gone && /간호/.test(title), `"${title.trim().slice(0, 24)}"`)
  await p.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/menu-${vp.width}.png` })
  await ctx.close()
}
await br.close()
console.log('\n' + out.filter((l) => l.startsWith('FAIL')).length + ' FAIL / ' + out.length)
