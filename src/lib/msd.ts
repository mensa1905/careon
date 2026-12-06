import { todayISO } from './date'

/* ────────────────────────────────────────────────────────────
 * 근골격계 증상조사표 — 공단서식 49 (원본 PDF 그대로)
 *
 * 1쪽  I. 인적·작업 기본 + 문항 1~5
 * 2쪽  II. 지난 1년 통증 여부(예/아니오) + 6개 부위 × 6개 질문 표
 *       (목 · 어깨 · 팔/팔꿈치 · 손/손목/손가락 · 허리 · 다리/발)
 *
 *  · 화면(클릭식 체크박스)·인쇄·평가 준비 공단서식 49가 모두 이 한 벌의 자료를 쓴다.
 *  · 저장은 JSON 한 줄(values.musculoData / values.msd)로 m-8-8 기록과 서류함에 남긴다.
 * ──────────────────────────────────────────────────────────── */

/** 1쪽 문항 1 — 여가·취미 (복수 선택) */
export const MSD_HOBBIES = [
  '컴퓨터 관련활동',
  '악기연주(피아노, 바이올린 등)',
  '뜨개질·자수, 붓글씨',
  '테니스/배드민턴/스쿼시',
  '축구/족구/농구/스키',
  '해당사항 없음',
] as const

/** 1쪽 문항 2 — 하루 평균 가사노동시간 (단일) */
export const MSD_HOUSEWORK = ['거의 하지 않는다', '1시간 미만', '1-2시간 미만', '2-3시간 미만', '3시간 이상'] as const

/** 1쪽 문항 3 — 의사 진단 질병 (복수) */
export const MSD_DISEASES = ['류마티스 관절염', '당뇨병', '루푸스병', '통풍', '알코올중독'] as const

/** 1쪽 문항 4 — 과거 운동·사고 상해 부위 (복수) */
export const MSD_INJURY_PARTS = ['손/손가락/손목', '팔/팔꿈치', '어깨', '목', '허리', '다리/발'] as const

/** 1쪽 문항 5 — 현재 일의 육체적 부담 정도 */
export const MSD_BURDEN = ['전혀 힘들지 않음', '견딜만 함', '약간 힘듦', '매우 힘듦'] as const

/** 2쪽 표 — 6개 부위 (원본 열 이름 그대로) */
export const MSD_PARTS = [
  { key: 'neck', label: '목' },
  { key: 'shoulder', label: '어깨' },
  { key: 'arm', label: '팔/팔꿈치' },
  { key: 'wrist', label: '손/손목/손가락' },
  { key: 'back', label: '허리' },
  { key: 'leg', label: '다리/발' },
] as const

export type MsdPartKey = (typeof MSD_PARTS)[number]['key']

/** 1. 통증의 구체적 부위 — 목·허리는 좌우를 나누지 않는다(원본 대각선 칸) */
export const MSD_SIDES = ['오른쪽', '왼쪽', '양쪽 모두'] as const
export const MSD_SIDES_PARTS: string[] = ['shoulder', 'arm', 'wrist', 'leg']

/** 2. 통증 지속 기간 (단일) */
export const MSD_PERIODS = ['1일 미만', '1일~1주일 미만', '1주일~1개월 미만', '1~6개월 미만', '6개월 이상'] as const

/** 3. 아픈 정도 (단일) + 보기 설명 */
export const MSD_LEVELS = ['약한 통증', '중간 통증', '심한 통증', '매우 심한 통증'] as const
export const MSD_LEVEL_HINT: { label: string; text: string }[] = [
  { label: '약한 통증', text: '약간 불편한 정도이나 작업에 영향을 줄 때는 못 느낀다.' },
  { label: '중간 통증', text: '작업 중 통증이 있으나 귀가 후 휴식을 취하면 괜찮다.' },
  { label: '심한 통증', text: '작업 중 통증이 비교적 심하고 귀가 후에도 통증이 계속된다.' },
  { label: '매우 심한 통증', text: '통증 때문에 작업은 물론 일상생활을 하기가 어렵다.' },
]

