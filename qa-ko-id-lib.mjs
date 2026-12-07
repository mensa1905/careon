/* 케어온 — 한글 실명 아이디·성함 로그인 검증 공통 도우미
 *  docs/ 를 /careon/ 아래로 그대로 내려 주는 정적 서버 + 브라우저 열기
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care'
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
}

export async function startServer(port) {
  const server = createServer(async (req, res) => {
    try {
      const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
      const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
      res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
      res.end(b)
    } catch {
      res.writeHead(404)
      res.end('nf')
    }
  })
  await new Promise((r) => server.listen(port, '127.0.0.1', r))
  return server
}

export async function open(base, opts = {}) {
  const browser = await chromium.launch({
    executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
    args: ['--no-sandbox'],
  })
  const ctx = await browser.newContext({ locale: 'ko-KR', ...opts })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  return { browser, ctx, page, errors }
}

/** 로그인 화면에서 성함(아이디)·비밀번호를 넣고 [로그인] */
export async function login(page, id, pw) {
  await page.getByLabel('아이디', { exact: true }).fill(id)
  await page.getByLabel('비밀번호', { exact: true }).fill(pw)
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await page.waitForTimeout(1200)
}

export async function logout(page) {
  await page.getByRole('button', { name: '로그아웃' }).click()
  await page.waitForTimeout(800)
}

/** 5-1 직원 정보관리로 이동 — 좌측 메뉴의 '5 직원관리' 묶음을 먼저 연다 */
export async function goStaff(page) {
  const item = page.locator('button[title^="5-1 "]').first()
  if ((await item.count()) === 0) {
    await page.locator('button', { hasText: '직원관리' }).first().click()
    await page.waitForTimeout(600)
  }
  await item.click()
  await page.waitForTimeout(900)
}

/** 가입 신청 승인 — 그 성함의 신청 줄에 있는 [승인]만 누른다(다른 대기 건과 섞이지 않게) */
export async function approveJoin(page, name) {
  const btns = page.getByRole('button', { name: '승인', exact: true })
  const n = await btns.count()
  for (let i = 0; i < n; i++) {
    const row = btns.nth(i).locator('xpath=ancestor::div[contains(@class,"flex-wrap")][1]')
    const txt = (await row.count()) ? await row.innerText() : ''
    if (txt.includes(name)) {
      await btns.nth(i).click()
      await page.waitForTimeout(900)
      return true
    }
  }
  return false
}
