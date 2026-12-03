import type { ShiftSymbol, Staff } from './types'

/* ────────────────────────────────────────────────────────────
 * 6-2 근무일정표 · 6-4 출퇴근이 함께 쓰는 근무시간 기준
 *  2026-12-01 사용자 확정값
 *   · 주간 근무자  09:00~18:00 · 휴게 1시간 → 공단인정 8시간
 *   · 조리원       07:00~16:00 · 휴게 1시간 → 공단인정 8시간
 *   · 퐁당당       09:00~익일 09:00(24시간 체류) · 휴게 7시간
 *                  (주간 휴게 6시간 + 야간 휴게 1시간) → 공단인정 17시간
 *                  = 주간 10시간 + 야간 7시간
 * ──────────────────────────────────────────────────────────── */

export interface ShiftMeta {
  label: string
  /** 달력 칸에서 쓰는 한 글자 표기 */
  short: string
  /** 공단인정 근무시간 */
  hours: number
  /** 공단 기준 주간 근무시간(야간 22:00~06:00 제외) */
  day: number
  night: number
  time: string
  /** 계획 근무 출근·퇴근 시각 */
  start: string
  end: string
  /** 퇴근이 다음 날인 근무(◉ 24시간 근무 등) */
  overnight: boolean
  /** 휴게시간(시간 단위) */
  breakHours: number
  /** 휴게시간 표기 */
  breakText: string
}

/** 기호별 기본 기준 — 조리원의 주간(○)만 직책에 따라 아래 COOK_META로 바뀐다 */
export const BASE_SHIFT_META: Record<ShiftSymbol, ShiftMeta> = {
  '○': {
    label: '주간',
    short: '주',
    hours: 8,
    day: 8,
    night: 0,
    time: '09:00~18:00',
    start: '09:00',
    end: '18:00',
    overnight: false,
    breakHours: 1,
    breakText: '1h',
  },
  '●': {
    label: '야간',
    short: '야',
    hours: 16,
    day: 8,
    night: 8,
    time: '17:00~09:00',
    start: '17:00',
    end: '09:00',
    overnight: true,
    breakHours: 0,
    breakText: '—',
  },
  '◉': {
    label: '24시간 근무',
    short: '당',
    hours: 17,
    day: 10,
    night: 7,
    time: '09:00~익일 09:00',
    start: '09:00',
    end: '09:00',
    overnight: true,
    breakHours: 7,
    breakText: '7h(주간 6h·야간 1h)',
  },
  '◐': {
    label: '전일야간',
    short: '전',
    hours: 8,
    day: 0,
    night: 8,
    time: '21:00~06:00',
    start: '21:00',
    end: '06:00',
    overnight: true,
    breakHours: 0,
    breakText: '—',
  },
  '△': {
    label: '반차',
    short: '반',
    hours: 4,
    day: 4,
    night: 0,
    time: '09:00~13:00',
    start: '09:00',
    end: '13:00',
    overnight: false,
    breakHours: 0,
    breakText: '—',
  },
  'Ⅹ': { label: '휴가', short: '휴', hours: 0, day: 0, night: 0, time: '―', start: '', end: '', overnight: false, breakHours: 0, breakText: '—' },
  '―': { label: '휴무', short: '−', hours: 0, day: 0, night: 0, time: '―', start: '', end: '', overnight: false, breakHours: 0, breakText: '—' },
}

/** 조리원의 주간(○) — 07:00~16:00, 휴게 1시간, 인정 8시간 */
export const COOK_META: ShiftMeta = {
  label: '주간(조리원)',
  short: '주',
  hours: 8,
  day: 8,
  night: 0,
  time: '07:00~16:00',
  start: '07:00',
  end: '16:00',
  overnight: false,
  breakHours: 1,
  breakText: '1h',
}

/** 직책에 조리원이 있는가 */
export const isCook = (s?: Pick<Staff, 'roles'> | null) => !!s?.roles?.includes('조리원')

/** 직원별 기호 기준 — 조리원의 ○만 07:00~16:00으로 바뀐다 */
export function shiftMetaOf(staff: Pick<Staff, 'roles'> | undefined | null, sym: ShiftSymbol): ShiftMeta {
  if (sym === '○' && isCook(staff)) return COOK_META
  return BASE_SHIFT_META[sym]
}

/** 기호별 공단인정시간 — 여러 화면의 합계 계산용 */
export const SHIFT_HOURS: Record<ShiftSymbol, number> = {
  '○': BASE_SHIFT_META['○'].hours,
  '●': BASE_SHIFT_META['●'].hours,
  '◉': BASE_SHIFT_META['◉'].hours,
  '◐': BASE_SHIFT_META['◐'].hours,
  '△': BASE_SHIFT_META['△'].hours,
  'Ⅹ': 0,
  '―': 0,
}

/** 근무형태 안내 문구 — 6-2 범례·인쇄본·6-4 안내줄이 같은 문장을 쓴다 */
export const SHIFT_LEGEND_TEXT =
  '○ 주간(09:00~18:00, 휴게 1h, 인정 8h) · ● 야간(17:00~09:00, 16h) · ◉ 24시간 근무(09:00~익일 09:00, 휴게 7h=주간 6h+야간 1h, 인정 17h) · ◐ 전일야간(21:00~06:00, 8h) · △ 반차(4h) · Ⅹ 휴가 · ― 휴무'

/** 조리원·퐁당당처럼 기본과 다른 기준을 쓰는 직원 안내 */
export const STAFF_HOURS_TEXT = '조리원 주간은 07:00~16:00(휴게 1h, 인정 8h) · 퐁당당(◉)은 24시간 체류 중 휴게 7h(주간 6h·야간 1h)를 뺀 17h 인정'

export interface PlanHours {
  in: string
  out: string
  /** 공단인정 근무시간 */
  hours: number
  /** 휴게시간 */
  breakHours: number
  /** 야간(22:00~06:00) 시간 포함 여부 */
  night: boolean
  overnight: boolean
  time: string
  breakText: string
}

/** 6-4 계획 근무 — 직원·기호로 시각·인정시간·휴게를 함께 돌려준다 */
export function planOfStaff(staff: Pick<Staff, 'roles'> | undefined | null, sym: ShiftSymbol): PlanHours | null {
  const m = shiftMetaOf(staff, sym)
  if (!m.hours) return null
  return {
    in: m.start,
    out: m.end,
    hours: m.hours,
    breakHours: m.breakHours,
    night: m.night > 0,
    overnight: m.overnight,
    time: m.time,
    breakText: m.breakText,
  }
}
