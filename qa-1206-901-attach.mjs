import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { writeFileSync, rmSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

/* 2026-12-06 — 901 운영규정 서식 개편 · 계획/결과/보고서 첨부 3칸 개편 · 체크박스 '확인' 통일 검증 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8211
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
      if (r.right > d.clientWidth + 1) { const over = r.right - d.clientWidth; if (over > worst) { worst = over; who = (el.className || '').toString().slice(0, 40) } }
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

/* 첨부 카드 안 겹침 검사 — 파일 줄의 이름·버튼이 서로 덮지 않는지, 카드 밖으로 넘치지 않는지 */
const overlapOf = (page, modalSel = 'div.fixed.inset-0.z-50') =>
  page.evaluate(`(() => {
    const modal = document.querySelector('${modalSel}')
    const box = modal.querySelector('[data-attach-box="eval"]')
    const rows = []
    for (const slot of box.querySelectorAll('[data-attach-slot]')) {
      const sb = slot.getBoundingClientRect()
      for (const li of slot.querySelectorAll('li')) {
        const kids = [...li.children].filter((el) => el.tagName !== 'INPUT')
        let bad = ''
        for (let i = 1; i < kids.length; i++) {
          const a = kids[i - 1].getBoundingClientRect(), b = kids[i].getBoundingClientRect()
          if (a.right > b.left + 1.5) bad = '겹침'
        }
        const lb = li.getBoundingClientRect()
        if (lb.right > sb.right + 1 || lb.left < sb.left - 1) bad = bad || '카드 밖'
        const nameEl = li.querySelector('span.truncate')
        if (nameEl && nameEl.scrollWidth > nameEl.clientWidth + 1 && !nameEl.getAttribute('title')) bad = bad || '이름 잘림(툴팁 없음)'
        rows.push({ slot: slot.dataset.attachSlot, w: Math.round(lb.width), bad })
      }
    }
    const cards = [...box.querySelectorAll('[data-attach-slot]')].map((s) => {
      const r = s.getBoundingClientRect()
      return { slot: s.dataset.attachSlot, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) }
    })
    const bb = box.getBoundingClientRect()
    const outside = cards.some((c) => c.x + c.w > bb.right + 1 || c.x < bb.left - 1)
    return { rows, cards, outside }
  })()`)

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
const text = (await modal.textContent()) || ''
const squeeze = (s) => s.replace(/\s+/g, '')
ok('901 작성/수정 모달 열림', await modal.isVisible(), (await modal.locator('h3').first().textContent()) || '')

/* ① 뺀 항목 */
/* 2026-12-06 확인 칸은 「확인 사항」 카드(표 3열)로 나갔다 — 라벨은 카드 안 th, 절차 띠는 td */
const heads = (await modal.locator('[data-check-card] [data-field-row] th').allTextContents()).map((t) => squeeze(t))
const allRowText = (await modal.locator('[data-field-row]').allTextContents()).map((t) => squeeze(t))
const has = (w) => allRowText.some((h) => h.includes(w))
ok('작성일 칸 없음', !text.includes('작성일'), text.match(/작성일[^,]{0,20}/)?.[0] ?? '')
ok('운영규정 현행판 칸 없음', !has('현행판'))
ok('직원회의 공람 칸 없음', !has('직원회의'))
ok('공람 게시 칸 없음', !has('공람게시'))
ok('공람 게시일 칸 없음', !has('게시일'))
ok('개정 이력·비고 칸 없음', !has('개정이력') && !has('비고'))

/* ② 남긴 항목 */
/* 번호(①~)는 이제 왼쪽 좁은 칸에 선다 — 칸 글자를 그대로 모아 순서를 본다 */
const chkHeads = (
  await modal
    .locator('[data-check-card] [data-field-row]')
    .evaluateAll((rows) => rows.map((r) => (r.querySelector('td')?.textContent ?? '').trim()))
).filter((t) => /^[①-⑳]$/.test(t))
ok('확인사항 ①~⑪ 11개 유지', chkHeads.join('') === '①②③④⑤⑥⑦⑧⑨⑩⑪', chkHeads.join(' '))
ok('개정 절차 (운영위원회 심의) 라벨', has('개정절차(운영위원회심의)'), heads.filter((h) => h.includes('개정절차')).join(' / '))
ok('개정 절차 메모 칸 있음', has('메모'))
const memo = modal.locator('[data-field-row="procMeetMemo"] textarea')
ok('메모는 여러 줄 칸(multi)', (await memo.count()) === 1)
const ph = (await memo.getAttribute('placeholder')) ?? ''
ok('메모 안내문(언제·관련 근거 예시)', /운영위원회 심의 의결/.test(ph) && /회의록/.test(ph), ph)

/* ③ 체크박스 '확인' 통일 */
ok('"눌러서 확인" 문구 없음', !text.includes('눌러서 확인'))
const ckLabels = await modal.locator('[data-field-row] td button[aria-pressed]').allTextContents()
const clean = ckLabels.map((s) => s.replace(/[✓※\s]/g, ''))
ok(`체크 버튼 ${clean.length}개 모두 '확인'`, clean.length >= 12 && clean.every((s) => s === '확인'), `${clean.length}개 / ${[...new Set(clean)].join(',')}`)
const firstRow = modal.locator('[data-field-row="chk5"] button[aria-pressed]').first()
const beforePressed = await firstRow.getAttribute('aria-pressed')
await firstRow.click()
await page.waitForTimeout(250)
const afterPressed = await firstRow.getAttribute('aria-pressed')
const afterText = ((await firstRow.textContent()) ?? '').replace(/[✓\s]/g, '')
await firstRow.click()
await page.waitForTimeout(200)
const backPressed = await firstRow.getAttribute('aria-pressed')
ok('체크 누르면 확인 ↔ 해제(문구는 늘 확인)', beforePressed !== afterPressed && afterPressed !== backPressed && afterText === '확인', `${beforePressed}→${afterPressed}→${backPressed} / '${afterText}'`)

/* ④ 첨부 3칸 — 빈 상태 */
const box = modal.locator('[data-attach-box="eval"]')
ok('관련 문서 첨부 구역 보임', await box.isVisible())
ok('머리 라벨 「관련 문서 첨부」', /관련 문서 첨부/.test(text))
const slots = await box.locator('[data-attach-slot]').count()
ok('첨부 칸 3개', slots === 3, `${slots}개`)
const slotNames = (await box.locator('[data-attach-slot]').allTextContents()).map((s) => s.replace(/\s+/g, ' ').trim())
ok('칸 이름 계획·결과·보고서', /계획/.test(slotNames[0]) && /결과/.test(slotNames[1]) && /보고서/.test(slotNames[2]), slotNames.map((s) => s.slice(0, 16)).join(' | '))
ok('칸 성격 공문·공문·본 문서', /공문/.test(slotNames[0]) && /공문/.test(slotNames[1]) && /본 문서/.test(slotNames[2]))
ok('빈 칸마다 「파일 첨부」 버튼', (await box.getByRole('button', { name: /파일 첨부/ }).count()) === 3)
ok('빈 칸 안내문(20MB)', /20MB/.test((await box.textContent()) ?? ''))
const inp = modal.locator('input[data-attach-input="plan"]')
ok('전 확장자 허용(accept 없음)', (await inp.getAttribute('accept')) === null)
ok('여러 건 선택(multiple)', (await inp.getAttribute('multiple')) !== null)
ok('총 건수 표시 0건', /총 0건/.test((await box.textContent()) ?? ''))

/* ⑤ 첨부 — 칸마다 한 건씩 */
await modal.locator('input[data-attach-input="plan"]').setInputFiles([PLAN])
await page.waitForTimeout(700)
await modal.locator('input[data-attach-input="result"]').setInputFiles([RESULT])
await page.waitForTimeout(700)
await modal.locator('input[data-attach-input="report"]').setInputFiles([REPORT])
await page.waitForTimeout(800)
const counts = await box.locator('[data-attach-count]').allTextContents()
ok('칸별 건수 1·1·1', counts.map((c) => c.trim()).join('/') === '1건/1건/1건', counts.map((c) => c.trim()).join('/'))
ok('총 3건', /총 3건/.test((await box.textContent()) ?? ''))
const boxText = (await box.textContent()) ?? ''
ok('파일명 표시', /운영위원회 회의록\.hwp/.test(boxText) && /2026_평가자료\.pdf/.test(boxText) && /회의사진\.png/.test(boxText))
ok('확장자 배지 HWP·PDF·PNG', /HWP/.test(boxText) && /PDF/.test(boxText) && /PNG/.test(boxText))
ok('용량 표시(KB)', /KB/.test(boxText), boxText.match(/\d+(\.\d)?KB/)?.[0] ?? '')
ok('내려받기 버튼 3개', (await box.getByRole('button', { name: /내려받기/ }).count()) === 3)
ok('빼기 버튼 3개', (await box.getByRole('button', { name: /빼기/ }).count()) === 3)
ok('파일 붙은 칸에 「파일 추가」', (await box.getByRole('button', { name: /파일 추가/ }).count()) === 3)

/* ⑥ 레이아웃 — 겹침·넘침 */
const lay = await overlapOf(page)
ok('파일 줄 겹침·카드 밖 넘침 없음', lay.rows.every((r) => !r.bad), JSON.stringify(lay.rows))
ok('첨부 칸이 구역 밖으로 넘치지 않음', lay.outside === false)
ok('데스크톱 3열 배치', lay.cards.length === 3 && lay.cards[0].y === lay.cards[1].y && lay.cards[1].y === lay.cards[2].y, lay.cards.map((c) => `${c.slot}:${c.w}×${c.h}@${c.x},${c.y}`).join(' '))
const idb = await page.evaluate(
  () =>
    new Promise((res) => {
      const req = indexedDB.open('careon_files')
      req.onsuccess = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('files')) return res(0)
        const c = db.transaction('files').objectStore('files').count()
        c.onsuccess = () => res(c.result)
        c.onerror = () => res(-1)
      }
      req.onerror = () => res(-1)
    }),
)
ok('IndexedDB(careon_files)에 내용 보관', idb >= 3, `${idb}건`)

