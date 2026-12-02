/* 라이브 검증 마무리 — 2-1 원본 개편 · 3-1 담당자 서명 · 메뉴 구조 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const OUT = '/workspace/work/areumdaun-care/screenshots/live-31'
const BASE = 'https://mensa1905.github.io/careon/'
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const out = []
const ok = (n, c, x = '') => { out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); return c }

async function login(ctxOpts) {
  const p = await (await br.newContext(ctxOpts)).newPage()
  const errors = []
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await p.goto(BASE, { waitUntil: 'networkidle' })
  await p.getByLabel('아이디', { exact: true }).fill('staff02')
  await p.getByLabel('비밀번호').fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).first().click()
  await p.waitForTimeout(1200)
  return { p, errors }
}
const goMenu = async (p, no) => {
  const s = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await s.fill(no); await p.waitForTimeout(450)
  await p.locator(`aside nav button[title^="${no} "]`).first().click()
  await p.waitForTimeout(1100); await s.fill('')
}
const overflow = (p) => p.evaluate(() => ({
  doc: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
  main: (() => { const m = document.querySelector('main'); return m ? Math.max(0, m.scrollWidth - m.clientWidth) : 0 })(),
}))
const closeLayer = async (p) => {
  await p.getByRole('button', { name: /닫기|취소/ }).first().click().catch(() => {})
  await p.keyboard.press('Escape').catch(() => {})
  await p.waitForTimeout(600)
}

/* ── 데스크톱 1440 ── */
{
  const { p, errors } = await login({ viewport: { width: 1440, height: 1150 }, locale: 'ko-KR' })

  /* 메뉴 — 대분류 2·12를 펼쳐 항목 수집 */
  for (const t of ['2.요양급여 기록', '12.기타']) {
    await p.locator(`aside nav button[title="${t}"]`).first().click()
    await p.waitForTimeout(700)
  }
  const menu = await p.evaluate(() => {
    const nav = document.querySelector('aside nav')
    const groups = [...nav.children].map((d) => d.querySelector('button')?.innerText.replace(/\s+/g, ' ').trim() ?? '')
    const pick = {}
    for (const d of nav.children) {
      const h = d.querySelector('button')?.title?.trim() ?? ''
      pick[h] = [...d.querySelectorAll('button[title]')].map((b) => b.title.trim()).filter((x) => x !== h)
    }
    return { groups, pick }
  })
  await p.screenshot({ path: `${OUT}/01-menu-desktop.png` })
  const items2 = menu.pick['2.요양급여 기록'] ?? []
  const items12 = menu.pick['12.기타'] ?? []

  /* 2-1 */
  await goMenu(p, '2-1')
  await p.waitForTimeout(800)
  await p.screenshot({ path: `${OUT}/02-21-head.png` })
  await p.getByText('목욕 제공 기록', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {})
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/03-21-bath.png` })
  await p.getByText('배설 관찰 기록', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {})
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/04-21-stool.png` })
  await p.getByText('주간 특이사항 및 조치사항', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {})
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/05-21-weekly.png` })

  /* 목욕 날짜 일치 — 위 표 ✓일 ↔ 아래 카드 날짜 */
  const bath = await p.evaluate(() => {
    const norm = (s) => s.replace(/\s+/g, '')
    let row = null
    for (const tr of document.querySelectorAll('main table tr')) {
      const f = norm(tr.children[0]?.innerText ?? '')
      if (f.startsWith('목욕(') || f === '목욕') { row = tr; break }
    }
    const marked = []
    if (row) {
      const table = row.closest('table')
      const headCells = [...table.querySelectorAll('tr')[0].children].map((c) => c.innerText.replace(/\s+/g, ' ').trim())
      const days = headCells.map((h) => h.match(/(\d{2}\.\d{2})/)?.[1]).filter(Boolean)
      const cells = [...row.children].slice(1)
      cells.forEach((c, i) => {
        const on = [...c.querySelectorAll('button')].filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.innerText.trim())
        const ok2 = on.filter((v) => v !== '미기록' && v !== '')
        if (ok2.length && days[i]) marked.push(`${days[i]}=${ok2.join('/')}`)
      })
    }
    /* 아래 카드: 목욕 제공 기록 표의 날짜 칸 */
    const tables = [...document.querySelectorAll('main table')]
    const card = tables.find((t) => (t.innerText ?? '').includes('목욕 불가 사유'))
    const cardDays = card ? [...card.querySelectorAll('tbody tr td[rowspan]')].map((td) => (td.innerText.match(/(\d{2}\.\d{2})/) ?? [])[1]).filter(Boolean) : []
    const heads = card ? card.innerText.split('\n').slice(0, 3).join(' / ') : ''
    return { rowFound: !!row, marked, cardDays, heads }
  })
  await p.screenshot({ path: `${OUT}/06-21-bath-full.png` })

  /* 인쇄 미리보기 — 법정 서식 특이사항·작성자 서명 */
  await p.getByRole('button', { name: /주간 기록지/ }).first().click()
  await p.waitForTimeout(1500)
  const printTxt = await p.evaluate(() => document.querySelector('.print-layer')?.innerText.replace(/\s+/g, ' ') ?? '')
  await p.emulateMedia({ media: 'print' })
  await p.waitForTimeout(500)
  await p.screenshot({ path: `${OUT}/07-21-print.png`, fullPage: true })
  await p.emulateMedia({ media: 'screen' })
  await closeLayer(p)

  /* 3-1 */
  await goMenu(p, '3-1')
  await p.waitForTimeout(1000)
  await p.screenshot({ path: `${OUT}/08-31-head.png` })
  await p.getByText('담당자 서명 날인', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {})
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/09-31-signcard.png` })
  const sBtn = p.getByRole('button', { name: /^서명하기$/ }).first()
  let stampState = 'none'
  if (await sBtn.count()) {
    await sBtn.click()
    await p.waitForTimeout(1400)
    const modal = await p.locator('[role="dialog"], .sign-modal').count()
    const nowTxt = await p.evaluate(() => document.querySelector('main')?.innerText ?? '')
    stampState = modal ? 'modal-opened' : /간호급여 제공기록.*서명|등록 서명/.test(nowTxt) ? 'stamped' : 'unknown'
    await p.screenshot({ path: `${OUT}/10-31-after-sign.png` })
    await closeLayer(p)
  }

  /* 3-1 인쇄 — 담당자 서명 셀에 이름·날짜 */
  await p.getByRole('button', { name: /건강관리 기록지/ }).first().click()
  await p.waitForTimeout(1500)
  const print31 = await p.evaluate(() => document.querySelector('.print-layer')?.innerText.replace(/\s+/g, ' ') ?? '')
  await p.emulateMedia({ media: 'print' })
  await p.waitForTimeout(500)
  await p.screenshot({ path: `${OUT}/11-31-print.png`, fullPage: true })
  await p.emulateMedia({ media: 'screen' })
  await closeLayer(p)

  const o = await overflow(p)
  ok('데스크톱 가로 넘침 0', o.doc === 0 && o.main === 0, JSON.stringify(o))
  ok('데스크톱 콘솔 오류 0', errors.length === 0, errors.slice(0, 4).join(' | '))
  ok('2.요양급여 기록에 2-1 한 건만', items2.length === 1 && /^2-1 /.test(items2[0]), items2.join(' , '))
  ok('12.기타에 2번 하위 메뉴 이동', items12.length === 8 && items12.filter((t) => /^2-/.test(t)).length === 8, items12.map((t) => t.split(' ')[0]).join(' , '))
  ok('재무회계 대분류 없음', !menu.groups.some((g) => g.includes('재무회계')), menu.groups.map((g) => g.split(' ')[0]).join(' '))
  ok('목욕 위·아래 날짜 일치', bath.rowFound && bath.marked.length > 0 && JSON.stringify(bath.marked.map((m) => m.split('=')[0]).sort()) === JSON.stringify([...bath.cardDays].sort()), `위=${bath.marked.join(',')} 아래=${bath.cardDays.join(',')}`)
  ok('목욕 카드 원본 3칸(날짜·상태관찰 전/후·특이사항·제공자 서명)', /날짜\(요일\)/.test(bath.heads) && /상태관찰/.test(bath.heads), bath.heads)
  ok('2-1 인쇄: 법정 특이사항·작성자 서명 행', /주간 특이사항 및 조치사항/.test(printTxt) && /작성자 성명 \(서명\)/.test(printTxt), `len=${printTxt.length}`)
  ok('3-1 담당자 서명 날인 카드', (await p.getByText('담당자 서명 날인', { exact: false }).count()) > 0)
  ok('3-1 원클릭 서명 동작', stampState === 'stamped', `→ ${stampState}`)
  ok('3-1 인쇄 담당자 서명 행', /담당자 서명/.test(print31), `len=${print31.length}`)
  if (print31) out.push('3-1 인쇄 끝부분: ' + print31.slice(-260))
  await p.context().close()
}

