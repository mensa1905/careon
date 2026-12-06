import { hasRole, rolesTextOf } from './permissions'
import type { AppState, ShiftSymbol } from './types'

/* ───────────────────────────────────────────────────────────
 * 5-2 근무일정표 → 기록지 제공자(작성자) 연결
 *  · 그날의 주간(○)·야간(●)·24시간 근무(◉)·전일야간(◐)·반차(△)를 근무로 본다.
 *  · 기록지 작성자 선택은 당일 근무자를 먼저 보여 주고, 휴무·미배치를 표시한다.
 * ──────────────────────────────────────────────────────────── */

export const SHIFT_LABEL: Record<ShiftSymbol, string> = {
  '○': '주간',
  '●': '야간',
  '◉': '24시간 근무',
  '◐': '전일야간',
  '△': '반차',
  'Ⅹ': '휴가',
  '―': '휴무',
}

export const isWorkingShift = (s?: ShiftSymbol) => s === '○' || s === '●' || s === '◉' || s === '◐' || s === '△'

export interface RosterPerson {
  id: string
  name: string
  role: string
  sym: ShiftSymbol
  label: string
  working: boolean
}

/** 그날 5-2 근무일정표 한 줄 — 배치가 없는 직원은 '―(미배치)'로 나온다. */
export function shiftOfStaff(state: AppState, staffId: string, date: string): ShiftSymbol {
  return state.shifts[staffId]?.[date] ?? '―'
}

export function rosterOf(state: AppState, date: string): RosterPerson[] {
  return state.staff.map((s) => {
    const sym = shiftOfStaff(state, s.id, date)
    return { id: s.id, name: s.name, role: rolesTextOf(s), sym, label: SHIFT_LABEL[sym] ?? '미배치', working: isWorkingShift(sym) }
  })
}

export const workingOn = (state: AppState, date: string) => rosterOf(state, date).filter((p) => p.working)

export const offOn = (state: AppState, date: string) => rosterOf(state, date).filter((p) => !p.working)

/** 기록 날짜에 이 직원이 근무인가 — 5-2 근무일정표에 그 날짜 칸이 없으면 null(판단 불가)
 *  · '칸이 아예 없는 경우'를 휴무로 단정하면, 근무표를 반만 짜 둔 달에 모든 서명이 막힌다.
 *    그래서 명시적으로 휴무(―)·휴가(Ⅹ)로 적힌 날만 근무 아님으로 본다. */
export function dutyOf(state: AppState, staffId: string, date: string): boolean | null {
  const map = state.shifts[staffId]
  if (!map || !(date in map)) return null
  return isWorkingShift(map[date])
}

/** 화면에 한 줄로 보여 줄 근무 요약 — "주간 직4·직5 · 야간 직6" */
export function rosterLine(state: AppState, date: string): string {
  const on = workingOn(state, date)
  if (!on.length) return '5-2 근무일정표에 이 날짜 근무자가 없습니다(미배치)'
  const groups: { label: string; names: string[] }[] = []
  on.forEach((p) => {
    const g = groups.find((x) => x.label === p.label)
    if (g) g.names.push(p.name)
    else groups.push({ label: p.label, names: [p.name] })
  })
  return groups.map((g) => `${g.label} ${g.names.join('·')}`).join(' · ')
}

/** 영역 성격에 맞는 기본 제공자 — 간호 영역은 간호조무사·물리 영역은 물리치료사를 먼저 본다. */
const AREA_ROLE: Record<string, string[]> = {
  health: ['간호조무사', '간호사', '요양보호사'],
  func: ['물리치료사', '요양보호사'],
  cog: ['사회복지사', '요양보호사'],
  body: ['요양보호사'],
}

export function suggestWriter(state: AppState, date: string, area: string): string {
  const on = workingOn(state, date)
  const prefer = AREA_ROLE[area] ?? ['요양보호사']
  for (const role of prefer) {
    const hit = on.find((p) => {
      const st = state.staff.find((x) => x.id === p.id)
      return !!st && hasRole(st, role)
    })
    if (hit) return hit.id
  }
  return on[0]?.id ?? state.staff[0]?.id ?? ''
}

/** 선택한 사람이 그날 무슨 근무인지 — 기록지 작성자 칸의 안내 문구 */
export function writerNote(state: AppState, staffId: string, date: string): { label: string; working: boolean; sym: ShiftSymbol } {
  const sym = shiftOfStaff(state, staffId, date)
  return { label: SHIFT_LABEL[sym] ?? '미배치', working: isWorkingShift(sym), sym }
}
