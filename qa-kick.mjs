import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8198
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(ROOT, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch {
    res.writeHead(404)
    res.end('nf')
  }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${PORT}/careon/`
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const out = []
const ok = (n, c, x = '') => {
  const l = `${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`
  out.push(l)
  console.log(l)
}
const overflowOf = (page) =>
  page.evaluate(`(() => {
    const d = document.documentElement
    const list = [...document.querySelectorAll('main *, [class*="card"]')]
    let worst = 0, who = ''
    for (const el of list) {
      const r = el.getBoundingClientRect()
      if (r.right > d.clientWidth + 1) { const over = r.right - d.clientWidth; if (over > worst) { worst = over; who = (el.className || '').toString().slice(0, 40) } }
    }
    return { doc: d.scrollWidth - d.clientWidth, body: document.body.scrollWidth - d.clientWidth, worst: Math.round(worst), who }
  })()`)

async function open(page, mobile = false) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const login = page.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1500)
    const ack = page.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) {
      await ack.first().click()
      await page.waitForTimeout(400)
    }
  }
  if (mobile) {
    await page.waitForTimeout(1600)
    const opener = page.locator('header button[title*="메뉴"]').first()
    if (await opener.count()) {
      await opener.click()
      await page.waitForTimeout(900)
    }
    await page.locator('aside').last().locator('button').filter({ hasText: '평가 매뉴얼' }).first().click()
  } else {
    await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
  }
  await page.waitForTimeout(1200)
}

/* ───────────── 데스크톱 1440×900 ───────────── */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await open(page)

ok('10-11 진입', await page.getByText('평가 매뉴얼', { exact: false }).first().isVisible())
const summary = await page.getByText(/충족 차단 \d+/).first().textContent().catch(() => '')
ok('상단 요약 — 충족 차단', /충족 차단/.test(summary || ''), summary || '')
const topRisk = await page.getByRole('button', { name: /가장 큰 위험/ }).first().textContent().catch(() => '')
ok('가장 큰 위험 문구', /가장 큰 위험/.test(topRisk || ''), (topRisk || '').slice(0, 80))
ok('감점 방지 킥 라벨', await page.getByText('감점 방지 킥').first().isVisible())

await page.getByRole('button', { name: /^전체 \d+$/ }).first().click()
await page.waitForTimeout(400)

for (const [no, word] of [
  [1, '운영규정'],
  [3, '운영위원회'],
  [16, '야간보호'],
  [18, '노인인권보호'],
  [26, '목욕 서비스'],
]) {
  const row = page.locator('button[aria-expanded]').filter({ hasText: word }).first()
  const txt = (await row.textContent()) || ''
  ok(`지표 ${no} — 부족 표시`, /부족/.test(txt), txt.replace(/\s+/g, ' ').slice(0, 110))
  ok(`지표 ${no} — 구체 사유`, /누락|공란|불인정|미달|미확인/.test(txt), '')
}

/* 지표 3 펼침 — 킥 목록·사유·동선 */
const row3 = page.locator('button[aria-expanded]').filter({ hasText: '운영위원회' }).first()
await row3.click()
await page.waitForTimeout(500)
const panel3 = await page.locator('text=감점 방지 킥').nth(1).isVisible().catch(() => false)
ok('지표 3 펼침 — 킥 목록', panel3)
ok('지표 3 — 종사자 대표 발언 사유', await page.getByText(/종사자 대표 발언' 누락|종사자 대표 발언.*누락/).first().isVisible())
ok('지표 3 — 처우개선·인권교육 킥', await page.getByText('처우개선 의견·반영').first().isVisible())
await page.screenshot({ path: '/workspace/downloads/careon-kick-evalprep.png', fullPage: false })

/* '칸으로' → 서식 8 작성 모달 + Q&A 킥 체크 */
const goBtn = page.locator('div').filter({ hasText: /종사자 대표 발언/ }).last().getByRole('button', { name: /칸으로/ }).first()
await goBtn.click().catch(async () => {
  await page.getByRole('button', { name: /칸으로/ }).first().click()
})
await page.waitForTimeout(900)
ok('서식 8 작성 모달', await page.getByText(/운영위원회 정기\(수시\) 회의록 쓰기/).first().isVisible().catch(() => false))
ok('모달 — Q&A 킥 체크', await page.getByText(/원장님이 자주 놓치는 감점 포인트/).first().isVisible())
ok('모달 — 종사자 대표 발언 칸', await page.getByText('종사자 대표 발언 요지').first().isVisible().catch(() => false))
await page.screenshot({ path: '/workspace/downloads/careon-kick-modal.png', fullPage: false })
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

/* 1 운영규정 — 11항목 클릭 체크 루트: (5)특별보호를 눌러 저장하면 사유가 (8)만 남는다 */
const row1 = page.locator('button[aria-expanded]').filter({ hasText: '운영규정' }).first()
await row1.click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /칸으로/ }).first().click()
await page.waitForTimeout(900)
ok('901 작성 모달', await page.getByText(/운영규정 비치·개정 기록 쓰기/).first().isVisible().catch(() => false))
const chk5 = page.locator('tr').filter({ hasText: '(5) 특별보호' }).first()
await chk5.getByRole('button').first().click()
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-kick-901.png', fullPage: false })
await page.getByRole('button', { name: /승인 요청/ }).click()
await page.waitForTimeout(1100)
const row1after = (await row1.textContent()) || ''
ok('킥 체크 저장 → 사유 재계산((5) 사라짐)', !/\(5\)/.test(row1after) && /\(8\)/.test(row1after), row1after.replace(/\s+/g, ' ').slice(0, 120))
await row1.click()
await page.waitForTimeout(300)

/* 18 — 1-1-3 서명 연동 확인 */
const row18 = page.locator('button[aria-expanded]').filter({ hasText: '노인인권보호' }).first()
await row18.click()
await page.waitForTimeout(500)
ok('지표 18 — 1-1-3 서명 누락 사유', await page.getByText(/노인학대 예방 안내 서명 누락/).first().isVisible())
/* 19 생애말기돌봄 — '주의' 등급 킥은 부족으로 내려가지 않는다 */
const row19 = page.locator('button[aria-expanded]').filter({ hasText: '생애말기돌봄' }).first()
const t19 = (await row19.textContent()) || ''
ok('지표 19 — 주의(부족 아님)·사유', /임종돌봄 교육 기록 없음/.test(t19) && !/부족/.test(t19), t19.replace(/\s+/g, ' ').slice(0, 110))
const link113 = page.getByRole('button', { name: /칸으로/ }).first()
if (await link113.count()) {
  await link113.click()
  await page.waitForTimeout(1000)
}
const binderOpen = await page.getByText(/수급자 개인 편철|개인 편철/).first().isVisible().catch(() => false)
ok('18 킥 → 1-1-3(개인 편철) 이동', binderOpen)

/* 홈 대시보드 */
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1600)
const homeCard = page.getByText('평가 감점 방지 (킥)').first()
ok('홈 — 감점 방지 대시보드', await homeCard.isVisible())
const homeTop = await page.getByText(/가장 큰|충족 차단/).first().textContent().catch(() => '')
ok('홈 — 요약 타일', await page.getByText('충족 차단 킥').first().isVisible(), homeTop || '')
await page.screenshot({ path: '/workspace/downloads/careon-kick-dashboard.png', fullPage: false })

const ov1 = await overflowOf(page)
ok('데스크톱 가로 넘침 0px', ov1.doc <= 0 && ov1.body <= 0, JSON.stringify(ov1))

/* 홈의 감점 위험 타일 → 평가 매뉴얼 해당 지표가 바로 펼쳐진다 */
await page.getByRole('button', { name: /목욕 서비스/ }).first().click()
await page.waitForTimeout(1300)
const opened = await page.getByText(/목욕 전·후 상태 체크만/).first().isVisible().catch(() => false)
ok('홈 위험 타일 → 지표 26 펼침', opened)

/* ───────────── 모바일 390×844 ───────────── */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const mpage = await mctx.newPage()
mpage.setDefaultTimeout(20000)
mpage.on('console', (m) => {
  if (m.type() === 'error') errors.push('MOBILE ' + m.text())
})
mpage.on('pageerror', (e) => errors.push('MOBILE PAGEERROR ' + e.message))
await mpage.goto(BASE, { waitUntil: 'networkidle' })
const mlogin = mpage.getByLabel('아이디', { exact: true })
if (await mlogin.count()) {
  await mlogin.fill('staff01')
  await mpage.getByLabel('비밀번호').fill('0000')
  await mpage.getByRole('button', { name: /^로그인$/ }).first().click()
  await mpage.waitForTimeout(1600)
  const mack = mpage.getByRole('button', { name: /^확인$/ })
  if (await mack.count()) {
    await mack.first().click()
    await mpage.waitForTimeout(400)
  }
}
await mpage.waitForTimeout(1400)
const mobileHome = await mpage.getByText('평가 감점 방지 (킥)').first().isVisible().catch(() => false)
ok('모바일 홈 — 감점 방지 대시보드', mobileHome)
const ov2 = await overflowOf(mpage)
ok('모바일 홈 가로 넘침 0px', ov2.doc <= 0 && ov2.body <= 0, JSON.stringify(ov2))
await mpage.screenshot({ path: '/workspace/downloads/careon-kick-mobile.png', fullPage: false })

/* 모바일 평가 매뉴얼 — 사유 표시·넘침 */
const mopener = mpage.locator('header button[title*="메뉴"]').first()
if (await mopener.count()) {
  await mopener.click()
  await mpage.waitForTimeout(800)
}
await mpage.locator('aside').last().locator('button').filter({ hasText: '평가 매뉴얼' }).first().click()
await mpage.waitForTimeout(1200)
ok('모바일 10-11 — 충족 차단 요약', await mpage.getByText(/충족 차단 \d+/).first().isVisible())
const mrow = mpage.locator('button[aria-expanded]').filter({ hasText: '운영위원회' }).first()
ok('모바일 지표 3 — 구체 사유', /누락/.test((await mrow.textContent()) || ''))
const ov3 = await overflowOf(mpage)
ok('모바일 10-11 가로 넘침 0px', ov3.doc <= 0 && ov3.body <= 0, JSON.stringify(ov3))
await mpage.screenshot({ path: '/workspace/downloads/careon-kick-mobile-evalprep.png', fullPage: false })

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log('\n--- RESULT ---')
console.log(out.filter((l) => l.startsWith('FAIL')).length ? out.filter((l) => l.startsWith('FAIL')).join('\n') : 'ALL PASS')
await browser.close()
server.close()