/** 4. 지난 1년 빈도 (단일) */
export const MSD_FREQS = ['6개월에 1번', '2-3달에 1번', '1달에 1번', '1주일에 1번', '매일'] as const

/** 5. 지난 1주일 증상 여부 */
export const MSD_LASTWEEK = ['아니오', '예'] as const

/** 6. 지난 1년 통증으로 인한 일 (복수) */
export const MSD_ACTIONS = ['병원·한의원 치료', '약국치료', '병가, 산재', '작업 전환', '해당사항 없음', '기타'] as const

export interface MsdPart {
  /** 2쪽 표에서 이 부위를 체크했는가 */
  checked: boolean
  side: string[]
  period: string
  level: string
  freq: string
  lastWeek: string
  action: string[]
  etc: string
}

export interface MsdData {
  date: string
  name: string
  age: string
  sex: string
  careerY: string
  careerM: string
  dept: string
  deptLine: string
  deptJob: string
  married: string
  nowJob: string
  nowY: string
  nowM: string
  workHour: string
  restMin: string
  restTimes: string
  prevJob: string
  prevY: string
  prevM: string
  hobby: string[]
  housework: string
  disease: string[]
  diseaseNo: boolean
  diseaseYes: boolean
  diseaseState: string
  injuryNo: boolean
  injuryYes: boolean
  injuryParts: string[]
  burden: string
  anyPain: '' | 'no' | 'yes'
  parts: Record<string, MsdPart>
}

export const emptyPart = (): MsdPart => ({
  checked: false,
  side: [],
  period: '',
  level: '',
  freq: '',
  lastWeek: '',
  action: [],
  etc: '',
})

export function emptyMsd(): MsdData {
  return {
    date: todayISO(),
    name: '',
    age: '',
    sex: '',
    careerY: '',
    careerM: '',
    dept: '',
    deptLine: '',
    deptJob: '',
    married: '',
    nowJob: '',
    nowY: '',
    nowM: '',
    workHour: '',
    restMin: '',
    restTimes: '',
    prevJob: '',
    prevY: '',
    prevM: '',
    hobby: [],
    housework: '',
    disease: [],
    diseaseNo: false,
    diseaseYes: false,
    diseaseState: '',
    injuryNo: false,
    injuryYes: false,
    injuryParts: [],
    burden: '',
    anyPain: '',
    parts: Object.fromEntries(MSD_PARTS.map((p) => [p.key, emptyPart()])),
  }
}

/** 만 나이 — 생년월일(YYYY-MM-DD)에서 */
export function ageFromBirth(birth: string, at = todayISO()): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(birth ?? '')) return ''
  const [by, bm, bd] = birth.slice(0, 10).split('-').map(Number)
  const [y, m, d] = at.slice(0, 10).split('-').map(Number)
  let age = y - by
  if (m < bm || (m === bm && d < bd)) age -= 1
  return age > 0 && age < 120 ? String(age) : ''
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

/**
 * 저장값 → MsdData.
 *  · 지금 형식(JSON)을 읽고,
 *  · 예전 5-5 형식(부위별 pain/period/level, `{neck:{pain:true…}}`)도 2쪽 표로 옮겨 읽는다.
 */
