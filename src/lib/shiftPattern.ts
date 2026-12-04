import type { ShiftSymbol } from './types'
import { isHoliday } from '../data/holidays'

/* ────────────────────────────────────────────────────────────
 * 5-2 근무일정표 — 일괄등록(패턴) 계산
 *  · 퐁당당(24시간 근무 ◉ 1일 → 휴무 ― 2일)은 '그 달 1일'이 아니라 날짜의 절대 일수로
 *    위상을 잡는다. 그래야 11월 → 12월 → 1월로 넘어가도 3일 순환이 끊기지 않고,
 *    기본 시연 근무표(seed)와도 같은 위상이 된다.
 *  · 주간 5일·2교대도 달력 주(월~일)의 절대 주차로 위상을 잡아 달이 바뀌어도 이어진다.
 *  · 공휴일은 '공휴일도 근무'를 고르지 않으면 휴무(―)로 비운다 — 요양원은 365일
 *    돌아가므로 기본값은 '근무'(false)로 두고, 사무·조리처럼 공휴일에 쉬는 자리만 끈다.
 * ──────────────────────────────────────────────────────────── */

export type PatternId = 'pong3' | 'week5' | 'shift2' | 'clear'

export interface PatternOption {
  /** 공휴일을 휴무(―)로 비울지 — 기본은 근무 */
  holidayOff?: boolean
  /** 같은 패턴을 여러 명에게 줄 때 하루씩 어긋나게 하는 위상(0·1·2) */
  offset?: number
}

/** 날짜의 절대 일수(1970-01-01 기준) — 달·해가 바뀌어도 이어진다 */
export function absDay(date: string): number {
  const t = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(t) ? 0 : Math.floor(t / 86400000)
}

/** 퐁당당 위상 — 0이면 그 날 24시간 근무(◉), 1·2는 휴무(―) */
export function pongPhase(date: string, offset = 0): number {
  return ((((absDay(date) % 3) + 3) % 3) + offset) % 3
}

/** 월~일 기준 절대 주차 — 2교대의 주/야간을 달이 바뀌어도 이어 준다 */
export function absWeek(date: string): number {
  /* 1970-01-01은 목요일 — 월요일 시작 주에 맞춰 4일을 더한다 */
  return Math.floor((absDay(date) + 4) / 7)
}

const dow = (date: string) => new Date(`${date}T00:00:00`).getDay()

/** 패턴 한 칸 — 직원 위상(offset)까지 반영한 기호 */
export function patternCell(pattern: PatternId, date: string, opt: PatternOption = {}): ShiftSymbol {
  const off = opt.offset ?? 0
  const weekend = dow(date) === 0 || dow(date) === 6
  if (pattern === 'clear') return '―'
  if (pattern === 'pong3') return pongPhase(date, off) === 0 ? '◉' : '―'
  if (pattern === 'week5') {
    if (weekend) return '―'
    if (opt.holidayOff && isHoliday(date)) return '―'
    return '○'
  }
  /* 2교대 — 한 주 주간(○), 다음 주 야간(●). 주말은 휴무 */
  if (weekend) return '―'
  if (opt.holidayOff && isHoliday(date)) return '―'
  return absWeek(date) % 2 === 0 ? '○' : '●'
}

/** 한 사람의 한 달치 — 미리보기와 실제 적용이 같은 함수를 쓴다 */
export function patternMonth(pattern: PatternId, dates: string[], opt: PatternOption = {}): Record<string, ShiftSymbol> {
  const map: Record<string, ShiftSymbol> = {}
  dates.forEach((d) => {
    map[d] = patternCell(pattern, d, opt)
  })
  return map
}

/** 그 달 24시간 근무(◉) 일수·인정시간 — 미리보기 요약 */
export function patternSummary(map: Record<string, ShiftSymbol>) {
  let duty = 0
  let work = 0
  let off = 0
  let holidayWork = 0
  Object.entries(map).forEach(([d, s]) => {
    if (s === '◉') duty += 1
    else if (s !== '―') work += 1
    else off += 1
    if (s !== '―' && isHoliday(d)) holidayWork += 1
  })
  return { duty, work, off, holidayWork }
}
