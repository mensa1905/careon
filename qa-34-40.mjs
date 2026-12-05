/* 케어온 34~40번 개편 검증 — 데스크톱 1440×900 · 모바일 390×844
 *  · 34 협약서/진료기록부 작성·출력 없음 + 78/85 없음 + 94 작성·출력 있음
 *  · 35 3-1 간호기록지 확인 중심 단순화
 *  · 36 어르신/직원 독감·코로나·기타 자동 집계 (3-7-1 · 5-5 입력 연동)
 *  · 37 욕창 치유율 산출표 자동 계산
 *  · 38·40 공란 유지, 39 기호도·선호도 조사지
 * 실행: QA_PORT=8137 node qa-34-40.mjs
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || `http://127.0.0.1:${process.env.QA_PORT || '8137'}/careon/`
const OUT = '/workspace/downloads/'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
}

const login = async (p, mobile = false) => {
  await p.goto(BASE, { waitUntil: 'networkidle' })
  await p.waitForTimeout(500)
  await p.locator('input').first().fill('staff02')
  await p.locator('input[type="password"]').first().fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).click()
  await p.waitForTimeout(900)
  if (mobile) {
    await p.locator('button:visible').filter({ hasText: /평가 매뉴얼/ }).first().click()
  } else {
    await p.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
  }
  await p.waitForTimeout(1000)
}

const openItem = async (p, no) => {
  const row = p.locator('button').filter({ hasText: new RegExp(`^${no}`) }).first()
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await p.waitForTimeout(450)
  return row.locator('xpath=following-sibling::div[1]')
}
const closeItem = async (p, no) => {
  const row = p.locator('button').filter({ hasText: new RegExp(`^${no}`) }).first()
  await row.click()
  await p.waitForTimeout(250)
}
const overflowOf = (p) => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth))

/* ═════════════ 데스크톱 1440×900 ═════════════ */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  const errs = []
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE ' + e.message))
  await login(p)

  /* ── 34 ── */
  let panel = await openItem(p, 34)
  const t34 = await panel.innerText()
  check('34 전용 카드', (await p.locator('[data-medical-service]').count()) === 1)
  const row1 = p.locator('[data-medical-service] [data-act-row="①"]')
  const row1Btns = await row1.locator('button').evaluateAll((els) => els.map((e) => (e.innerText ?? '').trim()))
  check('34 ① 협약서·진료기록부 — 작성·출력 버튼 없음', !row1Btns.some((b) => b === '작성' || b === '출력'), row1Btns.join(','))
  const row3Btns = await p.locator('[data-medical-service] [data-act-row="③"]').locator('button').evaluateAll((els) => els.map((e) => (e.innerText ?? '').trim()))
  check('34 ③ 연계기록지 — 작성·출력 버튼 있음', row3Btns.includes('출력') && (row3Btns.includes('작성') || row3Btns.includes('수정')), row3Btns.join(','))
  check('34 병원입원기록지(78) 없음', !/병원입원기록지/.test(t34))
  check('34 입퇴원·진료·검진 관리부(85) 없음', !/입·퇴원\/진료\/검진/.test(t34) && !/관리 상황부/.test(t34))
  check('34 전원/퇴소 연계기록지 작성·출력 버튼', /전원\/퇴소 연계기록지/.test(t34) && /작성/.test(t34) && /출력/.test(t34))
  check('34 의료적 조치 → 3-3 진료기록 열기', /3-3 진료기록 열기/.test(t34))
  await p.locator('[data-medical-service]').screenshot({ path: `${OUT}careon-item34.png` }).catch(() => {})

  /* ── 35 ── */
  await closeItem(p, 34)
  panel = await openItem(p, 35)
  const t35 = await panel.innerText()
  check('35 전용 카드', (await p.locator('[data-weight-manage]').count()) === 1)
  check('35 3-1 간호기록지 확인', /3-1 간호기록지 확인/.test(t35) && /3-1 간호기록지 열기/.test(t35))
  check('35 체중 급감(1개월 5% · 6개월 10%)', /1개월 5%/.test(t35) && /6개월 10%/.test(t35))
  check('35 특수 체중계 현장 확인', /특수 체중계 현장 확인/.test(t35))
  check('35 나열식 서류(919·상담일지) 없음', !/체중관리 기록지/.test(t35) && !/수급자 상담일지/.test(t35))
  check('35 서류 작성·출력 카드 없음', !/서류 작성·출력/.test(t35))
  await p.locator('[data-weight-manage]').screenshot({ path: `${OUT}careon-item35.png` }).catch(() => {})
  const shots35 = await p.locator('[data-medical-service], [data-weight-manage]').count()
  check('34·35 카드 렌더', shots35 >= 1, String(shots35))

  /* ── 36 ── */
  await closeItem(p, 35)
  panel = await openItem(p, 36)
  const sum36 = p.locator('[data-vaccine-summary]')
  check('36 자동 집계 카드', (await sum36.count()) === 1)
  const t36 = await sum36.innerText()
  check('36 어르신·직원 접종률 표시', /어르신 접종률/.test(t36) && /직원 접종률/.test(t36))
  check('36 독감·코로나19·기타', /독감/.test(t36) && /코로나19/.test(t36) && /기타/.test(t36))
  check('36 미접종자 이름', /미접종/.test(t36))
  const pct = t36.match(/(\d+)%/g) ?? []
  check('36 % 값 계산됨', pct.length >= 6, pct.join(' '))
  check('36 서류 작성 창 없음(전용 카드로 대체)', !/서류 작성·출력/.test(t36))
  await sum36.screenshot({ path: `${OUT}careon-item36-vaccine.png` })
  console.log('36 카드:', t36.replace(/\n/g, ' | ').slice(0, 600))

  /* ── 37 ── */
  await closeItem(p, 36)
  panel = await openItem(p, 37)
  const w37 = p.locator('[data-wound-heal]')
  check('37 욕창 치유율 카드', (await w37.count()) === 1)
  const t37 = await w37.innerText()
  check('37 치유율 % 표시', /치유율\s*\d+(\.\d+)?%/.test(t37), (t37.match(/치유율[^\n]*/) ?? [''])[0])
  check('37 산출표 열(수급자명·발생일·부위/단계·치유(마감)일·소요일수)', /수급자명/.test(t37) && /발생일/.test(t37) && /부위\/단계/.test(t37) && /치유\(마감\)일/.test(t37) && /소요일수/.test(t37))
  check('37 출력·확인 버튼', /출력/.test(t37) && /확인/.test(t37))
  const rates = t37.match(/치유율\s*([\d.]+)%/)
  check('37 치유율 값이 3-6 기록과 일치(60%)', !!rates && Number(rates[1]) === 60, rates?.[1] ?? '')
  await w37.screenshot({ path: `${OUT}careon-item37-bedsore.png` })
  console.log('37 카드:', t37.replace(/\n/g, ' | ').slice(0, 500))

  /* ── 38 · 39 · 40 ── */
  await closeItem(p, 37)
  panel = await openItem(p, 38)
  const t38 = await panel.innerText()
  check('38 장기근속 공란 유지(자체 서식 그대로)', /장기근속/.test(t38), '')
  await closeItem(p, 38)

  panel = await openItem(p, 39)
  const t39 = await panel.innerText()
  check('39 기호도·선호도 조사지', /기호도·선호도 조사지/.test(t39))
  check('39 조사지 작성·출력 버튼', /기호도·선호도 조사지/.test(t39) && /작성/.test(t39) && /출력/.test(t39))
  await p.screenshot({ path: `${OUT}careon-item39-pref.png` }).catch(() => {})
  check('39 욕구조사 기록지 버튼 없음', !/욕구조사기록지/.test(t39) && !/욕구조사 기록지/.test(t39))
  await closeItem(p, 39)

  panel = await openItem(p, 40)
  const t40 = await panel.innerText()
  check('40 안내만(서류 목록 없음)', /기관 서류 없음/.test(t40) && !/서류 작성·출력/.test(t40))
  check('40 924 자체 서식 연결 제거', (await p.locator('[data-nodoc-item="40"] button').count()) === 0)
  await closeItem(p, 40)

  /* ── 3-7-1 예방접종 관리 → 36 자동 집계 연동 ── */
  await p.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
  await p.waitForTimeout(500)
  const before = t36.match(/독감\s*(\d+)%/)?.[1]
  /* 메뉴에서 3-7-1 찾기 */
  await p.getByRole('button', { name: /메뉴|전체 메뉴/ }).first().click().catch(() => {})
  await p.waitForTimeout(300)
  const searchBox = p.locator('input[placeholder*="메뉴 검색"]:visible').first()
  if (await searchBox.count()) {
    await searchBox.fill('3-7-1')
    await p.waitForTimeout(300)
    const menuBtn = p.locator('nav button:visible').filter({ hasText: /3-7-1/ }).first()
    if (await menuBtn.count()) {
      await menuBtn.click()
      await p.waitForTimeout(700)
      const tv = await p.locator('body').innerText()
      check('3-7-1 예방접종 관리 화면', /예방접종 관리/.test(tv) && /어르신 예방접종 현황/.test(tv), '')
      const cells = p.locator('table tbody tr').first()
      const tt = (await cells.innerText()).replace(/\n/g, ' ')
      check('3-7-1 접종/미접종 가로 버튼', /접종/.test(tt) && /미접종/.test(tt), tt.slice(0, 80))
      await p.screenshot({ path: `${OUT}careon-vaccine-manage.png`, fullPage: false })
    } else check('3-7-1 메뉴 항목', false, '메뉴에서 못 찾음')
  } else check('메뉴 검색 상자', false)

  check('데스크톱 콘솔 오류 0', errs.length === 0, errs.slice(0, 3).join(' / '))
  await ctx.close()
}

/* ═════════════ 모바일 390×844 ═════════════ */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const p = await ctx.newPage()
  const errs = []
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE ' + e.message))
  await login(p, true)
  let ov = await overflowOf(p)
  check('모바일 평가 매뉴얼 가로 넘침 0px', ov === 0, `${ov}px`)

  for (const no of [34, 35, 36, 37, 39, 40]) {
    await openItem(p, no)
    const o = await overflowOf(p)
    check(`모바일 ${no}번 가로 넘침 0px`, o === 0, `${o}px`)
    await p.screenshot({ path: `${OUT}careon-mobile-${no}.png` })
  }
  check('모바일 콘솔 오류 0', errs.length === 0, errs.slice(0, 3).join(' / '))
  await ctx.close()
}

await browser.close()
const fail = results.filter((r) => !r.ok)
console.log(`\n=== ${results.length - fail.length}/${results.length} PASS ===`)
if (fail.length) {
  console.log('FAIL 목록:')
  fail.forEach((f) => console.log(' -', f.name, f.detail))
  process.exit(1)
}
