import { open, startServer } from './qa-ko-id-lib.mjs'

const PORT = 8188
const BASE = `http://127.0.0.1:${PORT}/careon/`
const server = await startServer(PORT)
const { browser, page, errors } = await open(BASE, { viewport: { width: 1200, height: 1000 } })

await page.goto(`${BASE}#apply`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
const t = await page.locator('body').innerText()
console.log('본사 회원사 신청 화면:', t.includes('관리자 로그인 아이디') ? 'OK' : 'FAIL')
console.log('안내 문구:', (t.match(/관리자 로그인 아이디[\s\S]{0,60}/) ?? [''])[0].replace(/\n/g, ' | '))
await page.screenshot({ path: '/workspace/downloads/ko-id-14-회원사신청-비밀번호제한없음.png' })

await page.goto(`${BASE}#hq`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
console.log('본사 로그인 화면:', (await page.locator('body').innerText()).includes('본사') ? 'OK' : 'FAIL')
console.log('errors:', errors)
await browser.close()
server.close()
