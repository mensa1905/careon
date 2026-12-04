/* 케어온 — 계약서 본인부담률·비급여(④⑤⑥⑦) 입력 → 6번 본인부담금 자동 계산·명세서 출력 검증
 *  · 데스크톱 1440 + 모바일 390, 로컬 docs/ 빌드
 *  사용: node qa-bill-fees.mjs [--live]
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const LIVE = process.argv.includes('--live')
const PORT = 8188
const ROOT = '/workspace/work/areumdaun-care'
const BASE = LIVE ? 'https://mensa1905.github.io/careon/' : `http://127.0.0.1:${PORT}/careon/`
const OUT = '/workspace/downloads'
const KEY = 'areumdaun-care-v31'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }

const server = LIVE
  ? null
  : createServer(async (req, res) => {
      try {
        const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
        const file = normalize(join(`${ROOT}/docs`, rel))
        const body = await readFile(file)
        res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' })
        res.end(body)
      } catch {
        res.writeHead(404)
        res.end('nf')
      }
    })
if (server) await new Promise((r) => server.listen(PORT, '127.0.0.1', r))

const results = []
const ok = (name, cond, extra = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

async function newPage(viewport, mobile = false) {
  const ctx = await browser.newContext({
    viewport,
    locale: 'ko-KR',
    ...(mobile
      ? {
          isMobile: true,
          hasTouch: true,
          deviceScaleFactor: 2,
          userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
        }
      : {}),
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.addInitScript(() => {
    window.print = () => {}
  })
  return { ctx, page, errors }
}

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  await page.getByLabel('아이디', { exact: true }).fill('staff02')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1200)
}

async function closeDrawers(page) {
  for (let i = 0; i < 3; i += 1) {
    /* 오른쪽 수급자 서랍(모바일·태블릿) — 바깥을 눌러 닫는다 */
    const drawer = page.locator('div.fixed.inset-0.z-50:visible').filter({ hasText: '수급자 선택' }).first()
    if (await drawer.count()) {
      const vp = page.viewportSize() ?? { width: 1440, height: 900 }
      await page.mouse.click(24, Math.round(vp.height / 2))
      await page.waitForTimeout(350)
      continue
    }
    const dim = page.locator('div.fixed.inset-0:visible > div.absolute.inset-0').first()
    if (await dim.count()) {
      await dim.click({ position: { x: 5, y: 200 }, force: true }).catch(() => {})
      await page.waitForTimeout(300)
      continue
    }
    break
  }
}

async function openMenu(page, label) {
  if (!(await page.locator('aside input[placeholder*="메뉴 검색"]:visible').count())) {
    const m = page.locator('button[title="메뉴 열기"]:visible').first()
    if (await m.count()) {
      await m.click()
      await page.waitForTimeout(500)
    }
  }
  const box = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await box.fill(label)
  await page.waitForTimeout(450)
  await page.locator('aside nav button:visible').filter({ hasText: label }).first().click()
  await page.waitForTimeout(900)
  /* 메뉴를 고르면 서랍(모바일)이 닫혀 검색칸이 사라질 수 있다 */
  try {
    if (await box.isVisible()) await box.fill('')
  } catch {
    /* 닫혔으면 그대로 둔다 */
  }
  await page.waitForTimeout(300)
  await closeDrawers(page)
}

