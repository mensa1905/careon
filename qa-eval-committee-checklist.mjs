/* 케어온 평가 매뉴얼 — 운영위원 서명(공단서식 8 날인)·13개 개별 체크·2단계 체크·서류 배지·현장 체크리스트 검증
 * 실행: 로컬 정적 서버(docs)나 라이브 주소를 QA_PORT/BASE 로 지정한 뒤 node로 돌린다.
 *   QA_PORT=8137 node qa-eval-committee-checklist.mjs   (http://127.0.0.1:<port>/careon/)
 * 스크린샷은 downloads/careon-*.png 로 저장된다. */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || `http://127.0.0.1:${process.env.QA_PORT || '8137'}/careon/`
const OUT = '/workspace/downloads/'
const SHOT = '/workspace/work/areumdaun-care/screenshots/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errs = []
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
p.on('pageerror', (e) => errs.push('PE ' + e.message))

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
}

await p.goto(BASE, { waitUntil: 'networkidle' })
await p.waitForTimeout(500)
await p.locator('input').first().fill('staff01')
await p.locator('input[type="password"]').first().fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).click()
await p.waitForTimeout(800)
await p.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
await p.waitForTimeout(900)

const rowOf = (re) => p.locator('button').filter({ hasText: re }).first()
const openItem = async (re) => {
  const row = rowOf(re)
  await row.click()
  await p.waitForTimeout(450)
  return row.locator('xpath=following-sibling::div[1]')
}

/* ── 1) 3번 운영위원회 — 운영위원 서명 등록 ── */
let panel3 = await openItem(/^3\s*운영위원회/)
const cp = p.locator('[data-committee-panel]')
check('3번 패널에 운영위원 서명 등록 카드', (await cp.count()) === 1)
check('운영위원 명부 6명', (await cp.locator('[data-member]').count()) === 6, String(await cp.locator('[data-member]').count()))
console.log('위원 카드:', (await cp.innerText()).replace(/\n/g, ' | ').slice(0, 400))

/* ── 2) 모바일 폭에서 보호자 대표 서명 등록(손서명 패드) ── */
await p.setViewportSize({ width: 390, height: 844 })
await p.waitForTimeout(600)
const member3 = p.locator('[data-member="위3"]')
await member3.getByRole('button', { name: /서명 등록|다시/ }).click()
await p.waitForTimeout(500)
const pad = p.locator('canvas[data-sign-pad]')
check('서명 패드 열림(모바일)', (await pad.count()) === 1)
const box = await pad.boundingBox()
if (box) {
  await p.mouse.move(box.x + 40, box.y + box.height * 0.7)
  await p.mouse.down()
  for (let i = 0; i <= 24; i++) {
    const x = box.x + 40 + ((box.width - 80) * i) / 24
    const y = box.y + box.height * 0.65 - Math.sin(i / 2.2) * 26
    await p.mouse.move(x, y)
  }
  await p.mouse.up()
  await p.waitForTimeout(200)
  await p.locator('.fixed').getByRole('button', { name: /^서명 등록$/ }).last().click()
  await p.waitForTimeout(600)
}
const cpMobile = p.locator('[data-committee-panel]')
const sigCount = await cpMobile.locator('[data-member] img[alt="서명"]').count()
check('보호자 대표 서명 등록 후 서명 이미지 표시', sigCount >= 5, `서명 이미지 ${sigCount}개`)
check('서명 등록 후 카드 배지 갱신', /서명\s*6\/6/.test(await cpMobile.innerText()), (await cpMobile.innerText()).split('\n').slice(0, 3).join(' / '))

/* ── 3) 데스크톱 복귀 — 스크린샷 ── */
await p.setViewportSize({ width: 1440, height: 900 })
await p.waitForTimeout(600)
const cpDesktop = p.locator('[data-committee-panel]')
await cpDesktop.screenshot({ path: OUT + 'careon-committee-sign.png' })
await cpDesktop.scrollIntoViewIfNeeded()
await p.screenshot({ path: SHOT + 'qa-committee-full.png' })

