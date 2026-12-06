import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2026-12-06 — 3단 첨부 카드(색 기둥) + 확인 사항 카드 시인성 개편 검증 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8213
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(ROOT, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch {
    res.writeHead(404)
    res.end('nf')
  }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${PORT}/careon/`
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const out = []
const ok = (n, c, x = '') => {
  const l = `${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`
  out.push(l)
  console.log(l)
  return c
}
const overflowOf = (page) =>
  page.evaluate(`(() => {
    const d = document.documentElement
    const list = [...document.querySelectorAll('main *, [class*="card"], .fixed *')]
    let worst = 0, who = ''
    for (const el of list) {
      const r = el.getBoundingClientRect()
      if (r.right > d.clientWidth + 1) { const over = r.right - d.clientWidth; if (over > worst) { worst = over; who = (el.className || '').toString().slice(0, 60) } }
    }
    return { doc: d.scrollWidth - d.clientWidth, body: document.body.scrollWidth - d.clientWidth, worst: Math.round(worst), who }
  })()`)

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const login = page.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1500)
    const ack = page.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) {
      await ack.first().click()
      await page.waitForTimeout(400)
    }
  }
  await page.waitForTimeout(1200)
}

async function openManual(page, mobile = false) {
  if (mobile) {
    const opener = page.locator('header button[title*="메뉴"]').first()
    if (await opener.count()) {
      await opener.click()
      await page.waitForTimeout(800)
    }
    await page.locator('aside').last().locator('button').filter({ hasText: '평가 매뉴얼' }).first().click()
  } else {
    await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
  }
  await page.waitForTimeout(1200)
}

async function openItemWrite(page, titleWord, formNo) {
  const row = page.locator('button[aria-expanded]').filter({ hasText: titleWord }).first()
  const expanded = await row.getAttribute('aria-expanded')
  if (expanded !== 'true') {
    await row.click()
    await page.waitForTimeout(600)
  }
  const formRow = page.locator(`[data-form-row="${formNo}"]`).first()
  await formRow.waitFor({ state: 'visible', timeout: 8000 })
  await formRow.locator('button').filter({ hasText: /수정|작성/ }).first().click()
  await page.waitForTimeout(900)
}

const FIX = '/workspace/work/areumdaun-care/qa/fixtures'
const PLAN = `${FIX}/운영위원회 회의록.hwp`
const RESULT = `${FIX}/2026_평가자료.pdf`
const REPORT = `${FIX}/회의사진.png`

/* ───────────── 데스크톱 1440×900 ───────────── */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await login(page)
await openManual(page)
await openItemWrite(page, '운영규정', 901)

const modal = page.locator('div.fixed.inset-0.z-50').last()
const box = modal.locator('[data-attach-box="eval"]')
ok('901 작성/수정 모달 열림', await modal.isVisible(), (await modal.locator('h3').first().textContent()) || '')
ok('첨부 구역 보임', await box.isVisible())

/* 3칸 — 색 기둥(head 바탕색이 서로 다름 · 위 색 띠 · 번호 원) */
const tones = await box.evaluate((el) =>
  [...el.querySelectorAll('[data-attach-slot]')].map((s) => {
    const bar = s.querySelector('span[aria-hidden="true"]')
    const head = s.querySelector('div')
    const num = head.querySelector('span')
    const cs = (n) => (n ? getComputedStyle(n) : null)
    return {
      slot: s.dataset.attachSlot,
      bar: cs(bar)?.backgroundColor,
      head: cs(head)?.backgroundColor,
      num: cs(num)?.backgroundColor,
      numText: cs(num)?.color,
      radius: cs(num)?.borderRadius,
      h: Math.round(s.getBoundingClientRect().height),
    }
  }),
)
ok('세 칸 위 색 띠가 서로 다른 색', new Set(tones.map((t) => t.bar)).size === 3, tones.map((t) => `${t.slot}:${t.bar}`).join(' '))
ok('세 칸 머리 바탕이 서로 다른 색', new Set(tones.map((t) => t.head)).size === 3, tones.map((t) => `${t.slot}:${t.head}`).join(' '))
ok('번호가 채운 원(계획·결과·보고서)', tones.every((t) => t.radius.startsWith('9999') || parseFloat(t.radius) > 10), tones.map((t) => t.radius).join(' '))

/* 빈 칸 점선 상자 */
const dash = await box.evaluate((el) => {
  const b = el.querySelector('[data-attach-slot="result"] button')
  const cs = getComputedStyle(b)
  return { style: cs.borderTopStyle, w: cs.borderTopWidth, color: cs.borderTopColor }
})
ok('빈 칸은 점선 상자', dash.style === 'dashed', JSON.stringify(dash))

/* 확인 사항 카드 */
const ck = modal.locator('[data-check-card]')
ok('확인 사항 카드 있음', (await ck.count()) === 1)
ok('카드 머리에 제목「확인 사항」', /확인 사항/.test((await ck.locator('div').first().textContent()) ?? ''))
const cnt0 = (await ck.locator('[data-check-count]').textContent())?.trim()
ok('진행 카운터 N / M 확인', /^\d+ \/ \d+ 확인$/.test(cnt0 ?? ''), cnt0 ?? '')
const rows = await ck.evaluate((el) =>
  [...el.querySelectorAll('[data-field-row]')].map((r) => ({
    key: r.dataset.fieldRow,
    on: r.dataset.checked,
    bg: getComputedStyle(r).backgroundColor,
    num: /^[①-⑳]$/.test(r.querySelector('td span')?.textContent?.trim() ?? '') ? r.querySelector('td span').textContent.trim() : '',
    numColor: r.querySelector('td span') ? getComputedStyle(r.querySelector('td span')).color : '',
    numW: Math.round(r.querySelector('td').getBoundingClientRect().width),
    btn: r.querySelector('button[aria-pressed]')?.textContent?.replace(/\s|✓/g, ''),
    pressed: r.querySelector('button[aria-pressed]')?.getAttribute('aria-pressed'),
    btnRight: Math.round(r.querySelector('button[aria-pressed]').getBoundingClientRect().right),
  })),
)
ok('901 확인 줄 12개(①~⑪ + 개정 절차)', rows.length === 12, `${rows.length}개`)
const numbered = rows.filter((r) => r.num)
ok('번호 열이 좁다(≤40px)', numbered.every((r) => r.numW <= 40), numbered.map((r) => r.numW).join(','))
ok('확인한 줄과 안 한 줄 바탕이 다르다', new Set(rows.map((r) => r.bg)).size >= 2, [...new Set(rows.map((r) => r.bg))].join(' | '))
ok('확인한 줄 번호는 초록', numbered.filter((r) => r.on === 'true').every((r) => r.numColor === 'rgb(4, 120, 87)'), [...new Set(numbered.map((r) => r.numColor))].join(' | '))
ok('확인 단추는 오른쪽 정렬', new Set(rows.map((r) => r.btnRight)).size === 1, [...new Set(rows.map((r) => r.btnRight))].join(','))
ok('단추 글자는 모두 「확인」', rows.every((r) => r.btn === '확인'), [...new Set(rows.map((r) => r.btn))].join(','))

/* 토글 — 카운터가 따라 움직인다 */
const firstUn = rows.find((r) => r.on === 'false')
const b = ck.locator(`[data-field-row="${firstUn.key}"] button[aria-pressed]`)
const before = (await ck.locator('[data-check-count]').textContent())?.trim()
await b.click()
await page.waitForTimeout(300)
const after = (await ck.locator('[data-check-count]').textContent())?.trim()
ok('누르면 확인으로 바뀌고 카운터가 오른다', before !== after && (await b.getAttribute('aria-pressed')) === 'true', `${before} → ${after}`)
await b.click()
await page.waitForTimeout(250)
ok('다시 누르면 해제되고 카운터가 돌아온다', ((await ck.locator('[data-check-count]').textContent()) ?? '').trim() === before, '')

/* 첨부 — 칸마다 한 건 */
await modal.locator('input[data-attach-input="plan"]').setInputFiles([PLAN])
await page.waitForTimeout(600)
await modal.locator('input[data-attach-input="result"]').setInputFiles([RESULT])
await page.waitForTimeout(600)
await modal.locator('input[data-attach-input="report"]').setInputFiles([REPORT])
await page.waitForTimeout(800)
const counts = await box.locator('[data-attach-count]').allTextContents()
ok('칸별 건수 1·1·1', counts.map((c) => c.trim()).join('/') === '1건/1건/1건', counts.map((c) => c.trim()).join('/'))
ok('머리에 총 3건', /총 3건/.test((await box.textContent()) ?? ''))
ok('머리에 칸별 현황(계획·결과·보고서)', /계획\s*1/.test((await box.textContent()) ?? '') && /결과\s*1/.test((await box.textContent()) ?? '') && /보고서\s*1/.test((await box.textContent()) ?? ''))

const lay = await box.evaluate((el) => {
  const cards = [...el.querySelectorAll('[data-attach-slot]')].map((s) => {
    const r = s.getBoundingClientRect()
    return { slot: s.dataset.attachSlot, w: Math.round(r.width), x: Math.round(r.x), y: Math.round(r.y) }
  })
  const bad = []
  for (const s of el.querySelectorAll('[data-attach-slot]')) {
    const sb = s.getBoundingClientRect()
    for (const li of s.querySelectorAll('li')) {
      const r = li.getBoundingClientRect()
      if (r.right > sb.right + 1 || r.left < sb.left - 1) bad.push(s.dataset.attachSlot)
    }
  }
  return { cards, bad }
})
ok('데스크톱 3열 나란히', lay.cards.length === 3 && new Set(lay.cards.map((c) => c.y)).size === 1, lay.cards.map((c) => `${c.slot}:${c.w}@${c.x},${c.y}`).join(' '))
ok('파일 줄이 카드 밖으로 넘치지 않음', lay.bad.length === 0, lay.bad.join(','))
await box.scrollIntoViewIfNeeded()
await page.waitForTimeout(250)
await page.screenshot({ path: '/workspace/downloads/careon-901-v2-desktop.png', fullPage: false })

/* 아래쪽 확인 사항 카드도 한 장 */
await ck.scrollIntoViewIfNeeded()
await page.waitForTimeout(250)
await page.screenshot({ path: '/workspace/downloads/careon-901-v2-checklist.png', fullPage: false })

/* 저장 — 서류함에 남는지 */
await modal.getByRole('button', { name: /^저장$/ }).click()
await page.waitForTimeout(1200)
ok('저장 후 모달 닫힘', (await page.locator('div.fixed.inset-0.z-50').count()) === 0)

/* 902 — 확인 사항 7개 + 첨부 3칸 */
await openItemWrite(page, '사업계획', 902)
const m2 = page.locator('div.fixed.inset-0.z-50').last()
const b2 = m2.locator('[data-attach-box="eval"]')
const c2 = m2.locator('[data-check-card]')
ok('902 — 첨부 3칸', (await b2.locator('[data-attach-slot]').count()) === 3)
ok('902 — 확인 사항 카드', (await c2.count()) === 1)
ok('902 — 확인 7줄', (await c2.locator('[data-field-row]').count()) === 7, `${await c2.locator('[data-field-row]').count()}`)
ok('902 — 카운터', /7 \/ 7 확인/.test((await c2.locator('[data-check-count]').textContent()) ?? ''), (await c2.locator('[data-check-count]').textContent()) ?? '')
await m2.locator('input[data-attach-input="plan"]').setInputFiles([PLAN])
await page.waitForTimeout(700)
await b2.scrollIntoViewIfNeeded()
await page.waitForTimeout(250)
await page.screenshot({ path: '/workspace/downloads/careon-902-v2-desktop.png', fullPage: false })
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

/* 다른 확인 서식(915 직원교육 — 13개 지침 + 교육 3항)도 같은 카드로 */
await openItemWrite(page, '직원교육', 915)
const m15 = page.locator('div.fixed.inset-0.z-50').last()
const c15 = m15.locator('[data-check-card]')
ok('915 — 확인 사항 카드 16줄', (await c15.locator('[data-field-row]').count()) === 16, `${await c15.locator('[data-field-row]').count()}`)
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

/* 서식 8(운영위원회) — 확인 칸이 없어 순서·구성이 그대로인지 */
await openItemWrite(page, '운영위원회', 8)
const m8 = page.locator('div.fixed.inset-0.z-50').last()
const heads8 = (await m8.locator('table').first().locator('tbody tr th').allTextContents()).map((t) => t.replace(/[\s*]/g, ''))
const idx = (w) => heads8.findIndex((h) => h.includes(w))
const order = ['안건', '회의내용', '결과', '종사자대표발언요지', '보호자대표발언요지'].map(idx)
ok('서식 8 — 칸 순서 안건→회의내용→결과→발언 유지', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), order.join(' < '))
ok('서식 8 — 첨부 3칸', (await m8.locator('[data-attach-slot]').count()) === 3)
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

const ov1 = await overflowOf(page)
ok('데스크톱 가로 넘침 0px', ov1.doc <= 0 && ov1.body <= 0, JSON.stringify(ov1))

/* ───────────── 모바일 390×844 ───────────── */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const mpage = await mctx.newPage()
mpage.setDefaultTimeout(20000)
mpage.on('console', (m) => {
  if (m.type() === 'error') errors.push('MOBILE ' + m.text())
})
mpage.on('pageerror', (e) => errors.push('MOBILE PAGEERROR ' + e.message))
await login(mpage)
await openManual(mpage, true)
await openItemWrite(mpage, '운영규정', 901)
const mm = mpage.locator('div.fixed.inset-0.z-50').last()
const mbox = mm.locator('[data-attach-box="eval"]')
ok('모바일 — 모달 열림', await mm.isVisible())
await mm.locator('input[data-attach-input="plan"]').setInputFiles([PLAN])
await mpage.waitForTimeout(600)
await mm.locator('input[data-attach-input="report"]').setInputFiles([RESULT])
await mpage.waitForTimeout(700)
const mlay = await mbox.evaluate((el) => {
  const cards = [...el.querySelectorAll('[data-attach-slot]')].map((s) => {
    const r = s.getBoundingClientRect()
    return { slot: s.dataset.attachSlot, w: Math.round(r.width), y: Math.round(r.y) }
  })
  return { cards }
})
ok('모바일 — 3칸이 위아래로 쌓임', mlay.cards.length === 3 && new Set(mlay.cards.map((c) => c.y)).size === 3, mlay.cards.map((c) => `${c.slot}@y${c.y} w${c.w}`).join(' '))
ok('모바일 — 칸이 모달 폭을 다 씀', mlay.cards.every((c) => c.w > 300), mlay.cards.map((c) => c.w).join('/'))
const mck = mm.locator('[data-check-card]')
ok('모바일 — 확인 사항 카드', (await mck.count()) === 1)
const mrow = await mck.evaluate((el) => {
  const r = el.querySelector('[data-field-row]')
  const btn = r.querySelector('button[aria-pressed]').getBoundingClientRect()
  const lab = r.querySelector('th span').getBoundingClientRect()
  return { btnRight: Math.round(btn.right), labRight: Math.round(lab.right), rowW: Math.round(r.getBoundingClientRect().width), over: Math.round(r.getBoundingClientRect().right) }
})
ok('모바일 — 확인 단추가 줄 오른쪽, 이름과 겹치지 않음', mrow.btnRight > mrow.labRight && mrow.over <= 391, JSON.stringify(mrow))
const ov2 = await overflowOf(mpage)
ok('모바일 가로 넘침 0px', ov2.doc <= 0 && ov2.body <= 0, JSON.stringify(ov2))
await mbox.scrollIntoViewIfNeeded()
await mpage.waitForTimeout(250)
await mpage.screenshot({ path: '/workspace/downloads/careon-901-v2-mobile.png', fullPage: false })

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log('\n--- RESULT ---')
const fails = out.filter((l) => l.startsWith('FAIL'))
console.log(fails.length ? fails.join('\n') : 'ALL PASS')
console.log(`${out.filter((l) => l.startsWith('PASS')).length} PASS / ${fails.length} FAIL`)
await browser.close()
server.close()
