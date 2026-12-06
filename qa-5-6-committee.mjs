/* 케어온 5-6 운영위원 — 명부·서명 등록과 3번 운영위원회(공단서식 8) 연동 검증
 * 실행: QA_PORT=8137 node qa-5-6-committee.mjs  (tmp/run-qa.sh qa-5-6-committee.mjs)
 *   또는 QA_BASE=https://mensa1905.github.io/careon/ node qa-5-6-committee.mjs
 * 스크린샷: downloads/careon-5-6-committee.png · downloads/careon-3-committee-sync.png */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.QA_BASE || `http://127.0.0.1:${process.env.QA_PORT || '8137'}/careon/`
const OUT = '/workspace/downloads/'
const SHOT = '/workspace/work/areumdaun-care/screenshots/'
const LIVE = /^https?:/.test(BASE)
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const p = await ctx.newPage()
p.setDefaultTimeout(25000)
const errs = []
p.on('console', (m) => {
  if (m.type() === 'error') errs.push(m.text())
})
p.on('pageerror', (e) => errs.push('PE ' + e.message))

/* 로그인 화면이면 로그인한다 — 이 시제품은 새로고침하면 다시 로그인해야 한다 */
async function ensureLogin() {
  const login = p.getByLabel('아이디', { exact: true })
  if (!(await login.count())) return
  await login.fill('staff01')
  await p.getByLabel('비밀번호').fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).first().click()
  await p.waitForTimeout(1600)
  const ack = p.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await p.waitForTimeout(400)
  }
  await p.waitForTimeout(600)
}

/* 값이 바뀔 때까지 조금 기다린다(화면 반영 지연) */
async function waitText(locator, re, ms = 4000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const t = await locator.innerText().catch(() => '')
    if (re.test(t)) return t
    await p.waitForTimeout(200)
  }
  return await locator.innerText().catch(() => '')
}

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
}

await p.goto(BASE, { waitUntil: 'networkidle' })
await p.waitForTimeout(600)
await ensureLogin()
await p.waitForTimeout(600)

/* 메뉴 열기 도우미 — 대분류(5 직원관리)를 펼친 뒤 그 항목을 누른다 */
const openMenu = async (group, label, drawer = false) => {
  const bar = drawer ? p.locator('aside').last() : p.locator('aside').first()
  if (drawer) {
    const opener = p.locator('header button[title*="메뉴"]').first()
    if (await opener.count()) {
      await opener.click()
      await p.waitForTimeout(600)
    }
  }
  const g = bar.locator('button').filter({ hasText: group }).first()
  if (await g.count()) {
    await g.click()
    await p.waitForTimeout(400)
  }
  await bar.locator('button').filter({ hasText: label }).first().click()
  await p.waitForTimeout(1200)
}

/* ── 1) 5. 직원관리에 5-6 운영위원 메뉴 ── */
await openMenu('직원관리', '운영위원')
const menuText0 = await p.locator('aside').first().innerText()
check('좌측 메뉴에 5-6 운영위원', /5-6\s*운영위원/.test(menuText0), (menuText0.match(/5-6[^|\n]*/) || ['없음'])[0])

const head = await p.locator('h1').first().innerText()
check('5-6 운영위원 화면', /운영위원/.test(head), head)
check('화면 머리 5-6', /5-6/.test(await p.locator('body').innerText().then((t) => t.slice(0, 3000))), '')

/* ── 2) 명부 목록 — 먼저 전체가 보인다 ── */
const table = p.locator('[data-committee-table]')
check('운영위원 명부 표', (await table.count()) === 1)
const rows0 = await p.locator('[data-committee-row]').count()
check('시드 운영위원 6명', rows0 === 6, `${rows0}명`)
const body0 = await table.innerText()
check('위원 직책 표시(시설장·종사자·보호자·지역사회)', ['시설장', '종사자 대표', '보호자 대표', '지역사회 전문가'].every((k) => body0.includes(k)), '')
check('가상 보호자 대표에 시연 서명', /박정숙[\s\S]{0,120}시연/.test(body0), '')