/* ── 4) 공단서식 8 회의록 작성 → 미리보기 서명란 ── */
const panel3b = rowOf(/^3\s*운영위원회/).locator('xpath=following-sibling::div[1]')
const form8Row = panel3b.getByRole('button', { name: /^(작성|수정)$/ }).first()
const form8Badge = await panel3b.innerText()
check('3번 서류 배지 3-1', /3-1/.test(form8Badge) && !/\n8\n/.test(form8Badge), form8Badge.split('\n').slice(0, 8).join(' / '))
await form8Row.click()
await p.waitForTimeout(600)
const picker = p.locator('[data-attend-picker]')
check('회의록 작성 창에 참석 위원 고르기', (await picker.count()) === 1)
check('참석 위원 칩 6명', (await picker.locator('button').count()) === 6)
const attendeeVal = await p.locator('input, textarea').evaluateAll((els) => els.map((e) => e.value).filter((v) => v && v.includes('(')))
check('출석위원 칸 자동 채움', attendeeVal.some((v) => v.includes('박정숙')), attendeeVal.slice(0, 1).join('') || '값 없음')
// 공단 양식으로 보기 → 빈칸 채우기 → 미리보기 (2026-12-05 단순화: 작성 창은 저장 하나)
await p.locator('.fixed').getByRole('button', { name: /공단 양식으로 보기/ }).first().click()
await p.waitForTimeout(900)
if (await p.getByRole('button', { name: /다음 · 빈칸 채우기/ }).count()) {
  await p.getByRole('button', { name: /다음 · 빈칸 채우기/ }).first().click()
  await p.waitForTimeout(500)
}
await p.getByRole('button', { name: /미리보기/ }).first().click()
await p.waitForTimeout(700)
const blk = p.locator('[data-sign-block="committee"]')
check('공단서식 8 서명란 존재', (await blk.count()) === 1)
const stampImgs = await blk.locator('img').count()
check('서명란에 등록 서명 자동 날인', stampImgs >= 5, `서명 이미지 ${stampImgs}개`)
const blkText = await blk.innerText()
check('서명란에 위원 이름·직책', blkText.includes('박정숙') && blkText.includes('보호자 대표'), blkText.replace(/\n/g, ' / ').slice(0, 120))
await p.screenshot({ path: SHOT + 'qa-form8-print.png' })
await p.locator('.fixed').getByRole('button', { name: /^닫기$/ }).first().click()
await p.waitForTimeout(400)

/* ── 5) 4번 직원교육 — 고충 미노출 + 13개 개별 체크 ── */
await rowOf(/^3\s*운영위원회/).click()
await p.waitForTimeout(300)
let panel4 = await openItem(/^4\s*직원교육/)
const p4text = await panel4.innerText()
check('4번 직원교육에 고충처리대장·고충처리함 미노출', !p4text.includes('고충처리대장') && !p4text.includes('고충처리함'), p4text.includes('고충') ? '고충 문자열 있음' : '')
check('13개 항목 개별 체크 카드', (await panel4.locator('[data-checklist="915"]').count()) === 1)
const cl = panel4.locator('[data-checklist="915"]')
const items = await cl.locator('button').count()
check('급여제공지침 13개 항목', items === 13, `${items}개`)
const checkedCount = () => cl.locator('button').evaluateAll((els) => els.filter((e) => e.querySelector('span')?.className.includes('bg-brand-600')).length)
await cl.locator('button').first().click()
await p.waitForTimeout(250)
const after1 = await checkedCount()
await cl.locator('button').first().click()
await p.waitForTimeout(250)
const after2 = await checkedCount()
check('체크 1회 → 녹색 체크', after1 === 1, `${after1}`)
check('체크 2회 → 느낌표 없이 해제', after2 === 0 && !(await cl.innerText()).includes('!'), `${after2}`)
// 다시 한 번 눌러 스크린샷용 상태
await cl.locator('button').first().click()
await cl.locator('button').nth(1).click()
await p.waitForTimeout(250)
await cl.screenshot({ path: OUT + 'careon-check-2step.png' })

