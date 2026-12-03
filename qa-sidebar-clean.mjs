/* 검증 — ①좌측 메뉴 단계 머리줄 제거 ②2-2 신체제재 메뉴 제외 ③1-1-3 신체제재 설명서·기록 ④7번 본인부담금 재번호 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8099/careon/'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const errors = []
const ok = (c, m) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`)
  if (!c) process.exitCode = 1
}

const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
/* 시설장(김병조) 계정으로 로그인 — 제재 기록 쓰기 권한 확인 */
await page.locator('input[aria-label="아이디"]').fill('staff01')
await page.locator('input[aria-label="비밀번호"]').fill('0000')
await page.getByRole('button', { name: '로그인', exact: true }).click()
await page.waitForTimeout(1200)

const aside = page.locator('aside').first()
const text = async () => (await aside.innerText()).replace(/\u00a0/g, ' ')

/* 모든 대분류 펼치기 */
const heads = aside.locator('nav > div > button')
for (let i = 0, n = await heads.count(); i < n; i++) {
  await heads.nth(i).click()
  await page.waitForTimeout(100)
}
await page.waitForTimeout(300)
const full = await text()

/* ① 단계 머리줄 제거 */
const stages = full.split('\n').map((s) => s.trim()).filter((s) => ['계획', '실행', '결과', '서명', '기타'].includes(s))
ok(stages.length === 0, `단계 머리줄(계획·실행·결과) 0개 — ${JSON.stringify(stages)}`)

/* ② 2번 대분류 = 2-1만, 신체제재 메뉴 없음 */
const g2 = aside.locator('nav > div').filter({ has: page.locator('button', { hasText: '요양급여 기록' }) }).first()
const g2items = (await g2.innerText()).replace(/\u00a0/g, ' ').split('\n').map((s) => s.trim()).filter((s) => /^2-\d/.test(s))
ok(g2items.length === 1 && g2items[0].startsWith('2-1'), `2번 대분류는 2-1 하나 — ${JSON.stringify(g2items)}`)
ok(!/신체제재/.test(full), '좌측 메뉴에 신체제재 기록 없음')

/* ④ 7번 본인부담금 — 7-1~7-7 재번호, 제외 4개 없음 */
const g7 = aside.locator('nav > div').filter({ has: page.locator('button', { hasText: '본인 부담금관리' }) }).first()
const g7text = (await g7.innerText()).replace(/\u00a0/g, ' ')
const g7items = g7text.split('\n').map((s) => s.trim()).filter((s) => /^7-\d/.test(s))
const want7 = ['7-1', '7-2', '7-3', '7-4', '7-5', '7-6', '7-7']
const want7label = ['본인부담금 간편계산기', '본인부담금 청구관리', '본인부담금 입금관리', '본인부담금 미납관리', '본인부담금 수납대장 리포트', '본인부담금 수납,환불내역', '의료비공제(연말정산)']
ok(
  g7items.length === 7 && want7.every((w, i) => g7items[i] === w) && want7label.every((w) => g7text.includes(w)),
  `7번 항목 7개·번호 7-1~7-7 연속 — ${JSON.stringify(g7items)}`,
)
ok(!/자동이체|간편결제|청구대장 리포트|입금대장 리포트/.test(g7text), '제외한 4개(자동이체·간편결제·청구대장·입금대장) 좌측 메뉴에 없음')

/* 스크린샷 — 좌측 메뉴 정리(맨 위 1~3번 대분류가 보이게) */
await aside.locator('nav').evaluate((el) => (el.scrollTop = 0))
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-sidebar-clean.png' })
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/sidebar-clean.png' })

/* ③ 1-1-3 신체제재 — 설명서·동의서 + 기록 표 */
await page.getByPlaceholder(/메뉴 검색/).fill('1-1-3')
await page.waitForTimeout(300)
await page.locator('nav button').filter({ hasText: /^1-1-3/ }).first().click()
await page.waitForTimeout(900)
ok(await page.getByText('각종 서약서 및 동의서').first().isVisible(), '1-1-3 각종 서약서 및 동의서 화면 열림')

