import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { writeFileSync } from 'node:fs'

const BASE = process.env.BASE ?? 'https://mensa1905.github.io/areumdaun-care/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(900)
const data = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v17'))
  return { matrix: s.permMatrix, staff: s.staff.map((x) => ({ id: x.id, name: x.name, role: x.role, phone: x.phone })) }
})
writeFileSync('/workspace/work/areumdaun-care/tmp/matrix.json', JSON.stringify(data, null, 1))
console.log('saved', Object.keys(data.matrix).length, 'docs;', data.staff.length, 'staff')
await browser.close()
