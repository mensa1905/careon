import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/careon/'
const out = []
const errors = []
const ok = (n, c, x = '') => { out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); console.log(out[out.length - 1]) }
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1200 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(30000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
await page.goto(BASE, { waitUntil: 'networkidle' })
const l = page.getByLabel('아이디', { exact: true })
if (await l.count()) { await l.fill('staff01'); await page.getByLabel('비밀번호').fill('0000'); await page.getByRole('button', { name: /^로그인$/ }).first().click(); await page.waitForTimeout(2500); const a = page.getByRole('button', { name: /^확인$/ }); if (await a.count()) { await a.first().click(); await page.waitForTimeout(500) } }
await page.evaluate(() => { const k = 'areumdaun-care-v33'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.session) s.session.userId = '직5'; localStorage.setItem(k, JSON.stringify(s)) })
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000)
const g = page.locator('aside button').filter({ hasText: '요양급여 기록' }).first()
if (await g.count()) { await g.click({ force: true }).catch(() => {}); await page.waitForTimeout(600) }
await page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).last().click({ force: true })
await page.waitForTimeout(4000)
const head = await page.evaluate(() => document.querySelector('table.care-matrix thead tr')?.innerText.replace(/\n/g, ' ') ?? '')
ok('LIVE 2-1 머리글 직원 이름 없음', !/김병조|이상훈|김미숙|박선미/.test(head), head.slice(0, 100))
const rows = await page.evaluate(() => [...document.querySelectorAll('table.care-matrix tr[data-writer-row]')].map((r) => r.innerText.replace(/\n+/g, ' ').trim()))
ok('LIVE 2-1 내 서명·그날 근무자만 없음', !rows.join(' ').includes('내 서명') && !rows.join(' ').includes('그날 근무자만'))
ok('LIVE 2-1 휴무일 작성자 공란', (rows[0].match(/서명/g) || []).length === 2, rows[0])
await page.screenshot({ path: '/workspace/downloads/careon-2-1-clean-staff-live.png' })
const g2 = page.locator('aside button').filter({ hasText: '요양급여 기록' }).first()
if (!(await page.locator('aside button').filter({ hasText: '배설관찰기록' }).count())) { if (await g2.count()) { await g2.click({ force: true }).catch(() => {}); await page.waitForTimeout(500) } }
await page.locator('aside button').filter({ hasText: '배설관찰기록' }).last().click({ force: true })
await page.waitForTimeout(3000)
const ex = await page.evaluate(() => { const row = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('작성자')); return row ? [...row.querySelectorAll('td')].map((c) => c.innerText.replace(/\n+/g, ' ').trim()) : [] })
ok('LIVE 2-4 비번일 작성자 공란', ex.length === 7 && [0, 2, 3, 5, 6].every((i) => ex[i] === '') && ex[1].includes('박선미'), JSON.stringify(ex))
await page.screenshot({ path: '/workspace/downloads/careon-2-4-clean-staff-live.png' })
ok('LIVE 콘솔 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '))
console.log(`\n${out.filter((x) => x.startsWith('PASS')).length}/${out.length} PASS`)
await browser.close()
