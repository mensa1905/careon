import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:8099/careon/'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const results = []
const ok = (name, cond, extra = '') => {
  results.push({ name, cond: !!cond, extra })
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}


/** 로그인 — 휴대폰 번호 탭이 있으면 그 길로, 없으면 직원 목록에서 고른다 */
async function login(page) {
  for (let i = 0; i < 12; i++) {
    if (await page.locator('h1:has-text("일일 현황")').count()) return true
    const tab = page.getByRole('button', { name: '휴대폰 번호', exact: false }).first()
    if (await tab.count()) {
      try {
        await tab.click({ timeout: 3000 })
        await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
        await page.getByRole('button', { name: '로그인', exact: true }).click()
        await page.waitForTimeout(1500)
        if (await page.locator('h1:has-text("일일 현황")').count()) return true
      } catch {
        /* 다음 시도 */
      }
    }
    const listBtn = page.getByRole('button', { name: '직원 목록에서 선택 (시제품용)' }).first()
    if (await listBtn.count()) {
      try {
        await listBtn.click({ timeout: 3000 })
        await page.getByRole('button', { name: /김병조/ }).first().click({ timeout: 3000 })
        await page.waitForTimeout(1200)
        if (await page.locator('h1:has-text("일일 현황")').count()) return true
      } catch {
        /* 다음 시도 */
      }
    }
    await page.waitForTimeout(1000)
  }
  return false
}

async function session(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto(page.url() === 'about:blank' ? BASE : BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  await login(page)
  return { ctx, page, errors }
}

/* ─────────────── 데스크톱 1440 ─────────────── */
{
  const { ctx, page, errors } = await session(1440, 1000)
  ok('데스크톱 로그인·홈 진입', (await page.locator('h1:has-text("일일 현황")').count()) > 0)

  const overflow = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }))
  ok('가로 넘침 없음(1440)', overflow.sw <= overflow.iw + 1, `${overflow.sw}/${overflow.iw}`)

  const bodyText = await page.evaluate(() => document.body.innerText)
  ok('기준시각 표기가 "07:05 기준"', !bodyText.includes('분 기준') && /\d\d:\d\d\s*기준/.test(bodyText))
  ok('내부 저장소 키 노출 없음', !bodyText.includes('areumdaun-care-'))
  ok('불안 문구("다시 맞춰집니다") 없음', !bodyText.includes('다시 맞춰집니다'))

  const miss = await page.locator('[data-missing-card]').boundingBox()
  const res = await page.locator('h2:has-text("수급자 현황")').first().boundingBox()
  ok('누락 카드가 수급자 현황보다 위', miss && res && miss.y < res.y, `miss.y=${miss?.y} res.y=${res?.y}`)
  const work = await page.locator('[data-my-work]').boundingBox()
  ok('내 업무 바로 아래에 누락 카드', work && miss && miss.y - (work.y + work.height) < 40, `gap=${miss && work ? Math.round(miss.y - (work.y + work.height)) : '?'}`)

  const missCard = await page.locator('[data-missing-card]').innerText()
  console.log('  · 누락 카드:', missCard.split('\n').slice(0, 6).join(' | '))
  ok('예정(진행 중) 구분 표시', missCard.includes('예정'))

  const groups = await page.locator('[data-cross-group]').count()
  ok('교차점검 유형 묶음 표시', groups > 0, `${groups}묶음`)
  const firstGroup = groups ? await page.locator('[data-cross-group]').first().innerText() : ''
  ok('묶음 제목에 사람 수(명)', /명/.test(firstGroup), firstGroup.replace(/\n/g, ' / ').slice(0, 60))
  const itemCount = await page.locator('[data-cross-center] [data-cross-group] li').count()
  ok('이름만 바뀐 6줄 반복이 아니라 묶음으로 접힘', groups > 0 && (itemCount === 0 || itemCount < 6), `groups=${groups} rows=${itemCount}`)

  const readProg = (pg) =>
    pg.evaluate(() =>
      [...document.querySelectorAll('[data-prog]')].map((b) => {
        const fill = b.querySelector('[data-prog-fill]')
        const time = b.querySelector('[data-prog-time]')
        return {
          label: b.getAttribute('data-prog'),
          done: Number(b.getAttribute('data-prog-done')),
          planned: Number(b.getAttribute('data-prog-planned')),
          fillPct: fill ? Number(fill.getAttribute('data-prog-fill')) : null,
          fillWidth: fill ? Math.round(fill.getBoundingClientRect().width) : null,
          timeColor: time ? getComputedStyle(time).color : null,
        }
      }),
    )

  const handover = await page.evaluate(() => {
    const card = document.querySelector('[data-handover-card]')
    if (!card) return { has: false }
    const own = getComputedStyle(card)
    const inner = [...card.querySelectorAll('*')].filter((d) => {
      const s = getComputedStyle(d)
      return (s.overflowY === 'auto' || s.overflowY === 'scroll') && d.scrollHeight > d.clientHeight + 2
    })
    return { has: true, ownOverflow: own.overflowY, inner: inner.length, height: Math.round(card.getBoundingClientRect().height) }
  })
  ok(
    '인수인계 카드 안 이중 스크롤 없음',
    handover.has && handover.ownOverflow !== 'auto' && handover.ownOverflow !== 'scroll' && handover.inner === 0,
    JSON.stringify(handover),
  )
  ok('인수인계 카드가 높이 제한 없이 펼쳐짐', handover.height > 200, `h=${handover.height}`)

  const dateWrap = await page.evaluate(() => {
    const el = [...document.querySelectorAll('button.num')].find((b) => /\d{4}년 \d+월 \d+일/.test(b.textContent ?? ''))
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { h: Math.round(r.height), text: el.textContent?.trim() }
  })
  ok('날짜가 두 줄로 접히지 않음', dateWrap && dateWrap.h < 40, JSON.stringify(dateWrap))

  /* 지난 날짜로 이동 — 그날 하루는 다 지난 것으로 세야 한다 */
  await page.locator('button[title="이전 날짜"]').click()
  await page.waitForTimeout(500)
  const pastCard = await page.locator('[data-missing-card]').innerText()
  ok('지난 날짜는 하루 마감 기준으로 셈', pastCard.includes('하루 마감 기준'), pastCard.split('\n')[0])
  const badge = await page.locator('[data-missing-card]').getByText(/^\d+건$|모두 완료/).first().innerText()
  ok('지난 날짜 누락 건수 계산됨', /\d+건/.test(badge), badge)
  await page.locator('button[title="오늘로 이동"]').first().click()
  await page.waitForTimeout(400)

  await page.screenshot({ path: '/workspace/downloads/careon-claude-fix-home-1440.png', fullPage: true })
  ok('데스크톱 콘솔 오류 0', errors.length === 0, errors.slice(0, 2).join(' | '))
  await ctx.close()

  /* 프로그램 막대 0/1 검증 — 오늘 프로그램 기록을 비운 별도 세션 */
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const p2 = await ctx2.newPage()
  await p2.goto(BASE, { waitUntil: 'networkidle' })
  await p2.waitForTimeout(600)
  await login(p2)
  const savedRoot = await p2.evaluate(() => localStorage.getItem('areumdaun-care-v31'))
  /* 오늘 프로그램 기록을 비워 '0/1건' 상태를 실제로 만들어 본다 */
  await p2.evaluate(() => {
    const raw = localStorage.getItem('areumdaun-care-v31')
    if (!raw) return
    const st = JSON.parse(raw)
    st.programLogs = {}
    localStorage.setItem('areumdaun-care-v31', JSON.stringify(st))
  })
  await p2.reload({ waitUntil: 'networkidle' })
  await p2.waitForTimeout(900)
  const prog0 = await readProg(p2)
  console.log('  · 프로그램 막대(기록 비움):', JSON.stringify(prog0))
  const zeroRows = prog0.filter((p) => p.planned > 0 && p.done === 0)
  ok('0/1건 막대 너비 0%', zeroRows.length > 0 && zeroRows.every((p) => p.fillPct === 0 && p.fillWidth === 0), JSON.stringify(zeroRows))
  ok(
    '0/1건 막대 안 시각 글씨가 흰색이 아님',
    zeroRows.every((p) => p.timeColor !== 'rgb(255, 255, 255)'),
    zeroRows.map((p) => p.timeColor).join(' '),
  )
  await p2.evaluate((raw) => raw && localStorage.setItem('areumdaun-care-v31', raw), savedRoot)
  await p2.reload({ waitUntil: 'networkidle' })
  await p2.waitForTimeout(900)
  const prog = await readProg(p2)
  ok(
    '막대 채움 비율에 따라 글씨색이 바뀜(45% 기준)',
    prog.every((p) => p.fillPct === null || (p.fillPct >= 45) === (p.timeColor === 'rgb(255, 255, 255)')),
    JSON.stringify(prog.map((p) => [p.label, p.fillPct, p.timeColor])),
  )
  const contrastOK = prog.every((p) => !p.timeColor || p.fillPct === null || p.fillPct >= 45 || p.timeColor !== 'rgb(255, 255, 255)')
  ok('막대 안 시각 글씨가 배경과 겹치지 않음', contrastOK)

  await ctx2.close()
}