/* ── 3) 새 운영위원 등록 ── */
await p.getByRole('button', { name: /운영위원 등록/ }).first().click()
await p.waitForTimeout(500)
await p.getByLabel('위원 성명').fill('오세라')
await p.locator('[aria-label="위원 구분"] button').filter({ hasText: '지역사회 전문가' }).first().click()
await p.getByLabel('위원 연락처').fill('010-0000-0042')
await p.getByLabel('위원 소속·비고').fill('김포시노인복지관 사회복지사')
await p.getByRole('button', { name: /명부에 올리기/ }).first().click()
await p.waitForTimeout(800)

const newRow = p.locator('[data-committee-row]').filter({ hasText: '오세라' }).first()
check('새 위원이 명부에 등록됨', (await newRow.count()) === 1)
check('등록 직후 서명 미등록 표시', /미등록/.test(await newRow.innerText()), (await newRow.innerText()).replace(/\n/g, ' / '))
const rows1 = await p.locator('[data-committee-row]').count()
check('명부 7명으로 늘어남', rows1 === 7, `${rows1}명`)
const sumAfterAdd = await waitText(p.locator('[data-committee-summary]'), /6\s*\/\s*7명/)
check('서명 등록 현황 갱신(6/7)', /6\s*\/\s*7명/.test(sumAfterAdd), sumAfterAdd.replace(/\n/g, ' ').slice(0, 80))

/* ── 4) 자동 필기체 서명 생성 → 등록 ── */
await newRow.getByRole('button', { name: /서명 등록/ }).click()
await p.waitForTimeout(600)
const dlg = p.locator('[data-committee-sign-dialog]')
check('서명 등록 창 열림', (await dlg.count()) === 1)
check('손서명 패드 제공(마우스·터치)', (await dlg.locator('canvas[data-sign-pad]').count()) === 1)
await dlg.getByRole('button', { name: /자동 필기체 서명 생성/ }).click()
await p.waitForTimeout(2500)
const autoImg = dlg.locator('[data-auto-sign] img')
check('자동 필기체 서명 생성', (await autoImg.count()) === 1, (await autoImg.count()) ? await autoImg.getAttribute('src').then((s) => (s || '').slice(0, 22)) : '없음')
const srcLen = (await autoImg.getAttribute('src'))?.length ?? 0
check('서명 이미지가 PNG data URL', srcLen > 2000, `${srcLen}자`)
await p.locator('.fixed').getByRole('button', { name: /^서명 등록$/ }).last().click()
await p.waitForTimeout(900)
const rowText = await newRow.innerText()
check('등록한 서명이 명부에 표시', /시연/.test(rowText) && (await newRow.locator('img[alt="서명"]').count()) === 1, rowText.replace(/\n/g, ' / '))
const sumAfterSign = await waitText(p.locator('[data-committee-summary]'), /7\s*\/\s*7명/)
check('서명 현황 7/7', /7\s*\/\s*7명/.test(sumAfterSign), sumAfterSign.replace(/\n/g, ' ').slice(0, 80))

await p.waitForTimeout(2600) /* 저장 안내 띠가 사라진 뒤 */
await p.screenshot({ path: OUT + 'careon-5-6-committee.png' })
await p.screenshot({ path: SHOT + 'qa-5-6-committee.png' })

/* ── 5) 저장 후 새로고침해도 남는가 ── */
await p.reload({ waitUntil: 'networkidle' })
await p.waitForTimeout(1500)
await ensureLogin()
await p.waitForTimeout(900)
if (!(await p.locator('[data-committee-table]').count())) await openMenu('직원관리', '운영위원')
check('새로고침 뒤에도 등록 위원 유지', (await p.locator('[data-committee-row]').filter({ hasText: '오세라' }).count()) === 1)

/* ── 6) 3번 운영위원회 회의록 — 작성 창 참석 위원 ── */
await p.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
await p.waitForTimeout(1200)
const row3 = p.locator('button[aria-expanded]').filter({ hasText: /^3\s*운영위원회/ }).first()
if ((await row3.getAttribute('aria-expanded')) !== 'true') {
  await row3.click()
  await p.waitForTimeout(700)
}
const p3 = await p.locator('[data-committee-panel]').first().innerText()
check('3번 패널 명부에 새 위원 반영', p3.includes('오세라'), p3.replace(/\n/g, ' / ').slice(0, 100))

