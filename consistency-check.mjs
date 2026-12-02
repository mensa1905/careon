import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const url = process.env.APP_URL || 'http://127.0.0.1:8094/'
let server = null
if (!process.env.APP_URL) {
  server = spawn('python3', ['-m','http.server','8094','--bind','127.0.0.1','--directory','/workspace/work/areumdaun-care/docs'], {stdio:'ignore'})
  await new Promise(r=>setTimeout(r,1000))
}
const b = await chromium.launch({executablePath:'/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',args:['--no-sandbox']})
const p = await b.newPage({viewport:{width:1366,height:940}})
const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())})
await p.addInitScript(()=>{window.print=()=>{}})
await p.goto(url,{waitUntil:'networkidle'}); await p.waitForTimeout(800)
const headerPct = async () => {
  const t = await p.locator('header button').filter({hasText:'평가 매뉴얼'}).first().innerText()
  return { pct: Number((t.match(/(\d+)%/)||[])[1]), text: t.replace(/\n/g,' ') }
}
const open = async(q)=>{const s=p.locator('input[placeholder*="메뉴 검색"]:visible'); await s.first().fill(q); await p.waitForTimeout(250); await p.locator('nav button:visible').filter({hasText:new RegExp('^'+q.replace(/-/g,'\\-'))}).first().click(); await p.waitForTimeout(600)}
const summary = async () => {
  await open('10-11')
  const cards = p.locator('main button').filter({hasText:/지표 ·/})
  const out = {}
  const n = await cards.count()
  for (let i=0;i<n;i++){
    const t = (await cards.nth(i).innerText()).replace(/\n/g,' ')
    const m = t.match(/^(완료|부족|주의|진행|현장확인)\s*(\d+)%\s*(\d+)\s*지표 · (\d+)%/)
    if (m) out[m[1]] = { n: Number(m[3]), pct: Number(m[2]), raw: t }
  }
  return out
}
const h0 = await headerPct()
const s0 = await summary()
console.log('HEADER', h0)
console.log('SUMMARY', JSON.stringify(s0))
await open('10-10')
const items10 = await p.locator('main').innerText()
console.log('10-10 has pct', items10.includes(`${s0['완료']?.pct ?? h0.pct}%`), '완료:', `${s0['완료']?.n}/${40}`)

// change: 5-1-2 가족·지역사회 교류 1건 등록 → 지표 14가 충족으로 바뀌는지
await open('5-1-2')
await p.getByRole('button',{name:/신규작성/}).first().click(); await p.waitForTimeout(400)
const modal = p.locator('div.fixed.inset-0.z-50').last()
const inputs = modal.locator('input')
const areas = modal.locator('textarea')
await areas.first().fill('가족 면회 샘플 기록')
const sel2 = modal.locator('select').first()
if (await sel2.count()) { const opts = await sel2.locator('option').allTextContents(); if (opts.includes('가족 교류')) await sel2.selectOption('가족 교류') }
const textInputs = await inputs.count()
for (let i=0;i<textInputs;i++){ const v = await inputs.nth(i).inputValue(); if (!v) { await inputs.nth(i).fill('보1'); break } }
await modal.getByRole('button',{name:/저장/}).click(); await p.waitForTimeout(700)
console.log('TOAST', await p.locator('body').innerText().then(t=>t.includes('등록했습니다')))
const h1 = await headerPct()
const s1 = await summary()
console.log('AFTER HEADER', h1)
console.log('AFTER SUMMARY', JSON.stringify({done:s1['완료'], short:s1['부족'], warn:s1['주의'], going:s1['진행'], field:s1['현장확인']}))
console.log('CHANGED', h1.pct !== h0.pct || s1['완료']?.n !== s0['완료']?.n)
await p.screenshot({path:'screenshots/51-eval-manual-badges.png'})
console.log('errors', errs.length, errs.slice(0,3))
await b.close(); if (server) server.kill(); process.exit(0)
