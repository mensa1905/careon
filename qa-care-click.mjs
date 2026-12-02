/* 2-1 요양급여 기록 — "아무것도 눌리지 않는다" 원인 추적
 * 사용자 3명(김병조·이상훈·요양보호사1) × 화면 2개(1440 / 390)에서
 * [수정] 버튼 상태 → 수정 모드 진입 → 체크칸·입력칸·저장이 실제로 동작하는지 확인한다.
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const OUT = '/workspace/work/areumdaun-care/screenshots/care-click'
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', '8125', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8125/'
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

for (const [uname, phone] of USERS) {
  for (const [vname, viewport] of VIEWS) {
    const ctx = await browser.newContext({ viewport, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: vname === 'mobile' ? 2 : 1 })
    const page = await ctx.newPage()
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
    await page.goto(BASE, { waitUntil: 'networkidle' })
    await page.waitForTimeout(900)
    if (await page.getByText('휴대폰 번호로 로그인').count()) {
      await page.getByLabel('휴대폰 번호').fill(phone)
      await page.getByRole('button', { name: '로그인' }).click()
      await page.waitForTimeout(800)
    }
    /* 2-1 열기 — 모바일은 사이드바가 접혀 있어 메뉴 검색을 먼저 연다 */
    if (vname === 'mobile') {
      await page.locator('button[title="메뉴 열기"]').first().click()
      await page.waitForTimeout(500)
    }
    await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
    await page.waitForTimeout(400)
    await page.locator('nav button[title^="2-1 "]:visible').first().click()
    await page.waitForTimeout(1000)
    const head = (await page.locator('h1, h2').first().textContent())?.trim()

    /* ── [수정] 버튼 상태 ── */
    const edit = page.getByRole('button', { name: /^(수정|작성하기)$/ }).first()
    const info = await edit.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 8))
      return {
        text: el.textContent.trim(),
        disabled: el.disabled,
        visible: r.width > 0 && r.height > 0,
        box: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`,
        vw: innerWidth, vh: innerHeight,
        inView: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1,
        covered: !!top && !el.contains(top) ? (top.className || top.tagName).toString().slice(0, 60) : '',
        pe: cs.pointerEvents,
        opacity: cs.opacity,
      }
    }).catch((e) => ({ error: String(e).slice(0, 120) }))
    const modeText = await page.getByText('조회 모드', { exact: true }).count()

    /* ── 수정 모드 진입 ── */
    let entered = false
    if (info && !info.disabled) {
      await edit.click({ timeout: 5000 }).catch(() => {})
      await page.waitForTimeout(600)
      entered = (await page.getByText('수정 중').count()) > 0
    }
    /* 수정 모드에서 체크칸·입력칸·저장 */
    let mark = null
    let typed = null
    let saved = false
    if (entered) {
      const cell = page.locator('button.mcell:not([disabled])').first()
      if (await cell.count()) {
        const before = (await cell.textContent())?.trim()
        await cell.click({ timeout: 5000 }).catch((e) => { mark = 'CLICK-FAIL ' + String(e).slice(0, 60) })
        await page.waitForTimeout(300)
        const after = (await cell.textContent())?.trim()
        mark = mark ?? `${before} → ${after}`
      }
      const txt = page.locator('table input[type="text"], table input:not([type])').first()
      if (await txt.count()) {
        await txt.click({ timeout: 5000 }).catch(() => {})
        await txt.fill('점검', { timeout: 5000 }).catch(() => {})
        typed = await txt.inputValue().catch(() => '(err)')
      }
      const save = page.getByRole('button', { name: /^저장$/ }).first()
      if (await save.count()) {
        await save.click({ timeout: 5000 }).catch(() => {})
        await page.waitForTimeout(600)
        saved = (await page.getByText('조회 모드').count()) > 0
      }
      if (vname === 'mobile') await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-editing.png` })
      /* 취소로 원상 복구 */
      const cancel = page.getByRole('button', { name: /^취소$/ }).first()
      if (await cancel.count()) { await cancel.click().catch(() => {}); await page.waitForTimeout(300) }
    } else {
      await page.screenshot({ path: `${OUT}/${tag}-${uname}-${vname}-blocked.png` })
      /* 막힌 이유: 잠금 문구·권한 문구 수집 */
      const reason = await page.locator('text=/권한|설정에서 대표가 조정|허용되지 않습니다/').allTextContents().catch(() => [])
      info.reason = reason.slice(0, 2).join(' / ')
    }
    console.log(
      `\n[${tag}] ${uname} / ${vname}  화면=${head ?? '?'}\n` +
        `  조회모드 표시=${modeText} · 수정버튼=${JSON.stringify(info)}\n` +
        `  수정 진입=${entered} · 체크칸=${mark} · 입력=${typed} · 저장후 조회모드=${saved} · 오류 ${errors.length}`,
    )
    if (errors.length) console.log('  콘솔:', errors.slice(0, 3).join(' | '))
    await ctx.close()
  }
}
if (server) server.kill()
await browser.close()
