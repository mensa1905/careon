import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const url = 'file:///workspace/work/areumdaun-care/tmp/' + encodeURIComponent('권한분리_기준표.html')
const b = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 })
await p.goto(url, { waitUntil: 'networkidle' })
await p.waitForTimeout(600)
await p.addStyleTag({ content: 'body{background:#fff} .page{padding:14mm 12mm;box-sizing:border-box;width:210mm;min-height:297mm;page-break-after:auto!important}' })
const n = await p.evaluate(() => document.querySelectorAll('.page').length)
for (let i = 0; i < n; i++) {
  const el = p.locator('.page').nth(i)
  const box = await el.boundingBox()
  await el.screenshot({ path: `/workspace/work/areumdaun-care/tmp/page-${i + 1}.png` })
  console.log(i + 1, Math.round(box.width), Math.round(box.height))
}
await b.close()