/* 메모 줄 — 라벨·안내 확인(화면 아래쪽) */
const memoTh = (await modal.locator('[data-field-row="procMeetMemo"] th').textContent()) ?? ''
ok('메모 라벨 — 개정 절차 (운영위원회 심의) 메모', squeeze(memoTh).includes('개정절차(운영위원회심의)메모'), memoTh.trim())
await modal.locator('[data-field-row="procMeetMemo"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/browser/careon-901-write-bottom.png', fullPage: false })
await modal.locator('[data-attach-box="eval"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(250)

await page.screenshot({ path: '/workspace/downloads/careon-901-write-desktop.png', fullPage: false })

/* 내려받기 — IndexedDB에 둔 내용이 실제로 내려온다 */
const dlPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null)
await box.locator('[data-attach-slot="result"]').getByRole('button', { name: /내려받기/ }).first().click()
const dl = await dlPromise
ok('내려받기 — 파일 내용이 내려온다', !!dl, dl ? dl.suggestedFilename() : '다운로드 이벤트 없음')

/* 20MB 제한 — 넘는 파일은 붙지 않고 안내가 뜼다 */
const big = `${FIX}/21MB.bin`
writeFileSync(big, Buffer.alloc(21 * 1024 * 1024))
await modal.locator('input[data-attach-input="report"]').setInputFiles([big])
await page.waitForTimeout(1200)
ok('20MB 넘는 파일 — 첨부 거부', (await modal.locator('[data-attach-count="report"]').textContent())?.trim() === '1건')
ok('20MB 넘는 파일 — 안내 문구', /20MB가 넘는 파일은 첨부할 수 없습니다/.test(await page.locator('body').innerText()))
rmSync(big, { force: true })