async function pickResident(page, name) {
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

const readContract = (page, rid) =>
  page.evaluate(
    ([key, id]) => {
      const s = JSON.parse(localStorage.getItem(key) ?? '{}')
      return { c: s.contracts?.[id], r: s.residents?.find((x) => x.id === id), v: s.v }
    },
    [KEY, rid],
  )

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

/* ═══════════ 1. 데스크톱(1440) — 계약서 입력 → 6번 자동 계산 ═══════════ */
{
  const { ctx, page, errors } = await newPage({ width: 1440, height: 1100 })
  await login(page)

  await openMenu(page, '입소 계약서')
  await pickResident(page, '어2')
  await page.waitForTimeout(500)
  /* 1-1 전체 편철 → 기본정보 수정 → [입소 계약서] 탭 */
  await page.locator('main').getByRole('button', { name: /전체 편철 보기/ }).first().click()
  await page.waitForTimeout(900)
  await page.locator('main').getByRole('button', { name: /기본정보 수정/ }).first().click()
  await page.waitForTimeout(700)
  await page.locator('main button.tab:visible').filter({ hasText: '입소 계약서' }).first().click()
  await page.waitForTimeout(800)
  ok('1-1-1 입소 계약서 화면 열림', (await page.locator('main').innerText()).includes('계약 정보'))

  const card = page.locator('main div.card').filter({ hasText: '비용 산정 — 본인부담률·비급여' }).last()
  ok('비용 산정 카드 표시', (await card.count()) > 0)
  const cardText = await card.innerText()
  ok('명세서 항목 ④~⑧ 라벨', ['식사재료비', '상급침실 이용에 따른 추가비용', '이·미용비', '간식비', '기타 비급여'].every((t) => cardText.includes(t)), '')
  ok('조회 모드 — 합계 ⑩ 표시', cardText.includes('본인부담총액'))

  /* 수정 모드 */
  await page.locator('main').getByRole('button', { name: /^수정$/ }).first().click()
  await page.waitForTimeout(600)
  const meal = page.getByLabel('식사재료비', { exact: true })
  const snack = page.getByLabel('간식비', { exact: true })
  const room = page.getByLabel('상급침실료', { exact: true })
  const beauty = page.getByLabel('이·미용비', { exact: true })
  const other = page.getByLabel('기타 비급여', { exact: true })
  ok('비급여 입력칸 5종 표시', (await meal.count()) === 1 && (await snack.count()) === 1 && (await room.count()) === 1 && (await beauty.count()) === 1 && (await other.count()) === 1)
  ok('시드 — 식사재료비 1일 4,500원', (await meal.inputValue()) === '4500', await meal.inputValue())
  ok('시드 — 간식비 1일 1,000원', (await snack.inputValue()) === '1000', await snack.inputValue())
  ok('시드 — 어2 상급침실(2인실) 150,000원', (await room.inputValue()) === '150000', await room.inputValue())
  ok('시드 — 이·미용비 8,000원', (await beauty.inputValue()) === '8000', await beauty.inputValue())
  ok('시드 — 기타(준와상) 15,000원', (await other.inputValue()) === '15000', await other.inputValue())

  /* 12% 감경 + 식대 4,800 + 간식 1,200 으로 고친다 */
  await page.locator('main').getByRole('button', { name: '감경 12%' }).first().click()
  await page.waitForTimeout(200)
  await meal.fill('4800')
  await snack.fill('1200')
  await page.waitForTimeout(600)
  const editText = await card.innerText()
  const expectExtra = 150000 + 4800 * 30 + 1200 * 30 + 8000 + 15000
  const expectCopay = Math.round((80520 * 30 * 12) / 100)
  ok('실시간 비급여 ⑧ 합계', editText.includes(won(expectExtra)), `기대 ${won(expectExtra)}`)
  ok('실시간 ⑩ 본인부담총액', editText.includes(won(expectCopay + expectExtra)), `기대 ${won(expectCopay + expectExtra)}`)

  await card.screenshot({ path: `${OUT}/careon-contract-fees.png` })
  /* 카드 한 장 (화면 전체가 아니라 비용 산정 카드만) */
  await card.screenshot({ path: `${OUT}/careon-contract-fees.png` })
  await page.screenshot({ path: `${OUT}/careon-contract-fees-context.png` })

  await page.locator('main').getByRole('button', { name: /^저장$/ }).first().click()
  await page.waitForTimeout(900)

  /* 계약서 인쇄(출력)에 비급여 세부가 나오는지 */
  await page.locator('main').getByRole('button', { name: /^출력$/ }).first().click()
  await page.waitForTimeout(700)
  const cdoc = await page.evaluate(() => document.querySelector('.print-layer')?.textContent ?? '')
  ok('계약서 인쇄 — 본인부담률', cdoc.includes('감경 12%'), '')
  ok('계약서 인쇄 — 비급여 ④⑤⑥⑦', cdoc.includes('④ 식사재료비') && cdoc.includes('⑤ 상급침실료') && cdoc.includes('⑥ 이·미용비') && cdoc.includes('⑦ 간식비'), '')

  const saved = await readContract(page, '어2')
  ok('저장 — copayRate 12', String(saved.c?.copayRate) === '12', String(saved.c?.copayRate))
  ok('저장 — 식사재료비/간식비', saved.c?.mealFee === '4800' && saved.c?.snackFee === '1200', `${saved.c?.mealFee}/${saved.c?.snackFee}`)
  ok('저장 — ⑧ 비급여 계 자동 합계', Number(saved.c?.extraFee) === expectExtra, `${saved.c?.extraFee} (기대 ${expectExtra})`)
  ok('저장 — 수급자 정보 본인부담률 동기화', Number(saved.r?.copayRate) === 12, String(saved.r?.copayRate))
  ok('저장본 v31', saved.v === 31, String(saved.v))

  /* 6번 본인부담금 청구관리 */
  await openMenu(page, '본인부담금 청구관리')
  await page.waitForTimeout(700)
  const row = page.locator('table.grid-table tbody tr').filter({ hasText: '어2' }).first()
  ok('6번 — 어2 청구 줄 있음', (await row.count()) > 0)
  const rowText = await row.innerText()
  ok('6번 — 급여 ① 본인부담', rowText.includes(won(expectCopay)), `기대 ${won(expectCopay)}`)
  ok('6번 — 비급여 ⑧', rowText.includes(won(expectExtra)), `기대 ${won(expectExtra)}`)
  ok('6번 — 청구액 ⑩ = ①+⑧', rowText.includes(won(expectCopay + expectExtra)), `기대 ${won(expectCopay + expectExtra)}`)

  /* 청구서 발행 — 새로 발행하는 청구서가 현재 계약 값으로 고정되는지 */
  await row.getByRole('button', { name: '청구 발행' }).click()
  await page.waitForTimeout(800)
  const issuedRow = page.locator('table.grid-table tbody tr').filter({ hasText: '어2' }).first()
  const issuedText = await issuedRow.innerText()
  ok('청구 발행 — 상태 청구 완료', issuedText.includes('청구 완료'), '')
  ok('청구 발행 — 금액 고정', issuedText.includes(won(expectCopay + expectExtra)), '')
  const ledger = await page.evaluate(([key, rid]) => {
    const s = JSON.parse(localStorage.getItem(key) ?? '{}')
    const month = new Date().toISOString().slice(0, 7)
    return s.billing?.[`${month}|${rid}`]
  }, [KEY, '어2'])
  ok('원장 — 발행 금액 = 642,872', Number(ledger?.amount) === expectCopay + expectExtra, `${ledger?.amount}`)

  /* 산출 내역 */
  await page.locator('main table.grid-table').first().scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/careon-billing-auto.png` })
  await row.getByRole('button', { name: '내역' }).click()
  await page.waitForTimeout(700)
  const modal = page.locator('div.fixed.inset-0.z-50', { hasText: '본인부담금 산출 내역' }).first()
  const modalText = await modal.innerText()
  ok('내역 — 급여 ①·②', modalText.includes('① 본인부담금') && modalText.includes('② 공단부담금'))
  ok('내역 — 비급여 ④~⑦', ['④', '⑤', '⑥', '⑦'].every((n) => modalText.includes(n)) && modalText.includes('식사재료비') && modalText.includes('이·미용비'))
  ok('내역 — ⑩ 총액', modalText.includes(won(expectCopay + expectExtra)))
  ok('내역 — 계약서 수정 버튼', (await modal.getByRole('button', { name: /계약서 수정/ }).count()) === 1)
  await page.locator('.animate-pop').first().screenshot({ path: `${OUT}/careon-billing-detail.png` })

  /* 명세서 출력 — 별지 제24호서식 */
  /* 명세서 — 모달을 닫고 인쇄 레이어만 보이게 해서 한 장으로 찍는다 */
  await modal.getByRole('button', { name: /명세서 출력/ }).click()
  await page.waitForTimeout(700)
  const layer = await page.evaluate(() => document.querySelector('.print-layer')?.textContent ?? '')
  ok('명세서 — 서식명', layer.includes('장기요양급여비용 명세서') && layer.includes('별지 제24호서식'))
  ok('명세서 — ① 본인부담금·② 공단부담금·③ 급여 계', layer.includes('본인부담금①') && layer.includes('공단부담금②') && layer.includes('급여 계③'))
  ok('명세서 — ④ 식사재료비·⑤ 상급·⑥ 이·미용·⑦ 기타', layer.includes('식사재료비④') && layer.includes('상급침실 이용에 따른 추가비용⑤') && layer.includes('이·미용비⑥') && layer.includes('기타⑦'))
  ok('명세서 — ⑧ 비급여 계', layer.includes('비급여 계⑧'))
  ok('명세서 — ⑨ 총액·⑩ 본인부담총액·⑪·⑫', layer.includes('총액(급여+비급여) ⑨') && layer.includes('본인부담총액 ⑩') && layer.includes('이미 납부한 금액⑪') && layer.includes('수납금액 ⑫'))
  ok('명세서 — ⑨ = ③+⑧ (급여 계 + 비급여 계)', layer.includes(won(80520 * 30 + expectExtra)), `기대 ${won(80520 * 30 + expectExtra)}`)
  ok('명세서 — ⑩ = ①+⑧', layer.includes(won(expectCopay + expectExtra)), `기대 ${won(expectCopay + expectExtra)}`)
  ok('명세서 — 현금영수증·카드란', layer.includes('신분확인번호') && layer.includes('현금승인번호') && layer.includes('신용카드'))
  ok('명세서 — 금액 반영', layer.includes(won(expectCopay)) && layer.includes(won(expectExtra)))
  await modal.getByRole('button', { name: /^닫기$/ }).click()
  await page.waitForTimeout(400)
  await page.setViewportSize({ width: 960, height: 1240 })
  await page.addStyleTag({
    content:
      '.print-layer{display:block !important;position:fixed !important;left:0;top:0;right:0;bottom:0;overflow:auto;background:#fff;z-index:9999;padding:16px}\n' +
      '.print-layer .print-page{box-shadow:0 0 0 1px #ddd}',
  })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/careon-fee-statement.png` })
  await page.setViewportSize({ width: 1440, height: 1100 })

  /* 새로고침 후 유지 */
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  const after = await readContract(page, '어2')
  ok('새로고침 후 유지 — ⑧ 합계', Number(after.c?.extraFee) === expectExtra, `${after.c?.extraFee}`)
  ok('새로고침 후 유지 — 본인부담률', Number(after.c?.copayRate) === 12)

  ok('데스크톱 가로 넘침 없음', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  ok('데스크톱 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

/* ═══════════ 2. 모바일(390) — 계약서 입력칸·6번 카드 ═══════════ */
{
  const { ctx, page, errors } = await newPage({ width: 390, height: 844 }, true)
  await login(page)
  await openMenu(page, '입소 계약서')
  await pickResident(page, '어1')
  await page.waitForTimeout(600)
  await page.locator('main').getByRole('button', { name: /전체 편철 보기/ }).first().click()
  await page.waitForTimeout(900)
  await page.locator('main').getByRole('button', { name: /기본정보 수정/ }).first().click()
  await page.waitForTimeout(700)
  await page.locator('main button.tab:visible').filter({ hasText: '입소 계약서' }).first().click()
  await page.waitForTimeout(800)
  const card = page.locator('main div.card').filter({ hasText: '비용 산정 — 본인부담률·비급여' }).last()
  ok('[모바일] 비용 산정 카드', (await card.count()) > 0)
  const t = await card.innerText()
  ok('[모바일] 항목 라벨', ['식사재료비', '상급침실 이용에 따른 추가비용', '간식비', '본인부담총액'].every((x) => t.includes(x)))
  ok('[모바일] 계약서 가로 넘침 없음', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  await page.locator('main div.card').filter({ hasText: '비용 산정 — 본인부담률·비급여' }).last().scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await page.locator('main div.card').filter({ hasText: '비용 산정 — 본인부담률·비급여' }).last().screenshot({ path: `${OUT}/careon-contract-fees-mobile.png` })

  await openMenu(page, '본인부담금 청구관리')
  await page.waitForTimeout(700)
  const body = await page.locator('main').innerText()
  ok('[모바일] 6번 — 비급여 산출 요약', body.includes('비급여 ⑧') && body.includes('급여 본인부담 ①'))
  ok('[모바일] 6번 가로 넘침 없음', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  await page.screenshot({ path: `${OUT}/careon-billing-auto-mobile.png` })
  ok('[모바일] 콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

await browser.close()
if (server) server.close()

const fails = results.filter((r) => r.startsWith('FAIL'))
console.log(`\n== ${results.length - fails.length}/${results.length} PASS ==`)
if (fails.length) {
  console.log(fails.join('\n'))
  process.exitCode = 1
}
