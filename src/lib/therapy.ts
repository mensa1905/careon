/* ────────────────────────────────────────────────────────────
 * 4-1·4-2 물리(작업)치료 공통 기준
 *  · 4-2에서 고른 치료방법을 4-1 기록의 '실시 구분'(온열·전기·운동·작업)으로 묶는다.
 *  · 저장 값(치료방법 이름)은 그대로 두고, 칸 안 가로 버튼만 짧게 쓴다.
 * ──────────────────────────────────────────────────────────── */

/** 물리치료 방법 — 4-2 평가에서 고른다 */
export const PHYSICAL_METHODS = ['보행훈련', '균형훈련', '관절운동', '근력강화', '온열치료', '전기치료']
/** 작업치료 방법 */
export const OCCUPATIONAL_METHODS = ['인지활동', '일상동작훈련', '소근육활동', '작업수행훈련']

export type TherapyKind = '온열' | '전기' | '운동' | '작업'
export const THERAPY_KINDS: TherapyKind[] = ['온열', '전기', '운동', '작업']

/** 치료방법 → 실시 구분(온열·전기·운동·작업) */
export function therapyKindOf(method: string): TherapyKind {
  if (method === '온열치료') return '온열'
  if (method === '전기치료') return '전기'
  if (OCCUPATIONAL_METHODS.includes(method)) return '작업'
  return '운동'
}

/** 실시 구분별 설명 — 4-1 표 머리·인쇄 각주 */
export const KIND_HINT: Record<TherapyKind, string> = {
  온열: '온열치료(핫팩·초음파 등)',
  전기: '전기치료(TENS·간섭파 등)',
  운동: '운동치료(보행·균형·관절·근력)',
  작업: '작업치료(일상동작·인지·소근육)',
}
