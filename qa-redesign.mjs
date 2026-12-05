import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = 'http://127.0.0.1:8099/careon/'
const OUT = '/workspace/work/areumdaun-care/shots'
const DL = '/workspace/downloads'

const srv = spawn('/workspace/tools/node/bin/node', ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '8099', '--strictPort'], {
  cwd: '/workspace/work/areumdaun-care',
  stdio: 'ignore',
})
let up = false
for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch(BASE)
    if (r.ok) { up = true; break }
  } catch { /* 아직 */ }
  await sleep(500)
}
if (!up) { console.log('FAIL dev server'); srv.kill('SIGKILL'); process.exit(1) }

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})

const errors = []
const watch = (p) => {
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
}
const result = []
const check = (name, ok, extra = '') => {
  result.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

const login = async (page) => {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.getByLabel('아이디', { exact: true }).fill('staff02')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1200)
}
const openEval = async (page) => {
  /* 모바일은 서랍을 먼저 연다 */
  const toggle = page.getByTitle('메뉴 열기')
  if (await toggle.isVisible().catch(() => false)) {
    await toggle.click()
    await page.waitForTimeout(500)
  }
  await page.locator('button[title^="평가 매뉴얼"]:visible').first().click()
  await page.waitForTimeout(900)
}
const overflow = (p) => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth))
const rowOf = (page, title) => page.locator('main button[aria-expanded]').filter({ hasText: title }).first()

/* ───── 데스크톱 1440×900 ───── */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
watch(page)
await login(page)
await openEval(page)

const rows = await page.locator('main button[aria-expanded]').count()
check('기본 진입 시 40지표 전부 표시', rows === 40, `${rows}행`)
const activeAll = await page.locator('main button[aria-pressed="true"]').first().innerText()
check('전체 필터가 기본 선택', activeAll.includes('전체'), activeAll.replace(/\n/g, ' '))
check('가로 넘침 없음(데스크톱)', (await overflow(page)) === 0, `${await overflow(page)}px`)
await page.screenshot({ path: `${OUT}/v2-evalprep.png` })
await page.screenshot({ path: `${DL}/careon-evalprep-redesign-desktop.png` })

/* 1번 운영규정 */
await rowOf(page, '운영규정').click()
await page.waitForTimeout(600)
const panel = page.locator('main').getByText('서류 작성·출력').first()
check('1번 펼침 — 서류 버튼 바가 맨 위', await panel.isVisible())
const panelText = await page.locator('main').innerText()
check('1번 — 운영위원회 회의록 메인 노출 없음', !panelText.includes('운영위원회 정기(수시) 회의록 쓰기') && !panelText.includes('정기(수시) 회의록\n공단서식 8'))
check('1번 — 운영규정 자체 서식 연결', panelText.includes('운영규정 비치·개정 기록'))
const actBtns = await page.locator('main').getByRole('button').evaluateAll((ns) =>
  ns.filter((n) => /^(작성|수정|출력|파일 올리기|저장)$/.test(n.textContent.trim())).map((n) => n.textContent.trim()),
)
check('1번 — 컬러 액션 버튼(수정·출력·저장)', actBtns.includes('수정') && actBtns.includes('출력') && actBtns.includes('저장'), JSON.stringify(actBtns))
check('1번 — 패널 밖 [파일 올리기] 제거', !actBtns.includes('파일 올리기'))
const btnBox = await page.locator('main').getByRole('button', { name: /^수정$/ }).first().boundingBox()
const barBox = await panel.boundingBox()
check('버튼 바가 패널 최상단(설명 위)', !!btnBox && !!barBox && btnBox.y < barBox.y + 120, `button y=${btnBox?.y} bar y=${barBox?.y}`)
await page.screenshot({ path: `${OUT}/v2-rule1.png` })
await page.screenshot({ path: `${DL}/careon-evalprep-redesign-rule1.png` })