export function parseMsd(raw?: string): MsdData {
  const base = emptyMsd()
  const text = (raw ?? '').trim()
  if (!text) return base
  let parsed: Partial<MsdData> & Record<string, unknown>
  try {
    parsed = JSON.parse(text) as Partial<MsdData> & Record<string, unknown>
  } catch {
    /* 글자로만 남은 예전 값 — 부위 이름이 보이면 그 부위를 체크한 것으로 읽는다 */
    for (const p of MSD_PARTS) {
      if (text.includes(p.label)) base.parts[p.key] = { ...emptyPart(), checked: true }
    }
    base.anyPain = MSD_PARTS.some((p) => base.parts[p.key].checked) ? 'yes' : ''
    return base
  }
  const legacy = (parsed as { neck?: { pain?: boolean; period?: string; level?: string } }).neck
  const merged: MsdData = {
    ...base,
    ...(parsed as Partial<MsdData>),
    hobby: arr<string>(parsed.hobby),
    disease: arr<string>(parsed.disease),
    injuryParts: arr<string>(parsed.injuryParts),
    parts: { ...base.parts },
  }
  for (const p of MSD_PARTS) {
    const cur = (parsed.parts as Record<string, Partial<MsdPart>> | undefined)?.[p.key]
    if (cur) merged.parts[p.key] = { ...emptyPart(), ...cur, side: arr<string>(cur.side), action: arr<string>(cur.action) }
    /* 예전 5-5 — 부위별 {pain, period('3~6개월'), level('경미')} */
    const old = (parsed as Record<string, { pain?: boolean; period?: string; level?: string }>)[p.key]
    if (!cur && old && typeof old === 'object' && 'pain' in old) {
      const period = old.period === '3개월 미만' ? '1~6개월 미만' : old.period === '3~6개월' ? '1~6개월 미만' : old.period === '6개월 이상' ? '6개월 이상' : ''
      const level = old.level === '경미' ? '약한 통증' : old.level === '중간' ? '중간 통증' : old.level === '심함' ? '심한 통증' : ''
      merged.parts[p.key] = { ...emptyPart(), checked: !!old.pain, period, level }
    }
  }
  if (!(parsed as Partial<MsdData>).anyPain) {
    merged.anyPain = MSD_PARTS.some((p) => merged.parts[p.key].checked) ? 'yes' : legacy ? 'no' : ''
  }
  return merged
}

export function stringifyMsd(d: MsdData): string {
  return JSON.stringify(d)
}

/** 5-8·평가 지표가 읽는 한 줄 요약 — '허리(1~6개월 미만·중간 통증), 어깨(1달에 1번·약한 통증)' */
export function msdPainText(d: MsdData): string {
  const hit = MSD_PARTS.filter((p) => d.parts[p.key]?.checked)
  if (!hit.length) return ''
  return hit
    .map((p) => {
      const st = d.parts[p.key]
      const tail = [st.period, st.level].filter(Boolean).join('·')
      return `${p.label}${tail ? `(${tail})` : ''}`
    })
    .join(', ')
}

/** 유소견 여부 — 통증 부위가 하나라도 있으면 유소견 */
export function msdHasPain(d: MsdData): boolean {
  return d.anyPain === 'yes' || MSD_PARTS.some((p) => d.parts[p.key]?.checked)
}

/** 저장용 값 한 벌 — m-8-8 기록·서류함이 함께 쓴다 */
export function msdValues(d: MsdData, extra: Record<string, string> = {}): Record<string, string> {
  const parts = msdPainText(d)
  return {
    musculo: msdHasPain(d) ? '유소견' : '이상 없음',
    musculoData: stringifyMsd(d),
    musculoParts: parts,
    ...extra,
  }
}

/**
 * 직원 정보로 채울 수 있는 칸을 미리 채운다 — 성명·만 나이·직업(직책).
 * 이미 적혀 있는 값은 건드리지 않는다(본인이 고친 칸을 덮지 않게).
 */
export function withStaffPrefill(d: MsdData, s: { name?: string; birth?: string }, job?: string): MsdData {
  const next: MsdData = { ...d, parts: { ...d.parts } }
  if (!next.name && s.name) next.name = s.name
  if (!next.age && s.birth) next.age = ageFromBirth(s.birth)
  if (!next.deptJob && job) next.deptJob = job
  if (!next.date) next.date = todayISO()
  return next
}

/* ───────── 화면용 짧은 손질 도우미 ───────── */

export const toggleIn = (list: string[], v: string, exclusive?: string): string[] => {
  const on = list.includes(v)
  /* '해당사항 없음'은 다른 보기와 함께 고를 수 없다 */
  if (exclusive && v === exclusive) return on ? list.filter((x) => x !== v) : [exclusive]
  const next = on ? list.filter((x) => x !== v) : [...list.filter((x) => x !== exclusive), v]
  return next
}
