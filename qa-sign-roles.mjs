/**
 * 서명란 권한 분리 · 세로 정렬 · 기본 서명 검증 — 로컬 docs 빌드
 * 실행: node qa-sign-roles.mjs
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import fs from 'node:fs'

const OUT = '/workspace/work/areumdaun-care/screenshots/sign-roles'
const DL = '/workspace/downloads'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(DL, { recursive: true })
const PORT = 8151
/* 빌드는 /careon/ 아래로 나온다(깃허브 페이지 주소) — 임시 폴더에 careon → docs 링크를 두고 띄운다 */
const TMP = fs.mkdtempSync('/tmp/careon-qa-')
fs.symlinkSync('/workspace/work/areumdaun-care/docs', `${TMP}/careon`)
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', TMP], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const BASE = `http://127.0.0.1:${PORT}/careon/`

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

async function newPage(viewport = { width: 1440, height: 1000 }, loginId = 'staff01') {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto(BASE)
  await page.waitForTimeout(900)
  if (await page.getByLabel('아이디').count()) {
    await page.getByLabel('아이디').fill(loginId)
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: '로그인', exact: true }).click()
    await page.waitForTimeout(1200)
  }
  return { page, ctx, errors }
}

const switchStaff = async (page, id) => {
  await page.locator('select[aria-label="접속 직원·직책 전환"]:visible').first().selectOption(id)
  await page.waitForTimeout(600)
}

const closeDrawers = async (page) => {
  const panel = page.locator('div.fixed.inset-0.z-50:visible')
  const n = await panel.count()
  for (let i = 0; i < n; i++) {
    const p = panel.nth(i)
    if (await p.locator('text=수급자 선택').count()) {
      await p.getByRole('button').first().click({ timeout: 3000 }).catch(() => {})
      await page.waitForTimeout(250)
    }
  }
}

const openMenu = async (page, label) => {
  await closeDrawers(page)
  if (await page.locator('button[title="메뉴 열기"]:visible').count()) {
    await page.locator('button[title="메뉴 열기"]:visible').first().click()
    await page.waitForTimeout(400)
  }
  const box = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
  await box.fill(label)
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: new RegExp('^' + label.replace(/\./g, '\\.') + '\\s') }).first().click()
  await page.waitForTimeout(900)
  await closeDrawers(page)
}

