/**
 * 교차검증 알림 · 모바일 전용 서명 — 라이브/로컬 검증
 * 실행:
 *   node qa-cross-sign.mjs                 (로컬 docs/ 빌드)
 *   BASE=https://mensa1905.github.io/areumdaun-care/ node qa-cross-sign.mjs   (라이브)
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import fs from 'node:fs'

const LIVE = process.env.BASE
const OUT = '/workspace/work/areumdaun-care/screenshots/cross-sign'
fs.mkdirSync(OUT, { recursive: true })
const PORT = 8143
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

async function newPage(viewport, mobile) {
  const ctx = await browser.newContext({ viewport, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: mobile ? 2 : 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto(BASE)
  await page.waitForTimeout(700)
  if (await page.getByLabel('휴대폰 번호').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(1000)
  }
  return { page, ctx, errors }
}

const closeDrawers = async (page) => {
  /* 수급자 서랍은 항목을 눌러도 닫히지 않는다 — 머리줄 X로 닫는다 */
  const panel = page.locator('div.fixed.inset-0.z-50.lg\\:hidden')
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
  await page.waitForTimeout(800)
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
  await page.waitForTimeout(600)
  await closeDrawers(page)
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

/* ═══════════════ 1. 데스크톱(1440) — 교차점검 알림 ═══════════════ */
{
  const { page, ctx, errors } = await newPage({ width: 1440, height: 1100 }, false)

  const center = page.locator('[data-cross-center]').first()
  const homeCount = Number(await center.getAttribute('data-cross-count'))
  ok('홈 알림센터 — 서식 교차점검 블록', (await center.count()) === 1)
  ok('홈 알림센터 — 불일치 건수 표시', homeCount >= 1, `${homeCount}건`)
  ok('홈 알림센터 — 오늘 건수', (await center.innerText()).includes('오늘'), (await center.innerText()).replace(/\n/g, ' ').slice(0, 90))
  await page.screenshot({ path: `${OUT}/${tag}-desktop-home.png` })

  /* 알림센터 행을 누르면 그 어르신의 3-1로 이동 */
  await center.getByRole('button').filter({ hasText: '어1' }).first().click()
  await page.waitForTimeout(900)
  const title = (await page.getByRole('heading', { level: 1 }).first().innerText()).trim()
  ok('알림센터 클릭 → 해당 화면 이동', title.includes('간호급여 제공기록'), title)

  const banner = page.locator('[data-cross="banner"]').first()
  const bannerCount = Number(await banner.getAttribute('data-cross-count'))
  ok('3-1 상단 교차점검 배너', (await banner.count()) === 1 && bannerCount === 1, `${bannerCount}건`)
  ok('3-1 배너 — 어르신·날짜·항목 표시', /어1/.test(await banner.innerText()) && /욕창/.test(await banner.innerText()), '')
  await banner.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/${tag}-desktop-31-banner.png` })

  /* 3-2 연동 표시 */
  const wl = page.locator('[data-wound-link]').first()
  ok('3-1 욕창 연동 띠 — 3-2 단계 표시', (await wl.innerText()).includes('2단계'), (await wl.innerText()).replace(/\n/g, ' '))

  /* 바로잡기 — 3-2에서 보기 */
  await banner.getByRole('button', { name: '3-2에서 보기' }).first().click()
  await page.waitForTimeout(800)
  ok('3-2 이동', (await page.getByRole('heading', { level: 1 }).first().innerText()).includes('욕창예방 관리'))
  const l31 = page.locator('[data-31-link]').first()
  ok('3-2 — 3-1 연동 띠 표시', (await l31.innerText()).includes('욕창 여부') && (await l31.innerText()).includes('체위변경'), (await l31.innerText()).replace(/\n/g, ' ').slice(0, 80))
  await page.screenshot({ path: `${OUT}/${tag}-desktop-32-link.png` })

  /* 3-1로 돌아와 양쪽을 맞춘다 — 욕창 여부를 '유'로 */
  await openMenu(page, '3-1')
  await page.waitForTimeout(500)
  ok('3-1 재진입 — 배너 유지', Number(await page.locator('[data-cross="banner"]').first().getAttribute('data-cross-count')) === 1)
  for (const d of ['11.30', '12.01']) {
    const b = page.getByRole('radio', { name: `욕창 여부 ${d} 유` }).first()
    if (await b.count()) {
      await b.click()
      await page.waitForTimeout(250)
    }
  }
  await page.getByRole('button', { name: /^저장$/ }).first().click()
  await page.waitForTimeout(700)
  const after = Number(await page.locator('[data-cross="banner"]').first().getAttribute('data-cross-count'))
  ok('3-1 욕창 유로 맞추면 불일치 0', after === 0, `${after}건`)
  await page.screenshot({ path: `${OUT}/${tag}-desktop-31-fixed.png` })

  await page.reload()
  await page.waitForTimeout(1400)
  if (await page.getByLabel('휴대폰 번호').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(1000)
  }
  await openMenu(page, '3-1')
  await page.waitForTimeout(500)
  ok('새로고침 후에도 불일치 0', Number(await page.locator('[data-cross="banner"]').first().getAttribute('data-cross-count')) === 0)

  /* PC 서명 — 패드 대신 모바일 전용 안내 + QR */
  await page.getByRole('button', { name: '서명하기' }).first().click()
  await page.waitForTimeout(600)
  const desk = page.locator('[data-sign-mode="desktop"]').first()
  ok('PC 서명 → 모바일 전용 안내', (await desk.count()) === 1 && (await desk.innerText()).includes('전자서명은 본인 휴대폰(모바일)에서만 가능합니다'))
  ok('PC 서명 → 서명 패드 없음', (await page.locator('canvas[data-sign-pad]').count()) === 0)
  ok('PC 서명 → QR코드 표시', (await page.locator('[data-sign-mode="desktop"] svg').count()) > 0)
  const qrText = await page.locator('[data-sign-mode="desktop"]').innerText()
  ok('PC QR 링크가 이 문서(#doc/nurse/nurse)', qrText.includes('#doc/nurse/nurse/'), '')
  await page.screenshot({ path: `${OUT}/${tag}-desktop-sign-qr.png` })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)

  ok('데스크톱 가로 넘침 0', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  ok('데스크톱 콘솔 오류 0', errors.length === 0, errors.slice(0, 2).join(' / '))
  await ctx.close()
}

/* ═══════════════ 2. 데스크톱 — 3-1 욕창 '유' → 3-2 연동(등록하면 해소) ═══════════════ */
{
  const { page, ctx, errors } = await newPage({ width: 1440, height: 1100 }, false)
  await openMenu(page, '3-1')
  await pickResident(page, '어2')
  ok('어2 3-1 — 시작 불일치 0', Number(await page.locator('[data-cross="banner"]').first().getAttribute('data-cross-count')) === 0)

  await page.getByRole('radio', { name: '욕창 여부 12.01 유' }).first().click()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: /^저장$/ }).first().click()
  await page.waitForTimeout(700)
  const b = page.locator('[data-cross="banner"]').first()
  const n = Number(await b.getAttribute('data-cross-count'))
  ok('3-1 욕창 유 → 교차점검 경고', n === 1 && (await b.innerText()).includes('발생 부위·단계가 비어'), `${n}건`)
  await page.screenshot({ path: `${OUT}/${tag}-desktop-31-yoo-alert.png` })

  /* 2-1에도 욕창 상태가 보이는지 */
  await openMenu(page, '2-1')
  await pickResident(page, '어2')
  await page.waitForTimeout(400)
  const careText = await page.locator('main').innerText()
  ok('2-1 머리 — 욕창 유 표시', /욕창\s*유/.test(careText), careText.split('\n').find((l) => l.includes('욕창')) ?? '')
  await page.screenshot({ path: `${OUT}/${tag}-desktop-21-wound-badge.png` })

  /* 3-2에서 단계 등록 → 경고 해소 */
  await openMenu(page, '3-2')
  await pickResident(page, '어2')
  const l31 = page.locator('[data-31-link]').first()
  ok('3-2 — 3-1 욕창 유 등록 안내', (await l31.innerText()).includes('부위·단계를 등록'), (await l31.innerText()).replace(/\n/g, ' ').slice(0, 80))
  await page.getByRole('button', { name: '수정' }).first().click()
  await page.waitForTimeout(400)
  await page.getByRole('radiogroup', { name: '욕창 단계' }).getByRole('radio', { name: '1단' }).click()
  await page.waitForTimeout(250)
  await page.getByRole('button', { name: '수정 끝내기' }).first().click()
  await page.waitForTimeout(600)
  await openMenu(page, '3-1')
  await pickResident(page, '어2')
  const n2 = Number(await page.locator('[data-cross="banner"]').first().getAttribute('data-cross-count'))
  ok('3-2에 단계 등록하면 경고 해소', n2 === 0, `${n2}건`)
  ok('3-1 욕창 연동 띠 — 등록 단계 표시', (await page.locator('[data-wound-link]').first().innerText()).includes('1단계'), (await page.locator('[data-wound-link]').first().innerText()).replace(/\n/g, ' '))
  await page.screenshot({ path: `${OUT}/${tag}-desktop-32-registered.png` })
  ok('3-2 연동 콘솔 오류 0', errors.length === 0, errors.slice(0, 2).join(' / '))
  await ctx.close()
}

/* ═══════════════ 3. 모바일(390) — 휴대폰 손가락 서명 ═══════════════ */
{
  const { page, ctx, errors } = await newPage({ width: 390, height: 844 }, true)
  await openMenu(page, '3-1')
  const banner = page.locator('[data-cross="banner"]').first()
  ok('모바일 3-1 — 교차점검 배너 표시', (await banner.count()) === 1)
  ok('모바일 홈→3-1 가로 넘침 0', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  await page.screenshot({ path: `${OUT}/${tag}-mobile-31.png` })

  await page.getByRole('button', { name: '서명하기' }).first().click()
  await page.waitForTimeout(600)
  const mob = page.locator('[data-sign-mode="mobile"]').first()
  ok('모바일 서명 → 손가락 패드', (await mob.count()) === 1)
  ok('모바일 서명 → [지우기] 버튼', (await page.getByRole('button', { name: '지우기' }).count()) > 0)
  const canvas = page.locator('canvas[data-sign-pad]').first()
  ok('모바일 서명 → 캔버스', (await canvas.count()) === 1)
  await page.screenshot({ path: `${OUT}/${tag}-mobile-sign-pad.png` })

  /* 손가락으로 그리기(포인터 이벤트) */
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + 30, box.y + box.height * 0.62)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(box.x + 30 + i * (box.width - 70) / 12, box.y + box.height * (0.55 - 0.22 * Math.sin(i / 2)))
  }
  await page.mouse.up()
  await page.waitForTimeout(250)
  await page.getByRole('button', { name: '서명 완료' }).first().click()
  await page.waitForTimeout(800)
  const img = page.locator('[data-doc-approval] img').first()
  ok('서명 완료 → 결재란에 서명 이미지', (await img.count()) === 1)
  const store1 = await page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v20')).docSigns)
  const entry = Object.values(store1)[0]
  ok('백데이터 — 서명 일시·서명자·기기(모바일 터치)', !!entry && /모바일 터치/.test(entry.device) && !!entry.signedAt && !!entry.name, entry ? `${entry.name} · ${entry.device}` : '없음')
  await page.screenshot({ path: `${OUT}/${tag}-mobile-sign-done.png` })

  await page.reload()
  await page.waitForTimeout(1500)
  if (await page.getByLabel('휴대폰 번호').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(1000)
  }
  await openMenu(page, '3-1')
  await page.waitForTimeout(500)
  ok('새로고침 후에도 결재란 서명 유지', (await page.locator('[data-doc-approval] img').count()) >= 1)
  await page.screenshot({ path: `${OUT}/${tag}-mobile-sign-kept.png` })
  ok('모바일 가로 넘침 0', (await overflow(page)) <= 0, `${await overflow(page)}px`)
  ok('모바일 콘솔 오류 0', errors.length === 0, errors.slice(0, 2).join(' / '))
  await ctx.close()
}

/* ═══════════════ 4. 보호자 서명 — PC는 막고 휴대폰만 ═══════════════ */
{
  const { page, ctx } = await newPage({ width: 1440, height: 1100 }, false)
  const code = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('areumdaun-care-v20'))
    if (!s.signRequests?.length) {
      s.signRequests = [
        {
          id: 'srx1',
          code: '654321',
          rid: '어2',
          docType: 'contract',
          docTitle: '입소 계약서·표준약관 동의',
          guardianId: '보2',
          guardianName: '보2',
          relation: '아들',
          phone: '010-0000-0012',
          status: 'sent',
          channel: '알림톡',
          sentAt: new Date().toISOString(),
          expiresAt: new Date().toISOString(),
          snapshot: '문서: 입소 계약서 및 표준약관 동의',
          log: [],
        },
      ]
      localStorage.setItem('areumdaun-care-v20', JSON.stringify(s))
    }
    return s.signRequests?.[0]?.code ?? '654321'
  })
  await page.goto(`${BASE}#sign/${code}`)
  await page.reload()
  await page.waitForTimeout(1400)
  ok('보호자 서명(PC) — 휴대폰 전용 안내', (await page.locator('[data-sign-mode="desktop"]').count()) === 1)
  ok('보호자 서명(PC) — 패드 없음', (await page.locator('canvas[data-sign-pad]').count()) === 0)
  await page.screenshot({ path: `${OUT}/${tag}-desktop-guardian-gate.png` })
  await ctx.close()

  const m = await newPage({ width: 390, height: 844 }, true)
  await m.page.evaluate((c) => {
    const st = JSON.parse(localStorage.getItem('areumdaun-care-v20'))
    st.signRequests = [
      {
        id: 'srx1',
        code: c,
        rid: '어2',
        docType: 'contract',
        docTitle: '입소 계약서·표준약관 동의',
        guardianId: '보2',
        guardianName: '보2',
        relation: '아들',
        phone: '010-0000-0012',
        status: 'sent',
        channel: '알림톡',
        sentAt: new Date().toISOString(),
        expiresAt: new Date().toISOString(),
        snapshot: '문서: 입소 계약서 및 표준약관 동의',
        log: [],
      },
    ]
    localStorage.setItem('areumdaun-care-v20', JSON.stringify(st))
  }, code)
  await m.page.goto(`${BASE}#sign/${code}`)
  await m.page.reload()
  await m.page.waitForTimeout(1400)
  ok('보호자 서명(모바일) — 패드 열림', (await m.page.locator('canvas[data-sign-pad]').count()) === 1)
  await m.page.screenshot({ path: `${OUT}/${tag}-mobile-guardian-pad.png` })
  await m.ctx.close()
}

/* ═══════════════ 5. PC QR → 휴대폰 링크로 들어와 바로 서명 창 ═══════════════ */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  const link = `${BASE}#doc/nurse/nurse/head/${encodeURIComponent('어3|2026-11-30')}`
  await page.goto(link)
  await page.waitForTimeout(900)
  if (await page.getByLabel('휴대폰 번호').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(1500)
  }
  const h1 = (await page.getByRole('heading', { level: 1 }).first().innerText()).trim()
  ok('QR 링크 — 그 문서 화면으로 이동', h1.includes('간호급여 제공기록'), h1)
  ok('QR 링크 — 서명 창 자동 열림', (await page.locator('[data-sign-mode="mobile"]').count()) === 1)
  const scopeAttr = await page.locator('[data-doc-approval]').first().getAttribute('data-sign-scope')
  ok('QR 링크 — 그 어르신(어3)의 결재란', (scopeAttr ?? '').startsWith('어3'), scopeAttr ?? '')
  await page.screenshot({ path: `${OUT}/${tag}-mobile-qr-arrive.png` })
  await ctx.close()
}

console.log(`\n=== ${pass} / ${pass + fail} 통과 (${tag}) ===`)
await browser.close()
if (server) server.kill()
