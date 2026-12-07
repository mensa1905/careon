/* 한글 IME 조합 입력이 아이디 칸에서 깨지지 않는지 — 실제 조합 이벤트(CDP)로 확인 */
import { open, startServer } from './qa-ko-id-lib.mjs'

const PORT = 8185
const BASE = `http://127.0.0.1:${PORT}/careon/`
const server = await startServer(PORT)
const { browser, page, errors } = await open(BASE, { viewport: { width: 1100, height: 900 } })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)

const cdp = await page.context().newCDPSession(page)
async function compose(sel, steps, commit) {
  const el = page.locator(sel)
  await el.click()
  for (const text of steps) {
    await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
    await page.waitForTimeout(80)
  }
  await cdp.send('Input.insertText', { text: commit })
  await page.waitForTimeout(150)
  return el.inputValue()
}

const v1 = await compose('[aria-label="아이디"]', ['ㄱ', '가', '김', '김미', '김미숙'], '김미숙')
console.log('로그인 아이디 IME 결과:', JSON.stringify(v1))

const v2 = await compose('[aria-label="아이디"]', ['ㅂ', '바', '박'], '박선미')
console.log('이어서 다른 성함 조합:', JSON.stringify(v2))

console.log('errors:', errors)
await browser.close()
server.close()
