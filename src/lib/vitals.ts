import type { AppState, Vitals } from './types'
import { addDays } from './date'

/* ────────────────────────────────────────────────────────────
 * 3-1 활력징후 — 직전 측정값과 정상범위 안내
 *  · 현장 태블릿에서 「직전 값」을 흐린 글씨로 보여 주고,
 *    정상범위를 벗어난 값은 저장 전부터 붉게 표시한다.
 *  · 판정 기준은 화면(2-1-2·3-1)이 쓰던 값 그대로 —
 *    수축기 140 이상·90 이하, 이완기 90 이상·50 이하,
 *    체온 37.3℃ 이상·35.0℃ 이하, 맥박 100 이상·55 이하,
 *    혈당 180 이상·70 이하, 호흡 25 이상.
 * ──────────────────────────────────────────────────────────── */

/** 값 하나가 정상범위를 벗어났는지 — 화면 전체 경고(ABNORMAL)와 같은 기준 */
export function vitalIssues(v: Vitals): string[] {
  const out: string[] = []
  const [sysRaw, diaRaw] = (v.bp ?? '').split('/')
  const sys = Number(sysRaw)
  const dia = Number(diaRaw)
  if (sysRaw?.trim()) {
    if (sys >= 140) out.push(`수축기 ${sys} — 정상 90~139`)
    else if (sys <= 90 && sys > 0) out.push(`수축기 ${sys} — 정상 90~139`)
  }
  if (diaRaw?.trim()) {
    if (dia >= 90) out.push(`이완기 ${dia} — 정상 50~89`)
    else if (dia <= 50 && dia > 0) out.push(`이완기 ${dia} — 정상 50~89`)
  }
  const num = (s?: string) => {
    const n = Number((s ?? '').trim())
    return (s ?? '').trim() && Number.isFinite(n) ? n : NaN
  }
  const temp = num(v.temp)
  if (!Number.isNaN(temp) && (temp >= 37.3 || temp <= 35.0)) out.push(`체온 ${v.temp}℃ — 정상 35.0~37.2`)
  const pulse = num(v.pulse)
  if (!Number.isNaN(pulse) && (pulse >= 100 || pulse <= 55)) out.push(`맥박 ${v.pulse} — 정상 56~99`)
  const sugar = num(v.sugar)
  if (!Number.isNaN(sugar) && (sugar >= 180 || sugar <= 70)) out.push(`혈당 ${v.sugar} — 정상 71~179`)
  const breath = num(v.breath)
  if (!Number.isNaN(breath) && (breath >= 25 || breath <= 9)) out.push(`호흡 ${v.breath} — 정상 10~24`)
  return out
}

/** 한 줄 경고 문구 — 값이 없으면 빈 문자열 */
export function vitalWarning(v: Vitals): string {
  const issues = vitalIssues(v)
  return issues.length ? issues.join(' · ') : ''
}

/** 그 주 안에서 가장 최근에 잰 값 — 입력칸의 흐린 「직전」 글씨에 쓴다 */
export function vitalPrev(state: AppState, rid: string, date: string, slot: number): Vitals | null {
  /* ① 같은 날 앞선 회차 */
  const sameDay = state.nurse[`${rid}|${date}`]?.vitals ?? []
  for (let i = slot - 1; i >= 0; i--) {
    const v = sameDay[i]
    if (v && hasValue(v)) return v
  }
  /* ② 지난 14일 중 가장 최근 회차(뒤 회차부터) */
  for (let d = 1; d <= 14; d++) {
    const day = state.nurse[`${rid}|${addDays(date, -d)}`]
    if (!day?.vitals) continue
    for (let i = day.vitals.length - 1; i >= 0; i--) {
      const v = day.vitals[i]
      if (v && hasValue(v)) return v
    }
  }
  return null
}

export function hasValue(v?: Vitals | null): boolean {
  if (!v) return false
  return !!(v.bp || v.pulse || v.temp || v.breath || v.sugar || v.weight)
}

/** 입력칸 placeholder — 직전 값이 있으면 「직전 120/80」처럼 보여 준다 */
export function prevPlaceholder(prev: Vitals | null, key: keyof Vitals, fallback = ''): string {
  const val = prev?.[key]
  return val ? `직전 ${val}` : fallback
}
