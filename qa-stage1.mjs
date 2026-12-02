import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const server = spawn('python3', ['-m', 'http.server', '8143', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const b = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const OUT = '/workspace/work/areumdaun-care/screenshots/stage1'
const problems = []
const marks = []
const ok = (name, cond, detail = '') => {
  marks.push(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
  if (!cond) problems.push(name)
}

for (const [vname, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const p = await b.newPage({ viewport: vp, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: 2 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await p.goto('http://127.0.0.1:8143/', { waitUntil: 'networkidle' })
  await p.waitForTimeout(600)
  await p.getByLabel('아이디', { exact: true }).fill('staff02')
  await p.getByLabel('비밀번호').fill('0000')
  await p.getByRole('button', { name: /^로그인$/ }).first().click()
  await p.waitForTimeout(900)

  const open = async (label) => {
    if (vname === 'mobile') {
      await p.locator('button[title="메뉴 열기"]:visible').first().click()
      await p.waitForTimeout(250)
    }
    const search = p.locator('input[placeholder*="메뉴 검색"]:visible').first()
    await search.fill(label)
    await p.waitForTimeout(250)
    await p.locator('nav:visible button').filter({ hasText: label }).first().click()
    await p.waitForTimeout(600)
  }
  const overflow = async (tag) => {
    const r = await p.evaluate(() => ({
      doc: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    ok(`${vname} ${tag} 가로넘침`, r.doc <= r.client + 2, `${r.doc}/${r.client}`)
  }

  for (const [tag, menu] of [
    ['5-7 참여', '5-7'],
    ['5-8 운영기록지', '5-8'],
    ['5-3 그룹', '5-3'],
    ['5-1-1 강사', '5-1-1'],
    ['5-1-2 교류', '5-1-2'],
    ['5-6 계획', '5-6'],
    ['7-1 청구', '7-1'],
    ['7-3 미납', '7-3'],
    ['7-4 CMS', '7-4'],
    ['6-1 식단', '6-1'],
    ['10-4 공지', '10-4'],
  ]) {
    await open(menu)
    await overflow(tag)
    await p.screenshot({ path: `${OUT}/${tag.split(' ')[0]}-${vname}.png` })
  }

  /* 7-1: 청구 일괄 발행 */
  await open('7-1')
  const beforeIssue = await p.locator('table.grid-table tbody tr').count()
  const issueBtn = p.getByRole('button', { name: /이달 청구 일괄 발행/ }).first()
  if (await issueBtn.count()) {
    await issueBtn.click()
    await p.waitForTimeout(700)
  }
  const rowsAfter = await p.locator('table.grid-table tbody tr').count()
  ok(`${vname} 7-1 청구 발행`, rowsAfter > 0 && beforeIssue === rowsAfter, `rows ${rowsAfter}`)
  const toast1 = await p.locator('text=청구서를 발행했습니다').count()
  ok(`${vname} 7-1 발행 토스트`, toast1 > 0, String(toast1))
  await p.screenshot({ path: `${OUT}/7-1-issued-${vname}.png` })

  /* 7-1: 수납 처리 모달 */
  const settle = p.getByRole('button', { name: /^수납 처리$/ }).first()
  if (await settle.count()) {
    await settle.click()
    await p.waitForTimeout(400)
    const modal = await p.locator('div[role="dialog"], .fixed.inset-0').count()
    ok(`${vname} 7-1 수납 모달`, modal > 0, String(modal))
    await p.screenshot({ path: `${OUT}/7-1-settle-${vname}.png` })
    const save = p.getByRole('button', { name: /^수납 기록$/ }).first()
    if (await save.count()) {
      await save.click()
      await p.waitForTimeout(600)
      ok(`${vname} 7-1 수납 저장`, (await p.locator('text=수납을 기록했습니다').count()) > 0)
    }
  } else {
    ok(`${vname} 7-1 수납 버튼`, false, '없음')
  }

  /* 10-4 게시 */
  await open('10-4')
  const pub = p.getByRole('button', { name: /^게시하기$/ }).first()
  if (await pub.count()) {
    await pub.click()
    await p.waitForTimeout(600)
    ok(`${vname} 10-4 게시`, (await p.locator('text=게시물을 올렸습니다').count()) > 0)
  } else {
    ok(`${vname} 10-4 게시 4종`, (await p.locator('text=4종 게시 완료').count()) > 0)
  }
  await p.screenshot({ path: `${OUT}/10-4-after-${vname}.png` })

  /* 6-1 빈칸 채우기 */
  await open('6-1')
  const fill = p.getByRole('button', { name: /기본 식단 채우기/ }).first()
  if (await fill.count()) {
    await fill.click()
    await p.waitForTimeout(600)
  }
  const filledInputs = await p.evaluate(() => {
    const main = document.querySelector('main')
    return Array.from(main.querySelectorAll('input')).filter((i) => i.value.trim()).length
  })
  ok(`${vname} 6-1 식단 채움`, filledInputs > 10, String(filledInputs))
  await p.screenshot({ path: `${OUT}/6-1-filled-${vname}.png` })

  ok(`${vname} 콘솔 오류 0`, errors.length === 0, errors.slice(0, 3).join(' | '))
  await p.close()
}

await b.close()
server.kill()
console.log(marks.join('\n'))
console.log(problems.length ? `\nFAILED: ${problems.join(', ')}` : '\nALL PASS')
