/* 예전 저장본(staff01~07, v34)을 열었을 때 — 성함 아이디로 옮겨지고, 예전 아이디도 계속 열리는지 */
import { open, startServer, login, logout } from './qa-ko-id-lib.mjs'

const PORT = 8186
const BASE = `http://127.0.0.1:${PORT}/careon/`
const server = await startServer(PORT)
const { browser, page, errors } = await open(BASE, { viewport: { width: 1200, height: 900 } })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)

const keys = await page.evaluate(() => Object.keys(localStorage))
console.log('저장 키:', keys)

const before = await page.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('areumdaun-care-'))
  const s = JSON.parse(localStorage.getItem(k))
  return { key: k, v: s.v, ids: s.staff.map((x) => `${x.name}:${x.loginId}`) }
})
console.log('지금 저장본:', JSON.stringify(before))

/* 예전 상태로 되돌린다 — 시드 직원 아이디를 staff01~07, 버전 34 */
const info = await page.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('areumdaun-care-'))
  const s = JSON.parse(localStorage.getItem(k))
  const legacy = { 김병조: 'staff01', 이상훈: 'staff02', 김미숙: 'staff03', 이영자: 'staff04', 박선미: 'staff05', 최은정: 'staff06', 한정희: 'staff07' }
  s.v = 34
  s.staff = s.staff.map((x) => (legacy[x.name] ? { ...x, loginId: legacy[x.name] } : x))
  localStorage.setItem(k, JSON.stringify(s))
  return s.staff.map((x) => `${x.name}:${x.loginId}`)
})
console.log('되돌린 저장본:', JSON.stringify(info))

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1800)
const after = await page.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('areumdaun-care-'))
  const s = JSON.parse(localStorage.getItem(k))
  return { v: s.v, ids: s.staff.map((x) => `${x.name}:${x.loginId}`) }
})
console.log('이관 뒤:', JSON.stringify(after))

/* 예전 아이디(staff05)로 로그인 */
await login(page, 'staff05', '0000')
let t = await page.locator('body').innerText()
console.log('staff05 로그인:', t.includes('일일 현황판') ? 'OK' : 'FAIL')
await logout(page)
/* 성함으로 로그인 */
await login(page, '박선미', '0000')
t = await page.locator('body').innerText()
console.log('박선미 로그인:', t.includes('일일 현황판') ? 'OK' : 'FAIL')
console.log('errors:', errors)
await browser.close()
server.close()
