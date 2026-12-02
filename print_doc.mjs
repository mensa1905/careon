import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1240, height: 1754 }, deviceScaleFactor: 2 })).newPage()
const url = 'file:///workspace/work/areumdaun-care/tmp/' + encodeURIComponent('권한분리_기준표.html')
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
const pages = await page.evaluate(() => document.querySelectorAll('.page').length)
console.log('pages', pages)
const out = '/workspace/work/areumdaun-care/exports/areumdaun-care_직책별_권한분리_기준표.pdf'
await page.pdf({ path: out, preferCSSPageSize: true, printBackground: true })
console.log('pdf', out)
// 페이지별 미리보기 이미지
for (let i = 0; i < pages; i++) {
  const el = page.locator('.page').nth(i)
  await el.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/doc-p${i + 1}.png` })
}
await browser.close()