/* 작성/수정 창 — 붙임 첨부 */
await page.locator('main').getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(700)
const dlg = page.locator('div.fixed.inset-0.z-50').first()
check('수정 창 열림', await dlg.isVisible())
const dlgText = await dlg.innerText()
check('창 제목이 수정 흐름', dlgText.includes('운영규정 비치·개정 기록 수정'), dlgText.split('\n')[0])
const footerBtns = await dlg.getByRole('button').evaluateAll((ns) => ns.map((n) => n.textContent.trim()).filter(Boolean))
check('창 하단 [저장] 주 버튼', footerBtns.includes('저장'), JSON.stringify(footerBtns.slice(-6)))
check('창 안에 붙임 파일 구역', dlgText.includes('붙임 파일 (사진·PDF)'))
const before = await dlg.locator('ul li').count()
await dlg.locator('input[type="file"]').setInputFiles({
  name: '2026_운영규정_개정본.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 test'),
})
await page.waitForTimeout(500)
const after = await dlg.innerText()
check('창 안에서 사진·PDF 첨부', after.includes('2026_운영규정_개정본.pdf'), `목록 ${before}→`)
await page.screenshot({ path: `${OUT}/v2-write-modal.png` })
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

/* 3번 운영위원회 */
await rowOf(page, '운영위원회').click()
await page.waitForTimeout(700)
const t3 = await page.locator('main').innerText()
check('3번 — 회의록(공단서식 8)이 메인', t3.includes('운영위원회 정기(수시) 회의록'), '')
check('3번 — 기관명이 실제 이름', t3.includes('아름다운요양원 운영위원회'), '')
const acts3 = await page.locator('main').getByRole('button').evaluateAll((ns) =>
  ns.filter((n) => /^(작성|수정|출력|저장)$/.test(n.textContent.trim())).map((n) => n.textContent.trim()),
)
check('3번 — 작성/수정·출력·저장 버튼', acts3.includes('출력') && acts3.includes('저장') && (acts3.includes('작성') || acts3.includes('수정')), JSON.stringify(acts3))
await page.screenshot({ path: `${OUT}/v2-rule3.png` })

/* 3번 작성 → 저장 흐름 */
await page.locator('main').getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(700)
const dlg3 = page.locator('div.fixed.inset-0.z-50').first()
check('3번 회의록 수정 창', (await dlg3.innerText()).includes('회의록'), (await dlg3.innerText()).split('\n')[0])
await dlg3.getByRole('button', { name: /^저장$/ }).last().click()
await page.waitForTimeout(600)
check('3번 회의록 [저장] 후 창 닫힘', (await page.locator('div.fixed.inset-0.z-50').count()) === 0)

/* 3번 출력 흐름 */
await page.locator('main').getByRole('button', { name: /^출력$/ }).last().click()
await page.waitForTimeout(700)
const dlgP = page.locator('div.fixed.inset-0.z-50').first()
check('출력(공단서식 양식) 창 열림', (await dlgP.innerText()).includes('운영위원회'), (await dlgP.innerText()).split('\n')[0])
await page.keyboard.press('Escape')
await page.waitForTimeout(400)
check('콘솔 오류 0건(데스크톱)', errors.length === 0, JSON.stringify(errors.slice(0, 3)))

/* ───── 모바일 390×844 ───── */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const mp = await mctx.newPage()
watch(mp)
await login(mp)
await openEval(mp)
await mp.waitForTimeout(400)
check('모바일 가로 넘침 없음(목록)', (await overflow(mp)) === 0, `${await overflow(mp)}px`)
const mRows = await mp.locator('main button[aria-expanded]').count()
check('모바일 40지표 표시', mRows === 40, `${mRows}행`)
await mp.screenshot({ path: `${OUT}/v2-mobile-list.png` })
await mp.screenshot({ path: `${DL}/careon-evalprep-redesign-mobile.png` })
await mp.locator('main button[aria-expanded]').filter({ hasText: '운영규정' }).first().click()
await mp.waitForTimeout(700)
check('모바일 가로 넘침 없음(펼침)', (await overflow(mp)) === 0, `${await overflow(mp)}px`)
const mActs = await mp.locator('main').getByRole('button').evaluateAll((ns) =>
  ns.filter((n) => /^(작성|수정|출력|저장)$/.test(n.textContent.trim())).map((n) => n.textContent.trim()),
)
check('모바일 컬러 버튼 노출', mActs.includes('출력') && mActs.includes('저장'), JSON.stringify(mActs))
await mp.locator('main').getByText('서류 작성·출력').first().scrollIntoViewIfNeeded()
await mp.waitForTimeout(400)
await mp.screenshot({ path: `${OUT}/v2-mobile-rule1.png` })
check('콘솔 오류 0건(모바일)', errors.length === 0, JSON.stringify(errors.slice(0, 3)))

console.log(result.join('\n'))
console.log('RESULT', result.filter((r) => r.startsWith('FAIL')).length, 'fail /', result.length)
await browser.close()
srv.kill('SIGKILL')
process.exit(0)