/* 빼기 — 1건 줄고 총 건수 갱신 */
await modal.locator('[data-attach-slot="plan"]').getByRole('button', { name: /빼기/ }).first().click()
await page.waitForTimeout(500)
ok('빼기 — 계획 0건으로', (await modal.locator('[data-attach-count="plan"]').textContent())?.trim() === '0건')
ok('빼기 — 총 2건', /총 2건/.test((await box.textContent()) ?? ''))

/* 저장 — 서류함에 남고 판정에 반영 */
await modal.getByRole('button', { name: /^저장$/ }).click()
await page.waitForTimeout(1200)
ok('저장 후 모달 닫힘', (await page.locator('div.fixed.inset-0.z-50').count()) === 0)

/* ⑦ 다른 지표 — 2번 사업계획서(902)도 체크박스 전용 + 새 첨부 UI */
await openItemWrite(page, '사업계획', 902)
const m2 = page.locator('div.fixed.inset-0.z-50').last()
const b2 = m2.locator('[data-attach-box="eval"]')
const t2 = (await m2.textContent()) || ''
ok('902 — 새 첨부 3칸 있음', (await b2.locator('[data-attach-slot]').count()) === 3)
ok('902 — 「눌러서 확인」 없음', !t2.includes('눌러서 확인'))
const oldRows = await m2.locator('[data-field-row="year"], [data-field-row="field"], [data-field-row="name"], [data-field-row="body"], [data-field-row="budget"], [data-field-row="plan"], [data-field-row="review"]').count()
ok('902 — 옛 입력 칸(연도·분야·세부사업명·내용·예산·일정·전년도) 모두 제거', oldRows === 0, `${oldRows}개 남음`)
ok('902 — 라디오·긴 글 칸 없음', (await m2.locator('input[type="text"], textarea').count()) === 0, `${await m2.locator('input[type="text"], textarea').count()}개`)
const heads2 = (
  await m2
    .locator('[data-check-card] [data-field-row]')
    .evaluateAll((rows) => rows.map((r) => (r.querySelector('td')?.textContent ?? '').trim()))
).filter((t) => /^[①-⑳]$/.test(t))
ok('902 — 확인사항 ①~⑦ 7개', heads2.join('') === '①②③④⑤⑥⑦', heads2.join(' '))
const ck2 = (await m2.locator('[data-field-row] td button[aria-pressed]').allTextContents()).map((s) => s.replace(/[✓\s]/g, ''))
ok(`902 — 체크 버튼 ${ck2.length}개 모두 '확인'`, ck2.length === 7 && ck2.every((s) => s === '확인'), `${ck2.length}개 / ${[...new Set(ck2)].join(',')}`)
ok('902 — ⑦ 운영규정 반영 여부 확인 있음', (await m2.locator('[data-field-row="chkOpRule"]').count()) === 1)
ok('902 — 시드(dem-f902) 7개 모두 확인 상태', (await m2.locator('[data-field-row] button[aria-pressed="true"]').count()) === 7)
const b1 = m2.locator('[data-field-row="chkField1"] button[aria-pressed]').first()
const s1 = await b1.getAttribute('aria-pressed')
await b1.click()
await page.waitForTimeout(200)
const s2 = await b1.getAttribute('aria-pressed')
ok('902 — 체크 누르면 확인 표시(문구 그대로)', s1 !== s2 && ((await b1.textContent()) ?? '').replace(/[✓\s]/g, '') === '확인', `${s1}→${s2}`)
await b1.click()
await page.waitForTimeout(150)
await m2.locator('input[data-attach-input="plan"]').setInputFiles([PLAN])
await page.waitForTimeout(700)
ok('902 — 계획 칸 1건', (await m2.locator('[data-attach-count="plan"]').textContent())?.trim() === '1건')
const lay2 = await overlapOf(page)
ok('902 — 파일 줄 겹침 없음', lay2.rows.every((r) => !r.bad), JSON.stringify(lay2.rows))
ok('902 — 데스크톱 3열', lay2.cards.length === 3 && new Set(lay2.cards.map((c) => c.y)).size === 1)
await page.screenshot({ path: '/workspace/downloads/careon-902-write-desktop.png', fullPage: false })
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