/* ── 모바일 390 ── */
{
  const { p, errors } = await login({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'ko-KR' })
  const openMenu = async (no) => {
    await p.locator('header button, button[aria-label*="메뉴"]').first().click().catch(() => {})
    await p.waitForTimeout(600)
    const s = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
    await s.fill(no); await p.waitForTimeout(450)
    await p.locator(`aside nav button[title^="${no} "]`).first().click()
    await p.waitForTimeout(1100)
  }
  await openMenu('2-1')
  let o = await overflow(p)
  ok('모바일 2-1 넘침 0', o.doc === 0, JSON.stringify(o))
  await p.getByText('목욕 제공 기록', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {})
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/12-mobile-21-bath.png` })
  await p.getByText('주간 특이사항 및 조치사항', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {})
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/13-mobile-21-weekly.png` })

  await openMenu('3-1')
  await p.waitForTimeout(900)
  o = await overflow(p)
  ok('모바일 3-1 넘침 0', o.doc === 0, JSON.stringify(o))
  await p.getByText('담당자 서명 날인', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {})
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/14-mobile-31-sign.png` })
  ok('모바일 콘솔 오류 0', errors.length === 0, errors.slice(0, 4).join(' | '))
  await p.context().close()
}

console.log(out.join('\n'))
await br.close()