/* ── 6) 5번 직원건강관리 — 서류 번호 배지 5-1 ── */
await rowOf(/^4\s*직원교육/).click()
await p.waitForTimeout(300)
let panel5 = await openItem(/^5\s*직원건강관리/)
const p5 = await panel5.innerText()
check('5번 서류 배지가 5-1', /5-1/.test(p5), p5.split('\n').slice(0, 6).join(' / '))
check('부제 공단서식 49 유지', p5.includes('공단서식 49'))
const stray49 = await panel5.locator('span').evaluateAll((els) => els.filter((e) => e.innerText.trim() === '49').length)
check('숫자만 단독 배지 없음', stray49 === 0, `단독 49 배지 ${stray49}`)

/* ── 7) 6번 직원권익향상 — 고충처리 3요소 ── */
await rowOf(/^5\s*직원건강관리/).click()
await p.waitForTimeout(300)
let panel6 = await openItem(/^6\s*직원권익향상/)
const gc = p.locator('[data-grievance-card]')
check('고충처리 3요소 카드', (await gc.count()) === 1)
const gtext = await gc.innerText()
check('지침·대장·함 세 줄', ['지침', '대장', '함'].every((k) => gtext.includes(k)), gtext.replace(/\n/g, ' / ').slice(0, 160))
const boxBtn = gc.locator('[data-grievance="함"] button')
await boxBtn.click()
await p.waitForTimeout(300)
const boxOn = (await boxBtn.innerText()).includes('현장 확인') && (await boxBtn.locator('span').first().getAttribute('class')).includes('bg-brand-600')
check('고충처리함 현장 확인 체크', boxOn)
await boxBtn.click()
await p.waitForTimeout(200)
const boxOff = !(await boxBtn.locator('span').first().getAttribute('class')).includes('bg-brand-600')
check('고충처리함 체크 해제(2단계)', boxOff)

/* ── 8) 10번 낙상예방 — 서류 카드 없이 체크박스만 ── */
await rowOf(/^6\s*직원권익향상/).click()
await p.waitForTimeout(300)
let panel10 = await openItem(/^10\s*낙상예방/)
const p10 = await panel10.innerText()
check('현장 지표에 서류 작성·출력 카드 없음', !p10.includes('서류 작성·출력'), p10.includes('서류 작성') ? '서류 문구 있음' : '')
check('현장 지표 세부 체크박스 목록', p10.includes('현장·면담에서 확인할 세부사항'), p10.split('\n').slice(0, 6).join(' / '))
const fieldBoxes = await panel10.locator('div.divide-y').first().locator('button').count()
check('낙상 세부 항목 7개', fieldBoxes === 7, `${fieldBoxes}개`)
await p.waitForTimeout(2800) /* 안내 띠가 사라진 뒤 촬영 */
await panel10.screenshot({ path: OUT + 'careon-field-checklist.png' })

/* ── 9) 넘침·콘솔 ── */
const ov = await p.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
check('1440 가로 넘침 0px', ov.d <= ov.w + 1, `${ov.d}/${ov.w}`)
check('콘솔 오류 0건', errs.length === 0, errs.slice(0, 3).join(' | '))

// 모바일 넘침
await p.setViewportSize({ width: 390, height: 844 })
await p.waitForTimeout(700)
const ovM = await p.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
check('390 가로 넘침 0px', ovM.d <= ovM.w + 1, `${ovM.d}/${ovM.w}`)
await p.screenshot({ path: SHOT + 'qa-mobile-field.png' })
const errsM = errs.length

console.log('\n=== 요약 ===')
console.log(`통과 ${results.filter((r) => r.ok).length}/${results.length} · 콘솔 오류 ${errsM}`)
const fails = results.filter((r) => !r.ok)
if (fails.length) console.log('실패:', fails.map((f) => f.name).join(', '))
await browser.close()
process.exit(fails.length ? 1 : 0)