const form8 = p.locator('[data-form-row="8"]').first()
await form8.waitFor({ state: 'visible', timeout: 10000 })
await form8.locator('button').filter({ hasText: /수정|작성/ }).first().click()
await p.waitForTimeout(900)
const picker = p.locator('[data-attend-picker]')
check('회의록 작성 창에 참석 위원 고르기', (await picker.count()) === 1)
const chips = await picker.locator('button').count()
check('참석 위원 칩 7명(새 위원 포함)', chips === 7, `${chips}명`)
await picker.scrollIntoViewIfNeeded()
await p.waitForTimeout(400)
await p.screenshot({ path: OUT + 'careon-3-committee-picker.png' })
check('새 위원 칩 노출', (await picker.innerText()).includes('오세라'))
/* 참석 위원 칩을 건드리면 회의록 '출석위원' 글자도 같이 바뀐다 — 새 위원을 껐다 켜서 확인 */
const chipSera = picker.locator('button').filter({ hasText: '오세라' }).first()
await chipSera.click()
await p.waitForTimeout(350)
await chipSera.click()
await p.waitForTimeout(450)
const attendeeVals = await p.locator('input, textarea').evaluateAll((els) => els.map((e) => e.value).filter((v) => v && v.includes('(')))
check('참석 위원을 고르면 출석위원 칸도 함께 바뀜(새 위원 포함)', attendeeVals.some((v) => v.includes('오세라')), attendeeVals.join(' | ').slice(0, 140))

/* 공단 양식으로 보기 → 빈칸 채우기 → 미리보기(인쇄 서식) */
await p.locator('.fixed').getByRole('button', { name: /공단 양식으로 보기/ }).first().click()
await p.waitForTimeout(900)
if (await p.getByRole('button', { name: /다음 · 빈칸 채우기/ }).count()) {
  await p.getByRole('button', { name: /다음 · 빈칸 채우기/ }).first().click()
  await p.waitForTimeout(500)
}
await p.getByRole('button', { name: /미리보기/ }).first().click()
await p.waitForTimeout(900)
const blk = p.locator('[data-sign-block="committee"]')
check('공단서식 8 참석 위원 서명란', (await blk.count()) === 1)
const blkText = await blk.innerText()
check('서명란에 새 위원 이름·직책', blkText.includes('오세라') && blkText.includes('지역사회 전문가'), blkText.replace(/\n/g, ' / ').slice(0, 120))
const stampImgs = await blk.locator('img').count()
check('서명란에 등록 서명 자동 날인(7명)', stampImgs === 7, `서명 이미지 ${stampImgs}개`)
await blk.scrollIntoViewIfNeeded()
await p.waitForTimeout(400)
await p.screenshot({ path: OUT + 'careon-3-committee-sync.png' })
await blk.screenshot({ path: SHOT + 'qa-3-sign-block.png' })
const closeBtn = p.locator('.fixed').getByRole('button', { name: /^닫기$/ }).first()
if (await closeBtn.count()) {
  await closeBtn.click()
  await p.waitForTimeout(400)
}

/* ── 7) 넘침·콘솔 ── */
const ovD = await p.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
check('1440 가로 넘침 0px', ovD.d <= ovD.w + 1, `${ovD.d}/${ovD.w}`)

/* 모바일 390 — 5-6 화면 다시 열어 확인 */
await p.setViewportSize({ width: 390, height: 844 })
await p.waitForTimeout(700)
await openMenu('직원관리', '운영위원', true)
const ovM = await p.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
check('390 가로 넘침 0px', ovM.d <= ovM.w + 1, `${ovM.d}/${ovM.w}`)
check('모바일에서도 명부 7명', (await p.locator('[data-committee-row]').count()) === 7)
await p.screenshot({ path: SHOT + 'qa-5-6-mobile.png' })

check('콘솔 오류 0건', errs.length === 0, errs.slice(0, 3).join(' | '))

console.log('\n=== 요약 ===')
console.log(`통과 ${results.filter((r) => r.ok).length}/${results.length}${LIVE ? ' (라이브)' : ' (로컬)'}`)
const fails = results.filter((r) => !r.ok)
if (fails.length) console.log('실패:', fails.map((f) => f.name).join(', '))
await browser.close()
process.exit(fails.length ? 1 : 0)
