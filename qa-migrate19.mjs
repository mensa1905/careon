/* v19 저장본 → v20 마이그레이션 확인
 *  · 기본 더미 문구 그대로인 메모만 새 문구로 바뀌고, 직접 적은 메모·근무표는 보존되는지 본다.
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const server = LIVE ? null : spawn('python3', ['-m', 'http.server', '8130', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8130/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 980 } })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const ok = (n, c, x = '') => console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(800)

/* v20 저장본을 v19로 되돌려(예전 메모 문구·직접 고친 메모·근무표 한 칸) v20 자리에 넣는다 */
const before = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v20'))
  s.v = 19
  const old = {
    직1: '시설장 — 전 문서 열람·작성·본인/타인 수정·서명. 삭제와 권한 설정은 대표가 부여한다.',
    직2: '대표(원장)·간호조무사 겸직 — 대표의 전체 권한과 간호기록 작성·서명 권한을 함께 가진다.',
    직3: '주간 요양보호사 — 제공기록·식사·프로그램 기록 담당',
    직4: '퐁당당 교대 — 24시간 근무 → 휴무 → 휴무(48시간 휴무)',
    직5: '퐁당당 교대 — 24시간 근무 → 휴무 → 휴무(48시간 휴무)',
    직6: '퐁당당 교대 — 24시간 근무 → 휴무 → 휴무(48시간 휴무)',
    직7: '조리원 — 식단·조리·위생 점검',
  }
  s.staff = s.staff.map((x) => ({ ...x, memo: old[x.id] ?? x.memo }))
  s.staff.find((x) => x.id === '직3').memo = '내가 직접 적은 메모 — 오전 기록 담당'
  s.shifts['직4']['2026-12-03'] = '○'
  localStorage.setItem('areumdaun-care-v19', JSON.stringify(s))
  localStorage.removeItem('areumdaun-care-v20')
  return { day3: s.shifts['직4']['2026-12-03'], memo3: s.staff.find((x) => x.id === '직3').memo }
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const after = await page.evaluate(() => {
  const raw = localStorage.getItem('areumdaun-care-v20')
  const s = raw ? JSON.parse(raw) : null
  return s && { v: s.v, memo4: s.staff.find((x) => x.id === '직4').memo, memo7: s.staff.find((x) => x.id === '직7').memo, memo3: s.staff.find((x) => x.id === '직3').memo, day3: s.shifts['직4']['2026-12-03'] }
})
ok('v19 → v20', after?.v === 20, `v=${after?.v}`)
ok('기본 더미 메모 갱신(직4)', (after?.memo4 ?? '').includes('17시간'), after?.memo4?.slice(0, 30))
ok('기본 더미 메모 갱신(직7)', (after?.memo7 ?? '').includes('07:00~16:00'), after?.memo7?.slice(0, 30))
ok('직접 적은 메모 보존(직3)', after?.memo3 === '내가 직접 적은 메모 — 오전 기록 담당', after?.memo3)
ok('직접 고친 근무표 보존(직4 12/3)', after?.day3 === '○', after?.day3)
ok('콘솔 오류 0건', errors.length === 0, errors.join(' | '))
await browser.close()
if (server) server.kill()