/* ⑧ 3번 운영위원회(공단서식 8) — 체크박스 '확인' 통일 */
await openItemWrite(page, '운영위원회', 8)
const m8 = page.locator('div.fixed.inset-0.z-50').last()
const t8 = (await m8.textContent()) || ''
ok('8번 — 「눌러서 확인」 없음', !t8.includes('눌러서 확인'))
const ck8 = (await m8.locator('[data-field-row] td button[aria-pressed]').allTextContents()).map((s) => s.replace(/[✓\s]/g, ''))
ok(`8번 — 체크 버튼이 있으면 모두 '확인'`, ck8.every((s) => s === '확인'), `${ck8.length}개`)
ok('8번 — 첨부 3칸 있음', (await m8.locator('[data-attach-slot]').count()) === 3)
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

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

const mmodal = mpage.locator('div.fixed.inset-0.z-50').last()
const mbox = mmodal.locator('[data-attach-box="eval"]')
ok('모바일 — 901 모달 열림', await mmodal.isVisible())
const mtext = (await mmodal.textContent()) || ''
ok('모바일 — 작성일·현행판·공람 칸 없음', !mtext.includes('작성일') && !mtext.includes('현행판') && !mtext.includes('공람'))
ok('모바일 — 「눌러서 확인」 없음', !mtext.includes('눌러서 확인'))
ok('모바일 — 개정 절차 메모 칸 있음', (await mmodal.locator('[data-field-row="procMeetMemo"] textarea').count()) === 1)
ok('모바일 — 첨부 구역 보임', await mbox.isVisible())
const mb = await mbox.boundingBox()
ok('모바일 — 첨부 구역 뷰포트 안', !!mb && mb.y < 844, `y=${Math.round(mb?.y ?? -1)}`)

