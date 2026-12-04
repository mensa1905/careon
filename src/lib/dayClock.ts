/* ────────────────────────────────────────────────────────────
 * 하루 기록의 '작성 기준 시각' — 급여제공 시간대에 맞춰 누락을 센다.
 *
 *  아침 7시에 홈을 열면 아직 점심·저녁 식사도, 야간 순찰도, 하루 마감도
 *  하지 않은 것이 당연한데 그것을 '누락'으로 세면 숫자가 부풀어
 *  시설장이 진짜 빠진 기록을 가려낼 수 없다.
 *
 *  그래서 일일 기록은 아래 기준 시각이 지난 뒤에만 누락으로 세고,
 *  그 전에는 '예정'으로 따로 보여 준다.
 *   · 조식·아침 돌봄(세면·구강)  09:30
 *   · 중식·낮 돌봄              13:30
 *   · 석식·저녁 돌봄            19:00
 *   · 하루 마감(2-8)            21:00
 *   · 야간 순찰(2-7)            22:00
 * ──────────────────────────────────────────────────────────── */

export const DAY_CUTOFF = {
  breakfast: '09:30',
  lunch: '13:30',
  dinner: '19:00',
  close: '21:00',
  night: '22:00',
} as const

export type MealSlot = '아침' | '점심' | '저녁'

const MEAL_SLOTS: { label: MealSlot; at: string }[] = [
  { label: '아침', at: DAY_CUTOFF.breakfast },
  { label: '점심', at: DAY_CUTOFF.lunch },
  { label: '저녁', at: DAY_CUTOFF.dinner },
]

/** 'HH:MM' 두 값을 시각 순서로 비교한다(0 을 채운 문자열이라 사전순 = 시간순) */
export const passedAt = (nowHM: string, at: string) => nowHM >= at

/** 아직 기준 시각이 지나지 않은 다음 식사 — 없으면 null(저녁까지 모두 지남) */
export function nextMeal(nowHM: string): { label: MealSlot; at: string } | null {
  return MEAL_SLOTS.find((s) => nowHM < s.at) ?? null
}

/** 지금까지 기준 시각이 지난 식사 */
export function dueMeals(nowHM: string) {
  return MEAL_SLOTS.filter((s) => passedAt(nowHM, s.at))
}

/** '아침·점심 기록까지 확인', '모든 식사 기록 확인' 처럼 지금 시각을 말로 */
export function mealPhaseText(nowHM: string): string {
  const due = dueMeals(nowHM)
  if (!due.length) return `조식 기록 전(${DAY_CUTOFF.breakfast}까지)`
  if (due.length === MEAL_SLOTS.length) return '조식·중식·석식 기록까지 확인'
  return `${due.map((d) => d.label).join('·')} 기록까지 확인`
}

/** 그 시각에 이미 지나 있어야 하는 하루 마감·야간 순찰 여부 */
export const closeDue = (nowHM: string) => passedAt(nowHM, DAY_CUTOFF.close)
export const nightPatrolDue = (nowHM: string) => passedAt(nowHM, DAY_CUTOFF.night)
