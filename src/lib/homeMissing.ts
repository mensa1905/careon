import type { AppState, ScreenKey } from './types'
import { addDays, startOfWeek } from './date'
import { closingOf } from './office'
import { medDoseDue } from './medPlan'
import { positionStatus } from './positionCheck'
import { DAY_CUTOFF, closeDue, mealPhaseText, nextMeal, passedAt } from './dayClock'

/** 화면에 쓰는 날짜 — 좁은 칸에서 하이픈 뒤로 줄바꿈되지 않게 점으로 */
const dot = (iso: string) => iso.replaceAll('-', '.')

/* ────────────────────────────────────────────────────────────
 * 홈 「누락·미작성」 — 하루 기록을 급여제공 시간대에 맞춰 센다.
 *
 *  · 'missing'  : 지금 시각 기준으로 이미 작성했어야 하는데 비어 있는 것
 *  · 'upcoming' : 아직 그 시각이 오지 않아 '예정'인 것(누락으로 세지 않음)
 *
 *  화면(Home)은 missing 만 건수로 세고, upcoming 은 "예정 N건"으로 조용히 알린다.
 *  지난 날짜를 보고 있을 때는 그날 하루가 이미 끝난 것으로 보고 모두 센다.
 * ──────────────────────────────────────────────────────────── */

export interface DayItem {
  rid?: string
  screen: ScreenKey
  label: string
  desc: string
}

export interface DayMissing {
  missing: DayItem[]
  upcoming: DayItem[]
}

/** 2-1 요양급여 기록이 한 칸이라도 적혔는가 */
function careHasRecord(state: AppState, rid: string, date: string) {
  const day = state.care[`${rid}|${date}`]
  if (!day) return false
  const any = (o?: Record<string, string>) => !!o && Object.values(o).some((v) => (v ?? '').trim())
  return any(day.marks) || any(day.texts) || any(day.notes)
}

/** 같은 화면·같은 어르신의 항목을 앞에 세운다 */
const ORDER: ScreenKey[] = [
  'care-position',
  'nurse-med',
  'closing',
  'care',
  'nurse',
  'care-night',
  'plan',
  'result',
  'basic',
  'counsel',
  'm-1-5',
]