const pickResident = async (page, name) => {
  if (!(await page.locator('button.rail-row:visible').count())) {
    if (await page.locator('button[title="수급자 패널"]:visible').count()) {
      await page.locator('button[title="수급자 패널"]:visible').first().click()
      await page.waitForTimeout(500)
    }
  }
  await page.locator('button.rail-row:visible').filter({ hasText: name }).first().click()
  await page.waitForTimeout(700)
  await closeDrawers(page)
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const signCount = async (cell) => Number(await cell.getAttribute('data-signers'))

const signerBoxes = (cell) =>
  cell.evaluate((el) =>
    [...el.querySelectorAll('img')].map((i) => {
      const r = i.getBoundingClientRect()
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
    }),
  )

/* ═══════════ 1. 시설장 김병조 — 2-1 직원 선택 → 복수 서명 세로 ═══════════ */
{
  const { page, ctx, errors } = await newPage()
  await switchStaff(page, '직1')
  await openMenu(page, '2-1')
  await pickResident(page, '어1')
  await page.waitForTimeout(500)

  const cells = page.locator('[data-rec-sign]')
  ok('2-1 서명란 존재', (await cells.count()) > 0, `${await cells.count()}칸`)
  const cell = cells.first()

  ok('빈 서명란 — 시설장은 [서명하기] 버튼', (await cell.locator('[data-sign-now]').count()) === 1)
  await cell.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(500)
  const pickerText = await page.locator('body').innerText()
  ok('시설장 클릭 → 직원 선택 창', pickerText.includes('대표(원장)·시설장만 다른 직원을 골라'), '')
  ok('직원 선택 목록 표시', (await page.locator('[data-add-staff]').count()) > 0, `${await page.locator('[data-add-staff]').count()}명`)
  ok('일반 직원용 선택 UI 아님(내 서명 버튼)', (await page.getByRole('button', { name: /내 등록 서명으로 서명/ }).count()) === 1)
  await page.screenshot({ path: `${DL}/careon-sign-admin-picker.png` })

  /* 본인 서명 + 다른 직원 둘 → 3명 세로 */
  await page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first().click()
  await page.waitForTimeout(600)
  ok('본인 서명 1건', (await signCount(cell)) === 1, `${await signCount(cell)}건`)

  for (const id of ['직4', '직5']) {
    await cell.locator('[data-add-sign]').first().click()
    await page.waitForTimeout(500)
    const row = page.locator(`[data-add-staff="${id}"]`).first()
    ok(`직원 선택 목록에 ${id}`, (await row.count()) === 1)
    await row.click()
    await page.waitForTimeout(600)
  }
  ok('2-1 한 칸에 3명 서명', (await signCount(cell)) === 3, `${await signCount(cell)}건`)

  const boxes = await signerBoxes(cell)
  ok('서명 3개 모두 표시', boxes.length === 3, JSON.stringify(boxes))
  const sameX = Math.max(...boxes.map((b) => b.x)) - Math.min(...boxes.map((b) => b.x)) <= 2
  const descending = boxes.every((b, i) => i === 0 || b.y > boxes[i - 1].y)
  ok('가로 나열 아님 — 같은 x에 위아래로 쌓임', sameX && descending, boxes.map((b) => `${b.x},${b.y}`).join(' / '))
  ok('서명 높이 29px 이상(한 단계 확대)', boxes.every((b) => b.h >= 28), `h=${boxes.map((b) => b.h).join(',')}`)

  const td = cell.locator('xpath=..')
  await td.screenshot({ path: `${OUT}/admin-cell.png` })
  const tb = await td.boundingBox()
  const step = Math.abs((await cells.nth(1).boundingBox()).x - (await cells.nth(0).boundingBox()).x) || 110
  const cx = Math.max(0, tb.x - 245)
  const cy = Math.max(0, tb.y - 46)
  await page.screenshot({
    path: `${DL}/careon-sign-admin-vertical.png`,
    clip: { x: cx, y: cy, width: Math.min(1440 - cx, 245 + step * 2.2), height: Math.min(720, tb.height + 70) },
  })
  await page.screenshot({ path: `${OUT}/admin-full.png`, fullPage: false })

  /* 인쇄용 SignerMarks도 세로인지 — 2-1 인쇄 서식 DOM */
  const marks = page.locator('[data-rec-sign] img').first()
  ok('서명 이미지가 필기체 SVG', (await marks.getAttribute('src'))?.startsWith('data:image/svg+xml'), '')

  ok('서명 후에도 가로 넘침 0', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  ok('시설장 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' / '))
  /* 같은 브라우저 저장본을 그대로 쓰며 다음(요양보호사1) 시험으로 이어진다 */

/* ═══════════ 2. 요양보호사1 — 선택 없이 바로 본인 서명 ═══════════ */
{
  await switchStaff(page, '직3')
  await page.reload()
  await page.waitForTimeout(1400)
  await openMenu(page, '2-1')
  await pickResident(page, '어1')
  await page.waitForTimeout(500)

  const cells = page.locator('[data-rec-sign]')
  const first = cells.first()
  ok('(요양보호사1) 남의 서명이 있는 칸', (await signCount(first)) === 3, `${await signCount(first)}건`)
  ok('(요양보호사1) 선택 목록 없음', (await page.locator('[data-add-staff]').count()) === 0)
  ok('(요양보호사1) [내 서명] 버튼', (await first.locator('[data-sign-now]').count()) === 1, (await first.innerText()).replace(/\n/g, ' '))

  await first.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(700)
  const dlg = page.locator('text=대표(원장)·시설장만 다른 직원을 골라')
  ok('(요양보호사1) 클릭해도 직원 선택 창 없음', (await dlg.count()) === 0)
  ok('(요양보호사1) 기존 3명 아래 4번째로 추가', (await signCount(first)) === 4, `${await signCount(first)}건`)

  const boxes = await signerBoxes(first)
  ok('(요양보호사1) 4개 세로 정렬', boxes.length === 4 && boxes.every((b, i) => i === 0 || b.y > boxes[i - 1].y), boxes.map((b) => `${b.x},${b.y}`).join(' / '))

  /* 남의 서명 지우기 버튼은 숨김, 내 것만 보임 */
  const del = await first.evaluate((el) => {
    const mine = el.querySelector('img')?.alt ?? ''
    return [...el.querySelectorAll('button[aria-label*="서명 지우기"]')].map((b) => ({
      label: b.getAttribute('aria-label'),
      display: getComputedStyle(b).display,
    }))
  })
  ok('(요양보호사1) 내 서명만 지우기 보임', del.some((d) => d.label?.startsWith('요양보호사1') && d.display !== 'none'), JSON.stringify(del))
  ok('(요양보호사1) 남의 서명 지우기는 숨김', del.filter((d) => !d.label?.startsWith('요양보호사1')).every((d) => d.display === 'none'), JSON.stringify(del))

  const td = first.locator('xpath=..')
  const tb = await td.boundingBox()
  const step = Math.abs((await cells.nth(1).boundingBox()).x - (await cells.nth(0).boundingBox()).x) || 110
  const sx = Math.max(0, tb.x - 245)
  const sy = Math.max(0, tb.y - 46)
  await page.screenshot({
    path: `${DL}/careon-sign-staff-direct.png`,
    clip: { x: sx, y: sy, width: Math.min(1440 - sx, 245 + step * 2.2), height: Math.min(720, tb.height + 70) },
  })
  await td.screenshot({ path: `${OUT}/staff-cell.png` })

  /* 빈 칸 — 고르는 단계 없이 한 번에 */
  const empty = cells.nth(1)
  ok('(요양보호사1) 빈 서명란 있음', (await empty.getAttribute('data-signers')) === '0', `${await empty.getAttribute('data-signers')}건`)
  await empty.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(800)
  ok('(요양보호사1) 빈 칸도 클릭 한 번에 본인 서명', (await signCount(empty)) === 1, `${await signCount(empty)}건`)
  ok('(요양보호사1) 빈 칸에서도 선택 창 없음', (await page.locator('[data-add-staff]').count()) === 0)

  ok('(요양보호사1) 가로 넘침 0', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  ok('(요양보호사1) 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' / '))
  await ctx.close()
  }
}

/* ═══════════ 3. 간호급여 3-1 — 일반 직원(요양보호사)에게 서명 권한을 켠 경우 ═══════════ */
{
  const { page, ctx, errors } = await newPage()
  await switchStaff(page, '직3')
  await page.evaluate(() => {
    const raw = localStorage.getItem('areumdaun-care-v31')
    if (!raw) return
    const s = JSON.parse(raw)
    s.permMatrix = s.permMatrix || {}
    s.permMatrix.nurse = s.permMatrix.nurse || {}
    s.permMatrix.nurse['요양보호사'] = { ...(s.permMatrix.nurse['요양보호사'] || {}), view: true, sign: true }
    localStorage.setItem('areumdaun-care-v31', JSON.stringify(s))
  })
  await page.reload()
  await page.waitForTimeout(1500)
  await openMenu(page, '3-1')
  await page.waitForTimeout(600)
  await pickResident(page, '어2')
  const cell = page.locator('[data-rec-sign]').first()
  ok('3-1 서명란 — 일반 직원도 클릭 가능', (await cell.locator('[data-sign-now]').count()) === 1)
  await cell.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(700)
  ok('3-1 일반 직원 — 직원 선택 창 없음', (await page.locator('[data-add-staff]').count()) === 0)
  ok('3-1 일반 직원 — 클릭 한 번에 본인 서명', (await signCount(cell)) === 1, `${await signCount(cell)}건`)
  await cell.locator('xpath=..').screenshot({ path: `${OUT}/nurse-staff-cell.png` })
  ok('3-1 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' / '))
  await ctx.close()
}

/* ═══════════ 4. 조리원1 — 4-1 조리실 점검 서명(일반 직원) ═══════════ */
{
  const { page, ctx, errors } = await newPage()
  await switchStaff(page, '직7')
  await page.reload()
  await page.waitForTimeout(1400)
  await openMenu(page, '4-1')
  await page.waitForTimeout(600)
  const cell = page.locator('[data-rec-sign]').first()
  if (await cell.count()) {
    await cell.locator('[data-sign-now]').first().click()
    await page.waitForTimeout(600)
    ok('4-1 조리원 — 선택 창 없이 본인 서명', (await page.locator('[data-add-staff]').count()) === 0 && (await signCount(cell)) === 1)
    await cell.locator('xpath=..').screenshot({ path: `${OUT}/kitchen-cell.png` })
  }
  ok('4-1 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' / '))
  await ctx.close()
}

/* ═══════════ 5. 저장본 보충 — 기존 브라우저(서명 비운 상태)도 새로고침만으로 채워짐 ═══════════ */
{
  const { page, ctx, errors } = await newPage()
  const before = await page.evaluate(() => {
    const raw = localStorage.getItem('areumdaun-care-v31')
    const s = raw ? JSON.parse(raw) : null
    if (s) {
      s.signatures = { 'staff:직1': s.signatures['staff:직1'] } // 다른 직원 서명을 비운 예전 저장본처럼
      localStorage.setItem('areumdaun-care-v31', JSON.stringify(s))
    }
    return raw ? Object.keys(s.signatures).length : -1
  })
  await page.reload()
  await page.waitForTimeout(1500)
  const after = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('areumdaun-care-v31')).signatures ?? {}).length)
  ok('기존 저장본 — 비어 있던 직원 서명 자동 보충', after >= 7, `${before} → ${after}건`)
  ok('보충 후 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' / '))
  await ctx.close()
}


/* ═══════════ 6. 3-1 주간 담당자 서명(보통 크기) — 세로 2명 ═══════════ */
{
  const { page, ctx, errors } = await newPage()
  await switchStaff(page, '직1')
  await openMenu(page, '3-1')
  await pickResident(page, '어3')
  await page.waitForTimeout(500)
  const box = page.locator('div.rounded-\\[10px\\]').filter({ hasText: '5-1에 등록한 서명으로 한 번에' }).first()
  ok('3-1 담당자 서명 상자', (await box.count()) === 1)
  const cell = box.locator('[data-rec-sign]').first()
  await cell.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(500)
  ok('3-1 보통 크기 — 시설장은 직원 선택 창', (await page.locator('[data-add-staff]').count()) > 0)
  await page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first().click()
  await page.waitForTimeout(500)
  await cell.locator('[data-add-sign]').first().click()
  await page.waitForTimeout(400)
  await page.locator('[data-add-staff="직4"]').first().click()
  await page.waitForTimeout(600)
  ok('3-1 담당자 서명 2명', (await signCount(cell)) === 2, `${await signCount(cell)}건`)
  const b = await signerBoxes(cell)
  ok('3-1 보통 크기 세로 2명', b.length === 2 && b[1].y > b[0].y && Math.abs(b[0].x - b[1].x) <= 2, b.map((v) => `${v.x},${v.y},h${v.h}`).join(' / '))
  ok('3-1 보통 크기 서명 높이 48px', b.every((v) => v.h >= 47), `h=${b.map((v) => v.h).join(',')}`)
  await box.screenshot({ path: `${DL}/careon-sign-31-vertical.png` })
  ok('3-1 보통 크기 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' / '))
  await ctx.close()
}

/* ═══════════ 7. 모바일 390 — 요양보호사1 2-1 서명 ═══════════ */
{
  const { page, ctx, errors } = await newPage({ width: 390, height: 844 }, 'staff03')
  await openMenu(page, '2-1')
  await pickResident(page, '어1')
  await page.waitForTimeout(600)
  const cell = page.locator('[data-rec-sign]').first()
  await cell.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(700)
  ok('모바일 — 선택 창 없이 본인 서명', (await signCount(cell)) === 1 && (await page.locator('[data-add-staff]').count()) === 0)
  const b = await signerBoxes(cell)
  ok('모바일 — 서명 높이 29px 이상', b.length === 1 && b[0].h >= 28, `h=${b[0]?.h}`)
  ok('모바일 — 가로 넘침 0', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  await cell.locator('xpath=..').screenshot({ path: `${OUT}/mobile-cell.png` })
  ok('모바일 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' / '))
  await ctx.close()
}

/* ═══════════ 8. 인쇄(주간 기록지) — SignerMarks 세로 ═══════════ */
{
  const { page, ctx } = await newPage()
  await openMenu(page, '2-1')
  await pickResident(page, '어1')
  await page.waitForTimeout(400)
  /* 인쇄물에 서명이 찍히도록 한 칸 서명해 둔다 */
  const c0 = page.locator('[data-rec-sign]').first()
  await c0.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(500)
  await page.waitForTimeout(200)
  if (await page.getByRole('button', { name: /내 등록 서명으로 서명/ }).count()) {
    await page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first().click()
    await page.waitForTimeout(600)
  }
  /* 인쇄 서식에 서명이 있는지 — printNode를 만들고 DOM만 검사(브라우저 인쇄 대화상자는 띄우지 않는다) */
  await page.evaluate(() => {
    window.print = () => {}
  })
  await page.getByRole('button', { name: /주간 기록지/ }).first().click()
  await page.waitForTimeout(600)
  const marks = await page.evaluate(() => {
    const el = document.querySelector('.print-only, #print-root, [data-print]') ?? document.body
    const imgs = [...document.querySelectorAll('img')].filter((i) => i.closest('[data-rec-sign]') === null)
    const col = [...document.querySelectorAll('span')].filter((s) => getComputedStyle(s).flexDirection === 'column' && s.querySelector('img'))
    return { cols: col.length, imgs: imgs.length }
  })
  ok('인쇄 서식 SignerMarks 세로(flex-col) 컨테이너', marks.cols > 0, JSON.stringify(marks))
  await page.pdf?.({ path: `${OUT}/print-21.pdf`, printBackground: true, landscape: true }).catch(() => {})
  await ctx.close()
}

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close()
server.kill()
process.exit(fail ? 1 : 0)