const docTitle = page.getByText('수급자 제재에 관한 설명서·동의서').first()
await docTitle.scrollIntoViewIfNeeded()
ok(await docTitle.isVisible(), '수급자 제재에 관한 설명서·동의서 카드 있음')
await page.locator('button', { hasText: '수급자 제재에 관한 설명서·동의서' }).first().click()
await page.waitForTimeout(400)
const body = await page.locator('body').innerText()
ok(/절 박 성/.test(body) && /비대체성/.test(body) && /일 시 성/.test(body), '절박성·비대체성·일시성 3원칙 문구')
ok(/수급자 제재 목적/.test(body) && /수급자 제재 방법/.test(body) && /제재 시간/.test(body), '1 목적 / 2 방법 / 3 시간 조항')
ok(/침대 난간 올림, 휠체어 안전벨트 착용, 침대 및 휠체어 식판/.test(body), '제재 방법 원문(침대 및 휠체어 식판)')
ok(!/친대/.test(body), '원문 오타(친대) 없음')
ok(/동의자\(보호자\)/.test(body) && /확인자\(시설장\)/.test(body), '동의자(보호자)·확인자(시설장) 서명란')

/* 기록 표 */
const rec = page.getByText('수급자 제재 기록').first()
await rec.scrollIntoViewIfNeeded()
ok(await rec.isVisible(), '수급자 제재 기록 카드 있음')
const recBody = await page.locator('body').innerText()
ok(/어르신 본인이나 타인의 신체적 손상을 예방하기 위해/.test(recBody), '제재사유 ① 문구')
ok(/휠체어 안전벨트, 식탁/.test(recBody), '제재방법 ⑦ 문구')
ok(/오른쪽 손목 억제/.test(recBody) && /기타\(\s*직접 입력\s*\)/.test(recBody), '제재방법 ①·⑧(기타 직접입력) 있음')
ok(/통지대상자/.test(recBody) && /통지일시/.test(recBody) && /통지방법/.test(recBody), '표 열(통지대상자·통지일시·통지방법) 있음')

/* 기록 1건 추가 */
const log = page.locator('[data-restraint-log]').first()
const rowCount = await log.locator('tbody tr').count()
await log.locator('button', { hasText: '기록 추가' }).first().click()
await page.waitForTimeout(300)
await log.locator('button', { hasText: '침대에서 낙상예방' }).first().click()
await log.locator('button', { hasText: '휠체어 안전벨트, 식탁' }).first().click()
await log.locator('button', { hasText: '저장' }).first().click()
await page.waitForTimeout(600)
const rowsNow = await log.locator('tbody tr').count()
const newRow = await log.locator('tbody tr').first().innerText()
ok(rowsNow === rowCount + 1 && /②/.test(newRow) && /⑦/.test(newRow) && /김병조/.test(newRow), `추가한 기록(사유 ② · 방법 ⑦ · 제재자 김병조) 표에 남음 — ${JSON.stringify(newRow.replace(/\s+/g, ' ').slice(0, 120))}`)
await page.screenshot({ path: '/workspace/downloads/careon-restraint-113.png' })
/* 설명서 카드 자체를 한 장 더 — 제목·3원칙·1~3항·서명란 */
const docCard = page.locator('div.overflow-hidden.rounded-xl', { hasText: '수급자 제재에 관한 설명서·동의서' }).first()
await docCard.scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await docCard.screenshot({ path: '/workspace/downloads/careon-restraint-doc.png' })
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/restraint-113.png' })

ok(errors.length === 0, `콘솔 오류 ${errors.length}건${errors.length ? ' — ' + errors.slice(0, 3).join(' | ') : ''}`)

await browser.close()
console.log(process.exitCode ? 'RESULT: FAIL' : 'RESULT: OK')
