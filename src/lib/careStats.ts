import type { AppState, AnnualHealth } from './types'
import { addDays, todayISO } from './date'

/* ────────────────────────────────────────────────────────────
 * 평가 지표 35·36·37의 자동 집계 — 화면에 적힌 기록에서 바로 읽는다.
 *   35 체중관리      : 3-1 간호일지 체중칸 + 활력 측정값 → 1개월 5%·6개월 10% 급감
 *   36 백신 접종률   : 1-7 연간 현황(어르신, 3-7-1에서 입력) + 5-5 직원 접종(직원)
 *   37 욕창 치유율   : 3-6 욕창발생 관리·처치 기록 → 치유 건수 ÷ 전체 발생 건수
 *  · 값은 저장본(state)에서만 계산한다 — 화면에서 따로 적게 하지 않는다.
 * ──────────────────────────────────────────────────────────── */

/* ══════════════ 36 백신 접종률 ══════════════ */

export const VAC_KEYS = ['flu', 'covid', 'etc'] as const
export type VacKey = (typeof VAC_KEYS)[number]
export const VAC_NAME: Record<VacKey, string> = { flu: '독감(인플루엔자)', covid: '코로나19', etc: '기타' }
export const VAC_SHORT: Record<VacKey, string> = { flu: '독감', covid: '코로나19', etc: '기타' }

export interface VacEntry {
  /** '접종' · '미접종' · '' (아직 확인 전) */
  state: '접종' | '미접종' | ''
  date: string
  /** 기타 접종 이름 */
  name?: string
}

/** 어르신 1명의 백신 한 종류 — 1-7 연간 현황(연도별)을 읽는다 */
export function residentVac(state: AppState, rid: string, year: string, k: VacKey): VacEntry {
  const a: AnnualHealth | undefined = state.annuals?.[`${year}|${rid}`]
  if (!a) return { state: '', date: '' }
  if (k === 'flu') return normalize(a.fluState, a.fluDate)
  if (k === 'covid') return normalize(a.covidState, a.covidDate)
  return { ...normalize(a.etcState, a.etcDate), name: a.etcName ?? '' }
}

function normalize(st: string | undefined, date: string | undefined): VacEntry {
  const d = (date ?? '').trim()
  if (st === '접종') return { state: '접종', date: d }
  if (st === '미접종') return { state: '미접종', date: '' }
  return d ? { state: '접종', date: d } : { state: '', date: '' }
}

/** 직원 1명의 백신 한 종류 — `staff-vaccine` 기록(직원·연도 1건) */
export function staffVac(state: AppState, staffId: string, year: string, k: VacKey): VacEntry {
  const row = (state.records?.['staff-vaccine'] ?? []).find((r) => r.values.staff === staffId && r.values.year === year)
  if (!row) return { state: '', date: '' }
  const v = row.values
  const st = k === 'flu' ? v.flu : k === 'covid' ? v.covid : v.etc
  const date = k === 'flu' ? v.fluDate : k === 'covid' ? v.covidDate : v.etcDate
  return { ...normalize(st, date), name: k === 'etc' ? (v.etcName ?? '') : '' }
}

export interface VacTally {
  /** 대상 인원 */
  total: number
  /** 접종 인원 */
  done: number
  /** 미접종(명시적으로 미접종으로 남긴 사람 + 확인 전) */
  missing: { id: string; name: string }[]
  /** 확인 전(아직 아무 값도 없는 사람) */
  unknown: { id: string; name: string }[]
  pct: number
}

const tallyOf = (targets: { id: string; name: string }[], get: (id: string) => VacEntry): VacTally => {
  let done = 0
  const missing: { id: string; name: string }[] = []
  const unknown: { id: string; name: string }[] = []
  for (const t of targets) {
    const e = get(t.id)
    if (e.state === '접종') done += 1
    else if (e.state === '미접종') missing.push(t)
    else unknown.push(t)
  }
  return { total: targets.length, done, missing, unknown, pct: targets.length ? Math.round((done / targets.length) * 100) : 0 }
}

export interface VaccineTally {
  year: string
  residents: Record<VacKey, VacTally>
  staff: Record<VacKey, VacTally>
  residentCount: number
  staffCount: number
  /** 세 백신 모두 아무 기록도 없는 사람 — 접종률 분모에만 잡히고 있는 맨몸 */
  residentNoRecord: { id: string; name: string }[]
  staffNoRecord: { id: string; name: string }[]
}

/** 36번 자동 집계 — 어르신·직원 × 독감·코로나19·기타 */
export function vaccineTally(state: AppState, year = todayISO().slice(0, 4)): VaccineTally {
  const residents = (state.residents ?? [])
    .filter((r) => r.status !== '퇴소')
    .map((r) => ({ id: r.id, name: r.name }))
  const staff = (state.staff ?? []).map((s) => ({ id: s.id, name: s.name }))
  return {
    year,
    residents: {
      flu: tallyOf(residents, (id) => residentVac(state, id, year, 'flu')),
      covid: tallyOf(residents, (id) => residentVac(state, id, year, 'covid')),
      etc: tallyOf(residents, (id) => residentVac(state, id, year, 'etc')),
    },
    staff: {
      flu: tallyOf(staff, (id) => staffVac(state, id, year, 'flu')),
      covid: tallyOf(staff, (id) => staffVac(state, id, year, 'covid')),
      etc: tallyOf(staff, (id) => staffVac(state, id, year, 'etc')),
    },
    residentCount: residents.length,
    staffCount: staff.length,
    residentNoRecord: residents.filter((t) => VAC_KEYS.every((k) => !residentVac(state, t.id, year, k).state)),
    staffNoRecord: staff.filter((t) => VAC_KEYS.every((k) => !staffVac(state, t.id, year, k).state)),
  }
}