await mmodal.locator('input[data-attach-input="plan"]').setInputFiles([PLAN])
await mpage.waitForTimeout(700)
await mmodal.locator('input[data-attach-input="report"]').setInputFiles([RESULT])
await mpage.waitForTimeout(800)
ok('모바일 — 건수 1·1', (await mmodal.locator('[data-attach-count="plan"]').textContent())?.trim() === '1건')
const mlay = await overlapOf(mpage)
ok('모바일 — 1열 배치(칸이 세로로)', mlay.cards.length === 3 && new Set(mlay.cards.map((c) => c.y)).size === 3, mlay.cards.map((c) => `${c.slot}:${c.w}@y${c.y}`).join(' '))
ok('모바일 — 한 칸이 모달 폭을 다 씀', mlay.cards.every((c) => c.w > 300), mlay.cards.map((c) => c.w).join('/'))
ok('모바일 — 파일 줄 겹침 없음', mlay.rows.every((r) => !r.bad), JSON.stringify(mlay.rows))
/* 2026-12-06 확인 칸은 「번호 · 이름 · [확인]」 한 줄 — 모바일에서도 이름과 단추가 겹치지 않고
 *  단추가 줄 오른쪽 끝에 붙는지 확인한다. */
const mwrap = await mpage.evaluate(`(() => {
  const modal = document.querySelector('div.fixed.inset-0.z-50')
  const row = modal.querySelector('[data-check-card] [data-field-row]')
  const btn = row.querySelector('button[aria-pressed]').getBoundingClientRect()
  const lab = row.querySelector('th span')
  const lr = lab.getBoundingClientRect()
  const rr = row.getBoundingClientRect()
  return { btnLeft: Math.round(btn.left), labRight: Math.round(lr.right), labW: Math.round(lr.width), rowRight: Math.round(rr.right) }
})()`)
ok(
  '모바일 — 이름은 왼쪽, [확인] 단추는 줄 오른쪽(겹치지 않음)',
  mwrap.labRight <= mwrap.btnLeft && mwrap.btnLeft > 200 && mwrap.rowRight <= 391,
  JSON.stringify(mwrap),
)
const ov2 = await overflowOf(mpage)
ok('모바일 모달 가로 넘침 0px', ov2.doc <= 0 && ov2.body <= 0, JSON.stringify(ov2))
await mpage.screenshot({ path: '/workspace/downloads/careon-901-write-mobile.png', fullPage: false })

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log('\n--- RESULT ---')
const fails = out.filter((l) => l.startsWith('FAIL'))
console.log(fails.length ? fails.join('\n') : 'ALL PASS')
console.log(`${out.filter((l) => l.startsWith('PASS')).length} PASS / ${fails.length} FAIL`)
await browser.close()
server.close()
