import { buildSeed } from '../src/data/seed'
import { computeEvalStatus, summarize, activeEvalSet } from '../src/lib/evalStatus'
import { EVAL_SETS, SET_ORDER } from '../src/data/evalSets'

const state = buildSeed()
import { todayISO } from '../src/lib/date'
const today = todayISO()
console.log('active set:', activeEvalSet(state).key)
for (const key of SET_ORDER) {
  const set = EVAL_SETS[key]
  const st = computeEvalStatus(state, today, set.items)
  const sum = summarize(st, set.items)
  console.log(`\n== ${key} ${set.items.length}지표 ${sum.pointTotal}점 → 충족 ${sum.ok} 부족 ${sum.short} 주의 ${sum.warn} 진행 ${sum.going} 현장 ${sum.field} / ${sum.pct}% (${sum.pointDone}점)`)
  const bad = set.items.filter((i) => ['부족', '주의', '진행 중'].includes(st[i.no].verdict))
  for (const i of bad.slice(0, 12)) console.log(`  ${i.no}. ${i.title} [${st[i.no].verdict}] ${st[i.no].note}`)
}
