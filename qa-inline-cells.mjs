/* 2-1·3-1 주간 표 칸 안 버튼 검증 — 별도 기록판 없이 칸에서 바로 찍기
 * 사용: BASE=https://... node qa-inline-cells.mjs   (없으면 로컬 docs/ 를 8133에 띄운다) */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', '8133', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8133/'
const tag = LIVE ? 'live' : 'local'
const OUT = '/workspace/work/areumdaun-care/screenshots/inline'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} [${tag}] ${n}${x ? ' — ' + x : ''}`)
}

const VIEWS = [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
]

for (const [vname, viewport] of VIEWS) {
  const ctx = await browser.newContext({ viewport, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: vname === 'mobile' ? 2 : 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

  const login = async () => {
    await page.goto(BASE, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    if (await page.getByText('휴대폰 번호로 로그인').count()) {
      await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
      await page.getByRole('button', { name: '로그인' }).click()
      await page.waitForTimeout(900)
    }
  }
  const goMenu = async (no) => {
    if (vname === 'mobile') {
      await page.locator('button[title="메뉴 열기"]').first().click()
      await page.waitForTimeout(400)
    }
    await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
    await page.waitForTimeout(350)
    await page.locator(`nav button[title^="${no} "]:visible`).first().click()
    await page.waitForTimeout(900)
  }
  await login()

  /* ───────── 2-1 ───────── */
  await goMenu('2-1')
  ok(`${vname} 2-1 상단 '하루 기록 찍기' 판 없음`, (await page.getByText('하루 기록 찍기').count()) === 0)
  const chips21 = await page.locator('td.c-day button[role="radio"]').count()
  ok(`${vname} 2-1 표 칸 안 선택 버튼 배치`, chips21 > 100, `칩 ${chips21}개`)
  const steppers = await page.locator('td.c-day button[aria-label$="늘리기"]').count()
  ok(`${vname} 2-1 스테퍼(+) 칸 안 배치`, steppers >= 7, `+ 버튼 ${steppers}개`)
  const box = await page.locator('table.care-matrix').first().boundingBox()
  const minW21 = vname === 'mobile' ? 1100 : 1200
  ok(`${vname} 2-1 표 가로 길이`, box.width >= minW21, `표 폭 ${Math.round(box.width)}px`)
  const wrapOverflow = await page.evaluate(() => {
    const el = document.querySelector('table.care-matrix')?.parentElement
    return el ? el.scrollWidth > el.clientWidth + 2 : false
  })
  ok(`${vname} 2-1 표 감싸개 가로 스크롤`, wrapOverflow === (vname === 'mobile' || vname === 'desktop'))
  const bodyOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok(`${vname} 2-1 화면 전체 가로 넘침 없음`, bodyOverflow <= 1, `넘침 ${bodyOverflow}px`)

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${OUT}/after-${vname}-2-1.png` })
  await page.locator('table.care-matrix').first().scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${OUT}/after-${vname}-2-1-table.png` })

  /* 조회 모드에서 칸 안 '제공' 한 번 → 수정 모드 + 그 값 찍힘 */
  const target = page.locator('td.c-day button[role="radio"][aria-label$="✓제공"][aria-checked="false"]').first()
  await target.scrollIntoViewIfNeeded()
  const tlabel = await target.getAttribute('aria-label')
  await target.click()
  await page.waitForTimeout(500)
  const editingNow = await page.getByText('수정 중').count()
  const flashNow = await page.getByText(/수정 모드로 바뀌었습니다/).count()
  const checkedNow = await page.locator('td.c-day button[role="radio"][aria-label$="✓제공"][aria-checked="true"]').count()
  ok(`${vname} 2-1 칸 버튼 한 번에 수정 모드 전환`, editingNow > 0, `수정중=${editingNow}`)
  ok(`${vname} 2-1 한 번에 값 찍힘`, checkedNow > 0 && flashNow > 0, `${tlabel} · 선택됨=${checkedNow} 안내=${flashNow}`)

  /* 미제공은 붉게 */
  const offBtn = page.locator('td.c-day button[role="radio"][aria-label$="●미제공"]').nth(1)
  await offBtn.scrollIntoViewIfNeeded()
  await offBtn.click()
  await page.waitForTimeout(300)
  const offColor = await page.evaluate(() => {
    const b = document.querySelector('td.c-day button[role="radio"][aria-label$="●미제공"][aria-checked="true"]')
    if (!b) return ''
    const s = getComputedStyle(b)
    return `${s.borderColor} | ${s.backgroundColor}`
  })
  const rgb = offColor.match(/rgb\((\d+), (\d+), (\d+)\)/)
  ok(`${vname} 2-1 미제공 선택 색 구분`, !!rgb && Number(rgb[1]) > 180 && Number(rgb[2]) < 130, offColor)

  /* 저장 → 새로고침 후 유지 */
  const saveBtn = page.getByRole('button', { name: /^저장$/ }).last()
  await saveBtn.click()
  await page.waitForTimeout(600)
  await login()
  await goMenu('2-1')
  const afterReload = await page.locator('td.c-day button[role="radio"][aria-label$="✓제공"][aria-checked="true"]').count()
  ok(`${vname} 2-1 저장 후 새로고침에도 유지`, afterReload > 0, `선택 유지 ${afterReload}`)

  /* 수치 칸: 조회 모드에서 칸을 눌러 바로 입력 */
  const stepper = page.locator('td.c-day button[aria-label$="늘리기"]').first()
  await stepper.scrollIntoViewIfNeeded()
  await stepper.click()
  await page.waitForTimeout(400)
  const editing2 = await page.getByText('수정 중').count()
  ok(`${vname} 2-1 스테퍼도 한 번에 수정 모드`, editing2 > 0)
  await page.getByRole('button', { name: /^취소$/ }).last().click().catch(() => {})
  await page.waitForTimeout(300)

  /* ───────── 3-1 ───────── */
  await login()
  await goMenu('3-1')
  ok(`${vname} 3-1 상단 '하루 기록 찍기' 판 없음`, (await page.getByText('하루 기록 찍기').count()) === 0)
  const chips31 = await page.locator('td.n-day button[role="radio"]').count()
  ok(`${vname} 3-1 표 칸 안 선택 버튼 배치`, chips31 > 50, `칩 ${chips31}개`)
  const nbox = await page.locator('table.nurse-matrix').first().boundingBox()
  const minW31 = vname === 'mobile' ? 1130 : 1200
  ok(`${vname} 3-1 표 가로 길이`, nbox.width >= minW31, `표 폭 ${Math.round(nbox.width)}px`)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${OUT}/after-${vname}-3-1.png` })
  await page.locator('table.nurse-matrix').first().scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${OUT}/after-${vname}-3-1-table.png` })

  const nTarget = page.locator('td.n-day button[role="radio"][aria-label*="체위변경 관리"][aria-label*="변경 확인"][aria-checked="false"]').first()
  await nTarget.scrollIntoViewIfNeeded()
  await nTarget.click()
  await page.waitForTimeout(500)
  const nEditing = await page.getByText('수정 중').count()
  const nChecked = await page.locator('td.n-day button[role="radio"][aria-label*="체위변경 관리"][aria-label*="변경 확인"][aria-checked="true"]').count()
  ok(`${vname} 3-1 칸 버튼 한 번에 찍기`, nEditing > 0 && nChecked > 0, `수정중=${nEditing} 선택=${nChecked}`)
  await page.getByRole('button', { name: /^저장$/ }).last().click()
  await page.waitForTimeout(600)
  await login()
  await goMenu('3-1')
  const nKeep = await page.locator('td.n-day button[role="radio"][aria-label*="체위변경 관리"][aria-label*="변경 확인"][aria-checked="true"]').count()
  ok(`${vname} 3-1 저장 후 새로고침에도 유지`, nKeep > 0, `선택 유지 ${nKeep}`)

  /* ── 왼쪽 항목명 열 고정 ── */
  await goMenu('2-1')
  const sticky = await page.evaluate(() => {
    const wrap = document.querySelector('table.care-matrix')?.parentElement
    if (!wrap) return null
    wrap.scrollLeft = 400
    const svc = document.querySelector('table.care-matrix tbody td.c-svc')
    const r = svc?.getBoundingClientRect()
    const w = wrap.getBoundingClientRect()
    return { delta: Math.round((r?.left ?? 0) - w.left), scrollLeft: wrap.scrollLeft }
  })
  ok(`${vname} 2-1 가로로 밀어도 항목명 열 고정`, !!sticky && sticky.scrollLeft > 0 && sticky.delta <= 60, JSON.stringify(sticky))

  /* ── 취소하면 찍은 값이 되돌아간다 ── */
  const cancelTarget = page.locator('td.c-day button[role="radio"][aria-label$="✓제공"][aria-checked="false"]').first()
  await cancelTarget.scrollIntoViewIfNeeded()
  const cellTd = await cancelTarget.evaluate((b) => {
    const td = b.closest('td')
    const idx = [...td.parentElement.children].indexOf(td)
    const row = td.closest('tr')
    return { row: [...row.parentElement.children].indexOf(row) > -1 ? row.querySelector('td.c-svc')?.textContent?.slice(0, 12) : '', idx }
  })
  await cancelTarget.click()
  await page.waitForTimeout(300)
  const cancelOn = await page.locator('td.c-day button[role="radio"][aria-label$="✓제공"][aria-checked="true"]').count()
  await page.getByRole('button', { name: /^취소$/ }).last().click()
  await page.waitForTimeout(500)
  const cancelAfter = await page.locator('td.c-day button[role="radio"][aria-label$="✓제공"][aria-checked="true"]').count()
  ok(`${vname} 2-1 취소하면 찍은 값 되돌림`, cancelOn !== cancelAfter, `${cancelOn} → ${cancelAfter} (${cellTd.row})`)

  /* ── 권한 없는 계정: 칸 버튼을 눌러도 수정되지 않고 사유 안내 ── */
  await page.evaluate(() => localStorage.clear())
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0004')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(900)
  }
  await goMenu('2-1')
  const lock = page.locator('td.c-day button[role="radio"][aria-label$="✓제공"][aria-checked="false"]').first()
  await lock.scrollIntoViewIfNeeded()
  await lock.click()
  await page.waitForTimeout(500)
  const lockedEdit = await page.getByText('수정 중').count()
  const lockMsg = await page.getByText(/권한이 없습니다|수정은 시설장|열람할 권한/).count()
  const lockVal = await page.locator('td.c-day button[role="radio"][aria-label$="✓제공"][aria-checked="true"]').count()
  ok(`${vname} 2-1 권한 없는 계정은 칸 버튼도 잠김`, lockedEdit === 0 && lockMsg > 0, `수정중=${lockedEdit} 안내=${lockMsg} 값변경없음=${lockVal}`)

  ok(`${vname} 콘솔 오류 0건`, errors.length === 0, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

await browser.close()
if (server) server.kill()
console.log(`\n${pass} pass / ${fail} fail`)
process.exit(fail ? 1 : 0)