/* ══════════════ 35 체중관리 ══════════════ */

export interface WeightPoint {
  date: string
  kg: number
}

/** 어르신 1명의 체중 측정값 — 3-1 간호일지 주간 체중칸 + 활력(체중) 기록 */
export function weightSeries(state: AppState, rid: string): WeightPoint[] {
  const out: WeightPoint[] = []
  Object.entries(state.nurseWeek ?? {}).forEach(([key, w]) => {
    if (!key.startsWith(`${rid}|`)) return
    Object.entries(w.cells ?? {}).forEach(([date, row]) => {
      const kg = Number((row?.weight ?? '').replace(/[^\d.]/g, ''))
      if (kg > 0) out.push({ date, kg })
    })
  })
  Object.entries(state.nurse ?? {}).forEach(([key, day]) => {
    if (!key.startsWith(`${rid}|`)) return
    ;(day.vitals ?? []).forEach((v) => {
      const kg = Number((v.weight ?? '').replace(/[^\d.]/g, ''))
      if (kg > 0) out.push({ date: day.date, kg })
    })
  })
  /* 같은 날짜는 나중 값 하나만 */
  const byDate = new Map<string, number>()
  out.forEach((p) => byDate.set(p.date, p.kg))
  return [...byDate.entries()].map(([date, kg]) => ({ date, kg })).sort((a, b) => a.date.localeCompare(b.date))
}

export interface WeightLoss {
  series: WeightPoint[]
  last?: WeightPoint
  /** 1개월(30일) 전에 가장 가까운 측정값 */
  prev30?: WeightPoint
  /** 6개월(180일) 전에 가장 가까운 측정값 */
  prev180?: WeightPoint
  pct30: number | null
  pct180: number | null
  warn30: boolean
  warn180: boolean
}

export function weightLoss(state: AppState, rid: string): WeightLoss {
  const series = weightSeries(state, rid)
  const last = series.at(-1)
  const before = (days: number) => {
    if (!last) return undefined
    const line = addDays(last.date, -days)
    /* 그 선 이전(또는 당일) 측정값 중 가장 최근 — 없으면 비교하지 않는다 */
    return series.filter((p) => p.date <= line && p.date < last.date).at(-1)
  }
  const prev30 = before(25)
  const prev180 = before(150)
  const pct = (from?: WeightPoint) => (from && last ? ((last.kg - from.kg) / from.kg) * 100 : null)
  const pct30 = pct(prev30)
  const pct180 = pct(prev180)
  return {
    series,
    last,
    prev30,
    prev180,
    pct30,
    pct180,
    warn30: pct30 !== null && pct30 <= -5,
    warn180: pct180 !== null && pct180 <= -10,
  }
}

/* ══════════════ 37 욕창 치유율 ══════════════ */

export interface WoundCase {
  rid: string
  name: string
  site: string
  /** 발생일 — 같은 부위 첫 기록 */
  onset: string
  /** 단계(깊이) — 가장 최근 기록 */
  stage: string
  /** 조치내용 — 첫 기록 */
  care: string
  /** 치유(마감)일 — 비어 있으면 치료 중 */
  healedDate: string
  /** 발생일 → 치유일 소요일 */
  days: number | null
  healed: boolean
  /** 그 부위에 남긴 기록 수 */
  records: number
}

const dayDiff = (from: string, to: string) => {
  if (!from || !to) return null
  const a = new Date(`${from}T00:00:00`).getTime()
  const b = new Date(`${to}T00:00:00`).getTime()
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.max(0, Math.round((b - a) / 86400000))
}

/** 3-6 욕창발생 관리·처치 기록 → 욕창 1건(발생부위) 단위로 묶는다 */
export function woundCases(state: AppState): WoundCase[] {
  const rows = (state.records?.['nurse-wound'] ?? []).filter((r) => (r.values.date ?? '').trim())
  const groups = new Map<string, typeof rows>()
  rows.forEach((r) => {
    const site = (r.values.site ?? '').trim() || '부위 미기재'
    const key = `${r.rid ?? ''}|${site}`
    const list = groups.get(key) ?? []
    list.push(r)
    groups.set(key, list)
  })
  const nameOf = (rid?: string) => state.residents.find((r) => r.id === rid)?.name ?? rid ?? '—'
  const out: WoundCase[] = []
  groups.forEach((list, key) => {
    const [rid, site] = key.split('|')
    const sorted = [...list].sort((a, b) => (a.values.date ?? '').localeCompare(b.values.date ?? ''))
    const onset = sorted[0].values.date ?? ''
    const healedDate = sorted.map((r) => r.values.healed ?? '').filter(Boolean).sort()[0] ?? ''
    const latest = sorted.at(-1)
    out.push({
      rid,
      name: nameOf(rid),
      site,
      onset,
      stage: latest?.values.depth ?? '',
      care: sorted[0].values.care ?? '',
      healedDate,
      days: healedDate ? dayDiff(onset, healedDate) : null,
      healed: !!healedDate,
      records: sorted.length,
    })
  })
  return out.sort((a, b) => a.onset.localeCompare(b.onset))
}

export interface HealSummary {
  total: number
  healed: number
  pct: number
  avgDays: number | null
  ongoing: WoundCase[]
}

export function healSummary(cases: WoundCase[]): HealSummary {
  const healed = cases.filter((c) => c.healed)
  const days = healed.map((c) => c.days).filter((d): d is number => d !== null)
  return {
    total: cases.length,
    healed: healed.length,
    pct: cases.length ? Math.round((healed.length / cases.length) * 1000) / 10 : 0,
    avgDays: days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null,
    ongoing: cases.filter((c) => !c.healed),
  }
}