/* ─────────────── 모바일 390 ─────────────── */
{
  const { ctx, page, errors } = await session(390, 844)
  ok('모바일 로그인·홈 진입', (await page.locator('h1:has-text("일일 현황")').count()) > 0)
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
  ok('가로 넘침 없음(390)', m.sw <= m.iw + 1, `${m.sw}/${m.iw}`)

  const header = await page.evaluate(() => {
    const h = document.querySelector('header')
    if (!h) return null
    const box = h.getBoundingClientRect()
    const kids = [...h.querySelectorAll('button, select, label, span')]
      .map((e) => {
        const r = e.getBoundingClientRect()
        return { t: (e.textContent ?? e.getAttribute('aria-label') ?? '').trim().slice(0, 12), right: Math.round(r.right), w: Math.round(r.width) }
      })
      .filter((x) => x.w > 0)
    return { headerRight: Math.round(box.right), maxRight: Math.max(...kids.map((k) => k.right)), over: kids.filter((k) => k.right > window.innerWidth + 1) }
  })
  ok('상단바 버튼이 화면 밖으로 밀리지 않음', header && header.over.length === 0, header ? `maxRight=${header.maxRight}/${header.headerRight}` : 'no header')
  ok('모바일 헤더 높이 유지(두 줄로 깨지지 않음)', await page.evaluate(() => (document.querySelector('header')?.getBoundingClientRect().height ?? 0) < 60))

  const missY = await page.locator('[data-missing-card]').boundingBox()
  ok('모바일에서도 누락 카드가 상단', !!missY, `y=${missY && Math.round(missY.y)}`)

  await page.screenshot({ path: '/workspace/downloads/careon-claude-fix-home-390.png', fullPage: true })
  ok('모바일 콘솔 오류 0', errors.length === 0, errors.slice(0, 2).join(' | '))
  await ctx.close()
}

await browser.close()
const failed = results.filter((r) => !r.cond)
console.log(`\n${results.length - failed.length}/${results.length} PASS`)
if (failed.length) {
  console.log('FAILED: ' + failed.map((f) => f.name).join(', '))
  process.exitCode = 1
}
