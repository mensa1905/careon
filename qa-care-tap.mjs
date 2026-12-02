/* 조회 모드에서 칸을 그냥 눌러도 수정 모드로 넘어가는지 (2-1·3-1) — 데스크톱·모바일 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const OUT = '/workspace/work/areumdaun-care/screenshots/care-click'
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', '8126', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8126/'
const tag = LIVE ? 'live' : 'local'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const USERS = [
  ['김병조', '010-0000-0001'],
  ['이상훈', '010-0000-0002'],
  ['요양보호사1', '010-0000-0003'],
]
const VIEWS = [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
]
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

for (const [uname, phone] of USERS) {
  for (const [vname, viewport] of VIEWS) {
    const ctx = await browser.newContext({ viewport, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: vname === 'mobile' ? 2 : 1 })
    const page = await ctx.newPage()
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
    await page.goto(BASE, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    if (await page.getByText('휴대폰 번호로 로그인').count()) {
      await page.getByLabel('휴대폰 번호').fill(phone)
      await page.getByRole('button', { name: '로그인' }).click()
      await page.waitForTimeout(800)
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

    /* ── 2-1 ── */
    await goMenu('2-1')
    const view = await page.getByText('조회 모드', { exact: true }).count()
    const cell = page.locator('button.mcell').first()
    await cell.scrollIntoViewIfNeeded()
    const box = await cell.boundingBox()
    if (vname === 'mobile') await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(600)
    const editing = await page.getByText('수정 중').count()
    const flash = await page.getByText(/수정 모드로 바뀌었습니다/).count()
    ok(`[${tag}] ${uname}/${vname} 2-1 조회모드에서 칸을 누르면 입력이 열림`, view > 0 && editing > 0, `조회=${view} 수정중=${editing}`)
    ok(`[${tag}] ${uname}/${vname} 2-1 안내 문구 표시`, flash > 0)

    /* 열린 뒤 칸이 실제로 바뀌는지 */
    const first = page.locator('button.mcell:not([disabled])').first()
    const before = (await first.textContent())?.trim()
    await first.click()
    await page.waitForTimeout(250)
    const after = (await first.textContent())?.trim()
    ok(`[${tag}] ${uname}/${vname} 2-1 체크칸 동작`, before !== after, `${before} → ${after}`)

    /* 특이사항 글자 입력 */
    const note = page.locator('table input[placeholder="특이사항"]').first()
    if (await note.count()) {
      await note.scrollIntoViewIfNeeded()
      await note.click()
      await note.fill('점검 입력')
      ok(`[${tag}] ${uname}/${vname} 2-1 특이사항 입력`, (await note.inputValue()) === '점검 입력')
    } else {
      const anyInput = page.locator('table input').nth(3)
      await anyInput.scrollIntoViewIfNeeded()
      await anyInput.click()
      await anyInput.fill('12')
      ok(`[${tag}] ${uname}/${vname} 2-1 숫자칸 입력`, (await anyInput.inputValue()) === '12')
    }
    await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-tap-edit.png` })
    /* 저장 → 조회 모드 복귀 */
    await page.getByRole('button', { name: /^저장$/ }).first().click()
    await page.waitForTimeout(700)
    ok(`[${tag}] ${uname}/${vname} 2-1 저장 후 조회 모드`, (await page.getByText('조회 모드', { exact: true }).count()) > 0)

    /* ── 3-1 간호기록도 같은 방식으로 열리는지(다른 양식 화면 회귀) ── */
    await goMenu('3-1')
    const nCell = page.locator('fieldset[data-ro="1"]').first()
    if (await nCell.count()) {
      const nb = await nCell.boundingBox()
      if (nb) {
        if (vname === 'mobile') await page.touchscreen.tap(nb.x + nb.width / 2, nb.y + Math.min(60, nb.height / 2))
        else await page.mouse.click(nb.x + nb.width / 2, nb.y + 40)
        await page.waitForTimeout(600)
      }
    }
    const nEdit = await page.getByText('수정 중').count()
    const nLock = await page.getByText(/권한|대표가 조정|허용되지 않습니다/).count()
    ok(`[${tag}] ${uname}/${vname} 3-1 양식 톡 → 입력 열림 또는 권한 안내`, nEdit > 0 || nLock > 0, `수정중=${nEdit} 안내=${nLock}`)
    if (nEdit) {
      await page.getByRole('button', { name: /^취소$/ }).first().click().catch(() => {})
      await page.waitForTimeout(400)
    }
    ok(`[${tag}] ${uname}/${vname} 콘솔 오류 0`, errors.length === 0, errors.slice(0, 2).join(' | '))
    await ctx.close()
  }
}
console.log(`\n${pass}/${pass + fail} PASS`)
if (server) server.kill()
await browser.close()
