/**
 * 2-1 요양급여제공 기록 — 날짜별 작성자를 '8-2 근무자 가로 버튼'으로
 *  · 화면 검증: 작성자 칸이 근무자 버튼인지 / 전체(휴무) 펼치기 / 조회 모드 1탭 수정 전환
 *  · 저장 → 새로고침 유지 / 권한 없는 직책은 잠금 안내만 / 가로 넘침 0 / 콘솔 오류 0
 * 실행: BASE=https://mensa1905.github.io/areumdaun-care/ node qa-writer-21.mjs
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const OUT = '/workspace/work/areumdaun-care/screenshots/writer'
const PORT = 8137
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? `http://127.0.0.1:${PORT}/`
const tag = LIVE ? 'live' : 'local'

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const USERS = [
  ['김병조', '010-0000-0001', 'write'],
  ['조리원1', '010-0000-0007', 'lock'],
]

for (const [uname, phone, mode] of USERS) {
  for (const [vname, viewport] of [
    ['desktop', { width: 1440, height: 1100 }],
    ['mobile', { width: 390, height: 844 }],
  ]) {
    if (mode === 'lock' && vname === 'desktop') continue
    const mobile = vname === 'mobile'
    const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
    const page = await ctx.newPage()
    const errors = []
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
    const open21 = async () => {
      if (await page.getByText('휴대폰 번호로 로그인').count()) {
        await page.getByLabel('휴대폰 번호').fill(phone)
        await page.getByRole('button', { name: '로그인' }).click()
        await page.waitForTimeout(900)
      }
      if (mobile) {
        await page.locator('button[title="메뉴 열기"]').first().click()
        await page.waitForTimeout(400)
      }
      await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
      await page.waitForTimeout(350)
      await page.locator('nav button[title^="2-1 "]:visible').first().click()
      await page.waitForTimeout(900)
    }
    await page.goto(BASE, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    await open21()

    const P = `[${tag}] ${uname}/${vname}`
    const editingNow = async () => (await page.locator('fieldset[data-ro="1"]').count()) === 0

    /* 1) 작성자 칸이 가로 버튼인지 — 영역 4 × 요일 7 = 28묶음 */
    const groups = await page.$$eval('[role="radiogroup"][aria-label]', (els) =>
      els
        .filter((e) => (e.getAttribute('aria-label') || '').includes('작성자'))
        .map((e) => ({ label: e.getAttribute('aria-label'), n: e.querySelectorAll('button').length })),
    )
    ok(`${P} 작성자 버튼 묶음 28개`, groups.length === 28, `묶음 ${groups.length}개`)
    ok(`${P} 작성자 칸 <select> 없음`, (await page.locator('.c-writer select').count()) === 0)

    /* 평일(근무자 5명) 칸 하나를 골라 검증 — 주말은 1명 */
    const weekday = groups.find((g) => g.label.startsWith('신체활동 지원 작성자') && g.n >= 4)
    const weekend = groups.find((g) => g.label.startsWith('신체활동 지원 작성자') && g.n === 1)
    ok(`${P} 평일 칸 = 8-2 근무자 5명 버튼`, !!weekday && weekday.n === 5, `${weekday?.label} → ${weekday?.n}개`)
    ok(`${P} 주말 칸 = 근무자 1명 버튼`, !!weekend, `${weekend?.label} → ${weekend?.n}개`)

    const grp = page.getByRole('radiogroup', { name: weekday.label, exact: true })
    const cell = grp.locator('xpath=..')
    const names = await grp.getByRole('radio').allTextContents()
    console.log(`  ${weekday.label} 버튼: ${names.map((n) => n.trim()).join(' · ')}`)

    if (mode === 'write') {
      /* 2) 조회 모드에서 근무자 버튼 한 번 → 수정 모드 + 그 사람 선택 + [취소][저장] */
      const radios = grp.getByRole('radio')
      const cur = await grp.locator('[aria-checked="true"]').first().textContent()
      const target = names.findIndex((n) => n.trim() !== (cur ?? '').trim())
      const chip = radios.nth(target)
      const picked = (await chip.textContent())?.trim() ?? ''
      await chip.scrollIntoViewIfNeeded()
      mobile ? await chip.tap() : await chip.click()
      await page.waitForTimeout(700)
      ok(`${P} 조회 모드 1탭 → 수정 모드`, await editingNow())
      ok(`${P} 1탭한 근무자가 작성자로 선택`, (await chip.getAttribute('aria-checked')) === 'true', `이전 ${cur?.trim()} → ${picked}`)
      ok(`${P} [취소][저장] 막대 표시`, (await page.getByRole('button', { name: /^저장$/ }).count()) > 0 && (await page.getByRole('button', { name: /^취소$/ }).count()) > 0)
      await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-21-writer-picked.png` })

      /* 3) [전체] → 휴무·미배치까지 펼치기 → 예외 선택 */
      const allBtn = cell.getByRole('button', { name: /작성자 전체 보기/ })
      const hasAll = (await allBtn.count()) > 0
      ok(`${P} [전체] 버튼 있음`, hasAll)
      if (hasAll) {
        mobile ? await allBtn.tap() : await allBtn.click()
        await page.waitForTimeout(500)
        const nAll = await grp.getByRole('radio').count()
        ok(`${P} [전체] → 전 직원 7명 버튼`, nAll === 7, `버튼 ${nAll}개`)
        await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-21-writer-all.png` })
        const onDutyNames = new Set(names.map((n) => n.trim()))
        const nowNames = (await grp.getByRole('radio').allTextContents()).map((n) => n.trim())
        const offName = nowNames.find((n) => !onDutyNames.has(n)) ?? nowNames[nowNames.length - 1]
        const off = grp.getByRole('radio', { name: new RegExp(offName) }).first()
        mobile ? await off.tap() : await off.click()
        await page.waitForTimeout(700)
        const picked2 = grp.getByRole('radio', { name: new RegExp(offName) }).first()
        ok(`${P} 휴무자도 작성자로 선택(예외)`, (await picked2.getAttribute('aria-checked')) === 'true', offName)
        const cellText = (await cell.textContent())?.replace(/\s+/g, ' ') ?? ''
        ok(`${P} 휴무자 선택 시 붉은 '확인' 안내`, /확인/.test(cellText), cellText.slice(0, 60))

        /* 4) 저장 → 새로고침 유지 */
        const save = page.getByRole('button', { name: /^저장$/ }).first()
        if (await save.count()) {
          await save.click()
          await page.waitForTimeout(800)
        }
        ok(`${P} 저장 후 조회 모드 복귀`, (await editingNow()) === false)
        await page.reload({ waitUntil: 'networkidle' })
        await page.waitForTimeout(1200)
        await open21()
        const kept = page.getByRole('radiogroup', { name: weekday.label, exact: true }).getByRole('radio', { name: new RegExp(offName) })
        ok(`${P} 새로고침 후에도 그 작성자 유지`, (await kept.count()) > 0 && (await kept.first().getAttribute('aria-checked')) === 'true', offName)
        const keptGrp = page.getByRole('radiogroup', { name: weekday.label, exact: true })
        await keptGrp.locator('xpath=..').scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-21-writer-saved.png` })
      }
    } else {
      /* 5) 권한 없는 직책 — 값은 그대로, 잠금 안내만 */
      const radios = grp.getByRole('radio')
      const before = await grp.locator('[aria-checked="true"]').first().textContent()
      const names2 = await radios.allTextContents()
      const t = names2.findIndex((n) => n.trim() !== (before ?? '').trim())
      const chip = radios.nth(t)
      await chip.scrollIntoViewIfNeeded()
      mobile ? await chip.tap() : await chip.click()
      await page.waitForTimeout(700)
      const lock = await page.getByText(/권한|허용되지 않습니다|대표가 조정|잠|열람/).count()
      ok(`${P} 권한 없음 → 수정 모드 안 열림`, (await editingNow()) === false)
      ok(`${P} 권한 없음 → 잠금 사유 안내`, lock > 0, `안내 ${lock}`)
      ok(`${P} 권한 없음 → 작성자 값 그대로`, (await grp.locator('[aria-checked="true"]').first().textContent()) === before, before?.trim())
      await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-21-writer-lock.png` })
    }

    /* 6) 가로 넘침·콘솔 오류 */
    const sw = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }))
    ok(`${P} 화면 가로 넘침 0`, sw.doc <= sw.win + 1, `scrollWidth ${sw.doc} / window ${sw.win}`)
    ok(`${P} 콘솔 오류 0`, errors.length === 0, errors.slice(0, 2).join(' | '))
    await ctx.close()
  }
}
console.log(`\n${pass}/${pass + fail} PASS`)
if (server) server.kill()
await browser.close()
