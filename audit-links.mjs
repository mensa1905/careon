/* 전 화면 연계성 감사 — go()·menu:·screen: 목적지가 실제로 열리는 화면인지
 *  열리는 화면 = PAGES(전용 화면) | NAV·NAV_RETIRED 항목(공통 기록 화면) | 별칭 | 하위 라우터(HQ·Finance 등) */
import fs from 'node:fs'
import path from 'node:path'

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name)
  return e.isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : []
})
const files = walk('src')
const read = (p) => fs.readFileSync(p, 'utf8')

/* 화면 등록부 */
const idx = read('src/pages/index.tsx')
const pages = new Set([...idx.matchAll(/^\s{2}'?([\w-]+)'?:\s*[A-Za-z0-9_]+,/gm)].map((m) => m[1]))
const aliasBlock = read('src/lib/store.tsx').match(/SCREEN_ALIAS: Record<string, ScreenKey> = \{([\s\S]*?)\n\}/)
const aliases = new Map([...aliasBlock[1].matchAll(/'?([\w-]+)'?:\s*'([\w-]+)'/g)].map((m) => [m[1], m[2]]))
const resolve = (k) => aliases.get(k) ?? k

/* 메뉴 정의 */
const navSrc = read('src/data/catalog.ts')
const navKeys = new Set()
const navNos = new Set()
for (const block of [navSrc.match(/export const NAV: NavGroup\[\] = \[([\s\S]*?)\n\]\n/)[1], navSrc.match(/export const NAV_RETIRED: NavGroup\[\] = \[([\s\S]*?)\n\]\n/)[1]]) {
  for (const m of block.matchAll(/\{\s*key:\s*'([\w-]+)',\s*no:\s*'([\w-]+)'/g)) {
    navKeys.add(m[1]); navNos.add(m[2])
  }
}
const openable = (k) => pages.has(resolve(k)) || navKeys.has(k)

/* 하위 라우터 — 자체 화면 전환을 쓰는 페이지 */
const subRouters = {
  'src/pages/Hq.tsx': /^(members|tickets|releases|billing|audit|home|hq|orgs|credit|notice|support)$/,
  'src/pages/Finance.tsx': /^m-12-\d+$/,
  'src/pages/MenuPage.tsx': /^m-[\d-]+$/,
}

const targets = []
for (const f of files) {
  const lines = read(f).split('\n')
  lines.forEach((ln, i) => {
    for (const m of ln.matchAll(/\bgo\(\s*'([\w-]+)'/g)) targets.push({ file: f, line: i + 1, key: m[1], how: 'go()' })
    for (const m of ln.matchAll(/\bmenu:\s*'([\w-]+)'/g)) {
      /* catalog.ts의 menu: 는 화면 번호(표시용) — menuKey가 실제 화면 */
      if (f === 'src/data/catalog.ts' && navNos.has(m[1])) continue
      if (/^\d+(-\d+)*$/.test(m[1])) continue
      targets.push({ file: f, line: i + 1, key: m[1], how: 'menu:' })
    }
    for (const m of ln.matchAll(/\bscreen:\s*'([\w-]+)'/g)) targets.push({ file: f, line: i + 1, key: m[1], how: 'screen:' })
  })
}

const allowed = (t) => {
  if (openable(t.key)) return true
  const rx = subRouters[t.file]
  return !!(rx && rx.test(resolve(t.key)))
}

const bad = targets.filter((t) => !allowed(t))
const byKey = new Map()
for (const b of bad) {
  const k = `${b.key}`
  if (!byKey.has(k)) byKey.set(k, [])
  byKey.get(k).push(`${b.file}:${b.line}(${b.how})`)
}
console.log('PAGES', pages.size, '| NAV', navKeys.size, '| 이동 호출', targets.length, '| 깨진 이동', bad.length)
for (const [k, where] of [...byKey].sort()) console.log(`  ✗ ${k}  ← ${where.join(', ')}`)

/* 텍스트 감사 — 내부 ID·플레이스홀더 노출 */
const idExposed = []
for (const f of files) {
  read(f).split('\n').forEach((ln, i) => {
    for (const m of ln.matchAll(/['"“][^'"”]*\b(어\d+|직\d+|보\d+|수\d+)\b[^'"”]*['"”]/g)) {
      const s = m[0]
      if (/placeholder|예:|예\)|예\.|id:|key:|probe|\$\{|values\.|labels|rid/.test(s)) continue
      idExposed.push(`${f}:${i + 1}  ${s.trim().slice(0, 110)}`)
    }
  })
}
console.log('\n■ 내부 ID(어1·직1·보2) 의심 노출', idExposed.length)
idExposed.slice(0, 40).forEach((s) => console.log('  ' + s))

const ph = []
for (const f of files) {
  read(f).split('\n').forEach((ln, i) => {
    if (/○○|ㅇㅇ|OO요양|XX요양|홍길동|김철수/.test(ln)) ph.push(`${f}:${i + 1}  ${ln.trim().slice(0, 120)}`)
  })
}
console.log('\n■ 플레이스홀더(○○요양시설·홍길동 등)', ph.length)
ph.slice(0, 40).forEach((s) => console.log('  ' + s))
