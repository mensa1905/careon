import { useEffect } from 'react'
import { todayISO } from './date'
import type { AppState, Resident } from './types'

/* ────────────────────────────────────────────────────────────
 * 입소일 기준 날짜 점검
 *  · 감염병 건강진단(3-2)·각종 의료서류(3-3)는 입소일 이전(≤ 입소일)에 받아 두면 정상이며,
 *    입소일 이후로 적힌 건만 경고한다(며칠 전이든 상관없다).
 *  · 낙상·욕창·인지·간호사정(3-4-1~4)과 욕구사정(1-1-4)은 입소일을 기본 작성일로 두고,
 *    입소일 이후로 적히면 역전 경고를 띄운다. 단, 욕구사정은 「신규」 회차만 —
 *    「재사정」·「상태변화」는 입소일 이후가 정상이므로 경고하지 않는다.
 *  · 낙상·욕창·인지 검사는 욕구사정보다 늦을 수 없다(같은 날 또는 그 이전).
 *  · 위반은 일일현황판 「오늘의 누락·미작성」과 시설장 확인 줄에 함께 모인다.
 * ──────────────────────────────────────────────────────────── */

export type DateLevel = 'ok' | 'warn' | 'none'

export interface DateCheck {
  level: DateLevel
  message: string
}

export const DOC_DATES: { screen: string; record: string; no: string; label: string; dateLabel?: string; orderBefore?: string }[] = [
  { screen: 'nurse-contagion', record: 'nurse-checkup', no: '3-2', label: '감염병 건강진단', dateLabel: '검진일' },
  { screen: 'nurse-meddocs', record: 'nurse-meddocs', no: '3-3', label: '진단서·의료서류', dateLabel: '발급일' },
  { screen: 'nurse-fall', record: 'nurse-fall', no: '3-4-1', label: '낙상위험도', orderBefore: 'assess' },
  { screen: 'nurse-braden', record: 'nurse-braden', no: '3-4-2', label: '욕창위험도', orderBefore: 'assess' },
  { screen: 'nurse-cog', record: 'nurse-cog', no: '3-4-3', label: '인지기능(K-MMSE)', orderBefore: 'assess' },
  { screen: 'nurse-need', record: 'nurse-need', no: '3-4-4', label: '수급자간호사정' },
]

export function admitDateOf(state: AppState, rid: string): string {
  return state.residents.find((r) => r.id === rid)?.admitDate ?? ''
}

/** 날짜(YYYY-MM-DD)와 입소일 비교 — 입소일 이후일 때만 경고(입소일 당일·이전은 정상) */
export function dateVsAdmit(date: string, admit: string, opts?: { label?: string }): DateCheck {
  if (!date) return { level: 'none', message: '' }
  if (!admit) return { level: 'none', message: '' }
  const label = opts?.label ?? '작성일'
  if (date > admit) {
    return {
      level: 'warn',
      message: `${label} ${date}이(가) 입소일(${admit}) 이후입니다. 입소일 이전(당일 포함) 서류인지 확인해 주세요.`,
    }
  }
  return { level: 'ok', message: '' }
}

/** 입소일 기준 기본 날짜 — 입소일 이전(당일 포함)이면 정상이므로 입소일을 기본값으로 쓴다 */
export function admitDefaultDate(resident: Resident | undefined): string {
  return resident?.admitDate || todayISO()
}

/** 욕구사정 작성일(가장 최근 회차) */
export function assessDateOf(state: AppState, rid: string, year?: number): string {
  const rounds = state.assessments?.[rid] ?? []
  const list = year ? rounds.filter((r) => r.year === year) : rounds
  return [...list].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).at(-1)?.date ?? ''
}

export interface AdmitIssue {
  rid: string
  name: string
  screen: string
  no: string
  label: string
  date: string
  admitDate: string
  message: string
  kind: 'after' | 'order'
}

/** 저장본 전체에서 입소일·순서가 어긋난 기록을 모은다 */
export function collectAdmitIssues(state: AppState): AdmitIssue[] {
  const out: AdmitIssue[] = []
  const alive = state.residents.filter((r) => r.status !== '퇴소')
  for (const r of alive) {
    const admit = r.admitDate
    if (!admit) continue
    const assess = assessDateOf(state, r.id)
    for (const doc of DOC_DATES) {
      const rows = (state.records?.[doc.record] ?? []).filter((x) => x.rid === r.id)
      for (const row of rows) {
        const date = row?.values?.date ?? ''
        if (!date) continue
        const c = dateVsAdmit(date, admit, { label: doc.dateLabel ?? '작성일' })
        if (c.level === 'warn') {
          out.push({ rid: r.id, name: r.name, screen: doc.screen, no: doc.no, label: doc.label, date, admitDate: admit, message: c.message, kind: 'after' })
          continue
        }
        if (doc.orderBefore === 'assess' && assess && date > assess) {
          out.push({
            rid: r.id,
            name: r.name,
            screen: doc.screen,
            no: doc.no,
            label: doc.label,
            date,
            admitDate: admit,
            message: `${doc.label} ${date}이(가) 욕구사정(${assess})보다 늦습니다. 욕구사정 이전에 완료해야 합니다.`,
            kind: 'order',
          })
        }
      }
    }
    for (const round of state.assessments?.[r.id] ?? []) {
      /* 재사정·상태변화 회차는 입소일 이후 날짜가 정상 — 입소일 경고는 신규 회차에만 */
      if ((round.reason ?? '신규') !== '신규') continue
      if (round.date && round.date > admit) {
        out.push({
          rid: r.id,
          name: r.name,
          screen: 'binder-4',
          no: '1-1-4',
          label: '종합적 욕구사정',
          date: round.date,
          admitDate: admit,
          message: `욕구사정 ${round.date}이(가) 입소일(${admit}) 이후입니다.`,
          kind: 'after',
        })
      }
    }
  }
  return out
}

/** 날짜 입력이 비어 있으면 입소일을 기본값으로 채운다(수정 모드 진입 시) */
export function useAdmitDateDefault(
  resident: Resident | undefined,
  editing: boolean,
  date: string,
  setDate: (v: string) => void,
) {
  const admit = resident?.admitDate ?? ''
  useEffect(() => {
    if (editing && !date && admit) setDate(admit)
  }, [editing, date, admit, setDate])
}
