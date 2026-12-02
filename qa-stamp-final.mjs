import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const OUT = '/workspace/work/areumdaun-care/screenshots/stamp-final'
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', '8135', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8135/'
const tag = LIVE ? 'live' : 'local'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`) }

const USERS = [
  ['김병조', '010-0000-0001'],
  ['요양보호사1', '010-0000-0003'],
]

for (const [uname, phone] of USERS) {
  for (const [vname, viewport] of [['desktop', { width: 1440, height: 1100 }], ['mobile', { width: 390, height: 844 }]]) {
    const mobile = vname === 'mobile'
    const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
    const page = await ctx.newPage()
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
    await page.goto(BASE, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    if (await page.getByText('휴대폰 번호로 로그인').count()) {
      await page.getByLabel('휴대폰 번호').fill(phone)
      await page.getByRole('button', { name: '로그인' }).click()
      await page.waitForTimeout(900)
    }
    const goMenu = async (no) => {
      if (mobile) { await page.locator('button[title="메뉴 열기"]').first().click(); await page.waitForTimeout(400) }
      await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
      await page.waitForTimeout(350)
      await page.locator(`nav button[title^="${no} "]:visible`).first().click()
      await page.waitForTimeout(900)
    }
    const tap = async (loc) => {
      await loc.scrollIntoViewIfNeeded()
      if (mobile) await loc.tap()
      else await loc.click()
      await page.waitForTimeout(450)
    }
    const editingNow = async () => (await page.locator('fieldset[data-ro="1"]').count()) === 0

    /* ── 2-1 ── */
    await goMenu('2-1')
    ok(`[${tag}] ${uname}/${vname} 2-1 날짜 띠 보임`, (await page.locator('[role="tablist"][aria-label="날짜 선택"]').count()) > 0)
    const chips = await page.locator('[role="radiogroup"]').count()
    ok(`[${tag}] ${uname}/${vname} 2-1 가로 버튼 묶음`, chips >= 5, `묶음 ${chips}개`)
    const mealGroup = page.getByRole('radiogroup', { name: '식사 종류' })
    const mealChip = mealGroup.getByRole('radio').nth(3)
    await tap(mealChip)
    const isEdit = await editingNow()
    const checked = await mealChip.getAttribute('aria-checked')
    console.log('  2-1 진단:', JSON.stringify(await page.evaluate(() => ({
      ro: document.querySelectorAll('fieldset[data-ro="1"]').length,
      editBadge: [...document.querySelectorAll('span')].filter((s) => s.textContent?.trim() === '수정 중').length,
      flash: document.body.innerText.match(/수정 모드로 바뀌었습니다|권한이 없습니다|허용되지 않습니다|대표가 조정/)?.[0] ?? '',
    }))))
    ok(`[${tag}] ${uname}/${vname} 2-1 버튼 한 번 → 수정 모드+값`, isEdit && checked === 'true', `수정=${isEdit} 선택=${checked}`)
    await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-21-picked.png` })
    /* 미기록으로 지우기 */
    const clear = page.getByRole('radiogroup', { name: '식사 종류' }).getByRole('radio').first()
    console.log('  (식사 종류 첫 칩 =', (await clear.textContent())?.trim(), ')')
    /* 저장 */
    const saveBtn = page.getByRole('button', { name: /^저장$/ }).first()
    if (await saveBtn.count()) { await saveBtn.click(); await page.waitForTimeout(600) }
    ok(`[${tag}] ${uname}/${vname} 2-1 저장 후 조회 복귀`, await page.getByText('조회 모드', { exact: true }).count() > 0)
    /* 표에서 칸 누르면 기록판 이동 */
    const jump = page.locator('[data-jump$="|toilet"]').first()
    if ((await jump.count()) === 0) {
      const j2 = page.locator('[data-jump$="|body"]').nth(4)
      await j2.scrollIntoViewIfNeeded()
      const jb = await j2.boundingBox()
      if (mobile) await page.touchscreen.tap(jb.x + jb.width / 2, jb.y + jb.height / 2)
      else await page.mouse.click(jb.x + jb.width / 2, jb.y + jb.height / 2)
      await page.waitForTimeout(900)
      const sel = await page.locator('[role="tab"][aria-selected="true"]').textContent()
      ok(`[${tag}] ${uname}/${vname} 표 칸 → 기록판 날짜 이동`, /12\.03|12\.04|12\.05|12\.06/.test(sel?.replace(/\s+/g, ' ') ?? ''), sel?.replace(/\s+/g, ' ').trim())
    }

    /* ── 3-1 ── */
    await goMenu('3-1')
    const nurseChips = await page.locator('[role="radiogroup"]').count()
    ok(`[${tag}] ${uname}/${vname} 3-1 가로 버튼 묶음`, nurseChips >= 8, `묶음 ${nurseChips}개`)
    const changeChip = page.getByRole('radio', { name: '변경 확인' }).first()
    const before = await page.getByText('조회 모드', { exact: true }).count()
    await tap(changeChip)
    if (uname === '요양보호사1') {
      const lock = await page.getByText(/권한|대표가 조정|허용되지 않습니다/).count()
      ok(`[${tag}] ${uname}/${vname} 3-1 권한 없음 → 사유 안내(값 안 찍힘)`, lock > 0 && !(await editingNow()), `안내=${lock}`)
    } else {
      ok(`[${tag}] ${uname}/${vname} 3-1 버튼 한 번 → 수정 모드+값`, (await editingNow()) && (await changeChip.getAttribute('aria-checked')) === 'true', `조회전=${before}`)
      await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-31-picked.png` })
      const cancel = page.getByRole('button', { name: /^취소$/ }).first()
      if (await cancel.count()) { await cancel.click(); await page.waitForTimeout(500) }
    }

    /* ── 공통 기록 엔진(6-2 일일점검표): 선택 항목이 버튼인지 ── */
    await goMenu('2-1-1')
    const newBtn = page.getByRole('button', { name: /신규작성/ }).first()
    console.log('  2-1-1 buttons:', (await page.getByRole('button').allTextContents()).slice(0, 8).map((t) => t.trim()).join(' / '))
    if (await newBtn.count()) {
      await newBtn.click()
      await page.waitForTimeout(700)
      const modal = page.locator('.animate-pop').last()
      const groups = await modal.locator('[role="radiogroup"]').count()
      ok(`[${tag}] ${uname}/${vname} 2-1-1 작성 창 선택 항목 = 가로 버튼`, groups > 0, `묶음 ${groups}개`)
      if (groups) {
        const g = modal.getByRole('radiogroup').first()
        const chip = g.getByRole('radio').nth(1)
        await chip.click()
        await page.waitForTimeout(300)
        ok(`[${tag}] ${uname}/${vname} 2-1-1 버튼 선택됨`, (await chip.getAttribute('aria-checked')) === 'true')
        await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-211-form.png` })
      }
      await page.keyboard.press('Escape')
      await page.waitForTimeout(400)
    } else {
      ok(`[${tag}] ${uname}/${vname} 2-1-1 신규작성 버튼`, false)
    }

    ok(`[${tag}] ${uname}/${vname} 콘솔 오류 0`, errors.length === 0, errors.slice(0, 2).join(' | '))
    await ctx.close()
  }
}
console.log(`\n${pass}/${pass + fail} PASS`)
if (server) server.kill()
await browser.close()
