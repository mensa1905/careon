/* ────────────────────────────────────────────────────────────
 * 공개 시연용 가상 인명 — 내부 id는 그대로 두고 화면에 보이는 이름만 바꾼다.
 *  · 저장본·기록은 수급자·보호자·직원을 id(어1·보1·직1)로 가리킨다. id를 바꾸면
 *    지난 기록과 서명·편철 참조가 끊기므로 id는 고정하고 이름만 가상 인명으로 둔다.
 *  · 실제 아름다운요양원 어르신·직원·보호자의 실명은 쓰지 않는다(공개 시연 원칙).
 *  · 김병조(시설장)·이상훈(대표)은 사용자가 직접 쓰는 관리자 계정이라 그대로 둔다.
 * ──────────────────────────────────────────────────────────── */

export const PEOPLE_NAME: Record<string, string> = {
  /* 수급자 */
  어1: '김영수',
  어2: '박종수',
  어3: '이만복',
  어4: '최순자',
  어5: '박영희',
  어6: '정재식',
  어7: '이정숙',
  어8: '강두식',
  어9: '윤옥순',
  어10: '김상우',
  /* 보호자 */
  보1: '김상현',
  보2: '박지훈',
  보3: '이덕수',
  보4: '최미경',
  보5: '김태호',
  보6: '정민수',
  보7: '이선영',
  보8: '강현우',
  보9: '윤성호',
  보10: '김상우 보호자',
  /* 직원(직1·직2는 사용자가 지정한 관리자 이름) */
  직1: '김병조',
  직2: '이상훈',
  직3: '김미숙',
  직4: '이영자',
  직5: '박선미',
  직6: '최은정',
  직7: '한정희',
}

/** 예전 저장본에 이름으로 남아 있는 값인가(어1 · 보1 · 직1 · 요양보호사1 · 조리원1) */
export function isLegacyName(v?: string): boolean {
  const s = (v ?? '').trim()
  return /^[어보직]\d{1,2}$/.test(s) || /^요양보호사[1-9]$/.test(s) || /^조리원[1-9]$/.test(s)
}

/** id → 보이는 이름(모르는 id는 그대로) */
export function personNameOf(id?: string): string {
  if (!id) return ''
  return PEOPLE_NAME[id] ?? id
}

/** 글 안에 섞인 예전 표시 이름(어2 · 보1(자) 등)을 가상 이름으로 바꾼다 */
export function withPeopleNames(text: string): string {
  return text.replace(/([어보직])(\d{1,2})/g, (m) => PEOPLE_NAME[m] ?? m)
}

/** 예전에 쓰던 직원 표시 이름(요양보호사1 …) → 지금 이름 */
export function legacyStaffNameOf(staffId: string, name?: string): string | undefined {
  if (!isLegacyName(name)) return undefined
  return PEOPLE_NAME[staffId]
}