export function dayMissing(state: AppState, date: string, today: string, nowHM: string): DayMissing {
  const missing: DayItem[] = []
  const upcoming: DayItem[] = []
  const past = date < today
  /* 지난 날짜는 하루가 다 지난 것으로 본다 */
  const now = past ? '23:59' : nowHM
  const live = state.residents.filter((r) => r.status !== '퇴소' && r.admitDate <= date)
  /* 외출중인 어르신은 그날 요양·투약·마감 기록 대상이 아니다(귀원 확인만 남긴다) */
  const outIds = new Set(state.residents.filter((r) => r.status === '외출중').map((r) => r.id))

  live.forEach((r) => {
    const away = outIds.has(r.id)
    /* ① 2-1 요양급여제공 기록 — 조식·아침 돌봄(09:30)부터 센다 */
    if (!away && !careHasRecord(state, r.id, date)) {
      if (past || passedAt(now, DAY_CUTOFF.breakfast)) {
        missing.push({
          rid: r.id,
          screen: 'care',
          label: '2-1 요양급여제공 기록 미작성',
          desc: past ? '그날 기록이 비어 있습니다' : `${mealPhaseText(now)} — 아침 돌봄 기록부터 비어 있습니다`,
        })
      } else {
        upcoming.push({
          rid: r.id,
          screen: 'care',
          label: '2-1 요양급여제공 기록',
          desc: `조식·아침 돌봄 기록은 ${DAY_CUTOFF.breakfast}까지`,
        })
      }
    }

    /* ② 3-1 간호·건강기록 — 주간 기록지라 그 주가 끝나야 '누락' */
    const ws = startOfWeek(date)
    const weekEnd = addDays(ws, 6)
    const week = state.nurseWeek[`${r.id}|${ws}`]
    const weekFilled = !!week && Object.values(week.cells ?? {}).some((c) => Object.values(c ?? {}).some((v) => (v ?? '').trim()))
    if (!away && !weekFilled) {
      if (weekEnd < date) {
        missing.push({
          rid: r.id,
          screen: 'nurse',
          label: '3-1 간호·건강기록 미작성',
          desc: `${dot(ws.slice(5))}~${dot(weekEnd.slice(5))} 주간 기록지가 비어 있습니다`,
        })
      } else {
        upcoming.push({
          rid: r.id,
          screen: 'nurse',
          label: '3-1 간호·건강기록',
          desc: `이번 주(${dot(ws.slice(5))}~${dot(weekEnd.slice(5))}) 기록 진행 중`,
        })
      }
    }

    /* ③ 2-6 체위변경기록 — 간호기록지 「변경 확인」 대상자만, 회차 시각까지 반영 */
    const pos = away ? null : positionStatus(state, r.id, date, now)
    if (pos && (pos.level === 1 || pos.level === 2)) {
      missing.push({
        rid: r.id,
        screen: 'care-position',
        label: `2-6 체위변경기록 ${pos.level === 1 ? '미작성' : `미달 ${pos.missing.length}회`}`,
        desc: `간호기록지 「변경 확인」 대상 — ${dot(pos.since)}부터 작성 필요 (${pos.done.length}/${pos.due.length}회)`,
      })
    }

    /* ④ 급여제공계획·결과평가 — 날짜와 상관없이 필요한 서류 */
    if (!state.plans[r.id]) {
      missing.push({ rid: r.id, screen: 'plan', label: '급여제공계획 미수립', desc: '욕구사정 후 계획을 작성하세요' })
    } else if (!state.results[r.id]) {
      missing.push({ rid: r.id, screen: 'result', label: '급여제공결과평가 미작성', desc: '반기 결과평가가 없습니다' })
    }

    /* ⑤ 입소 계약서 보호자 서명 */
    const c = state.contracts[r.id]
    const signed = state.signatures[`guardian:${r.id}:contract`]
    if (c && !c.guardianSigned && !signed) {
      missing.push({ rid: r.id, screen: 'basic', label: '입소 계약서 보호자 서명 대기', desc: '1-1 입소 계약서에서 서명 요청' })
    }

    /* ⑥ 상담일지 반기 점검 */
    const lastCounsel = state.counsel.filter((x) => x.rid === r.id).map((x) => x.date).sort().slice(-1)[0]
    if (!lastCounsel || addDays(today, -180) > lastCounsel) {
      missing.push({
        rid: r.id,
        screen: 'counsel',
        label: '상담일지 반기 점검 필요',
        desc: lastCounsel ? `최근 ${dot(lastCounsel)}` : '상담 기록 없음',
      })
    }

    /* ⑦ 투약 — 기준 시각이 지난 시간대만 누락으로 센다 */
    const due = away ? null : medDoseDue(state, r.id, date, now)
    if (due) {
      if (due.dueTotal > due.dueChecked) {
        missing.push({
          rid: r.id,
          screen: 'nurse-med',
          label: '투약 제공 미확인(3-2)',
          desc: `${due.dueTotal - due.dueChecked}개 시간대 미기록 (${due.checked}/${due.total} 확인)`,
        })
      } else if (due.total > due.checked) {
        upcoming.push({
          rid: r.id,
          screen: 'nurse-med',
          label: '3-2 투약기록',
          desc: due.next ? `다음 ${due.next.label} ${due.next.at} 이후` : '남은 시간대 예정',
        })
      }
      return
    }
    /* 3-2에 적은 처방이 없는 예전 저장본 — 저녁 식사 뒤에만 미체크를 센다 */
    if (away) return
    const orders = (state.meds ?? []).filter((m) => m.rid === r.id && (!m.from || m.from <= date) && (!m.to || m.to >= date))
    const total = orders.reduce((a, o) => a + o.times.length, 0)
    if (!total) return
    const checked = orders.reduce((a, o) => a + (state.medChecks[`${o.id}|${date}`] ?? []).length, 0)
    if (checked >= total) return
    const item: DayItem = {
      rid: r.id,
      screen: 'nurse-med',
      label: '투약 체크 미완료(3-2)',
      desc: `${total - checked}/${total}회분 미체크`,
    }
    if (passedAt(now, DAY_CUTOFF.dinner)) missing.push(item)
    else upcoming.push({ ...item, desc: `석식 ${DAY_CUTOFF.dinner} 이후 확인` })
  })

  /* ⑧ 하루 마감(2-8) — 21:00 이 지나야 오늘 마감을 센다 */
  if (!past && closeDue(now)) {
    live.forEach((r) => {
      if (outIds.has(r.id) || closingOf(state, r.id, date)) return
      missing.push({ rid: r.id, screen: 'closing', label: '2-8 하루 마감 미완료', desc: '오늘 기록을 확인하고 마감해 주세요' })
    })
  }
  if (!past && !closeDue(now)) {
    const nm = nextMeal(now)
    if (nm) {
      upcoming.push({
        screen: 'closing',
        label: '2-8 하루 마감',
        desc: `석식·저녁 돌봄 뒤 ${DAY_CUTOFF.close}부터 확인`,
      })
    }
  }

  /* ⑨ 외출·외박 복귀 미확인 — 날짜가 지난 건만 */
  ;(state.records['m-1-5'] ?? [])
    .filter((x) => !x.values.backDate && x.values.outDate < date)
    .forEach((x) =>
      missing.push({
        rid: x.rid,
        screen: 'm-1-5',
        label: `${x.rid} 외출·외박 복귀 미확인`,
        desc: `${dot(x.values.outDate)} ${x.values.kind} — 귀원 확인 필요`,
      }),
    )

  /* 2-1 은 어르신 수만큼 나오므로 화면·어르신 순으로 묶어 정렬한다 */
  const rank = (s: ScreenKey) => {
    const i = ORDER.indexOf(s)
    return i < 0 ? ORDER.length : i
  }
  const sort = (a: DayItem, b: DayItem) => rank(a.screen) - rank(b.screen) || (a.rid ?? '').localeCompare(b.rid ?? '')
  return { missing: missing.sort(sort), upcoming: upcoming.sort(sort) }
}

/** 홈 상단 요약 꼬리표 — 같은 종류를 한 줄로 묶어 센다 */
export function missingSummary(items: DayItem[]): { label: string; n: number }[] {
  const NAME: Partial<Record<ScreenKey, string>> = {
    care: '요양급여',
    nurse: '간호기록',
    'nurse-med': '투약',
    'care-position': '체위변경',
    closing: '하루 마감',
    plan: '급여계획',
    result: '결과평가',
    basic: '계약서',
    counsel: '상담',
    'm-1-5': '외출복귀',
  }
  const map = new Map<string, number>()
  items.forEach((i) => {
    const k = NAME[i.screen]
    if (!k) return
    map.set(k, (map.get(k) ?? 0) + 1)
  })
  return [...map.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n)
}
