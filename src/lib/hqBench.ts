import type { FacilityType, HqBilling, HqBench, HqState, MemberOps, MemberOrg, MemberPlan, MemberStatus, OrgUnit } from './types'
import { evalSetOf, feeOfPlan } from '../data/hq'
import { addDays, todayISO } from './date'

/* ────────────────────────────────────────────────────────────
 * 본사 1,000개 회원사 규모 시뮬레이션
 *  · 시연용 기본 회원사 6곳은 그대로 두고, 필요할 때만 가상 1,000곳을
 *    목록·정산·대시보드에 합쳐 본다(저장본에는 넣지 않는다).
 *  · 값은 index 로 계산해 매번 같은 회원사가 같은 모습으로 나온다.
 *  · 시뮬레이션에서 바꾼 상태·청구 처리만 hq.bench 에 작게 남긴다.
 * ──────────────────────────────────────────────────────────── */

export const BENCH_COUNT = 1000

export function emptyBench(): HqBench {
  return { on: false, status: {}, billing: {} }
}

const REGIONS = [
  '서울 강남', '서울 송파', '서울 노원', '서울 은평', '부산 해운대', '부산 사상', '대구 수성', '인천 남동',
  '인천 부평', '광주 광산', '대전 유성', '울산 남구', '수원', '성남', '고양', '용인',
  '부천', '안산', '안양', '화성', '평택', '김포', '파주', '의정부',
  '남양주', '구리', '하남', '광주시', '이천', '오산', '시흥', '군포',
  '광명', '양주', '포천', '여주', '연천', '가평', '양평', '춘천',
]

const WORDS = [
  '행복', '사랑', '희망', '햇살', '푸른', '맑은', '산들', '새봄', '가람', '다솜',
  '미소', '온누리', '늘봄', '한빛', '초록', '소망', '정다운', '참좋은', '아름', '둥지',
  '나눔', '은혜', '성실', '벗', '우듬지',
]

const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍']
const GIVEN = ['영수', '미경', '정민', '해원', '지훈', '세라', '민호', '유진', '성은', '태호', '은주', '현정', '상철', '보라', '경수', '다인', '진우', '수진', '경남', '혜린']

const AREA = ['02', '031', '032', '041', '043', '051', '053', '055', '061', '063', '064']

const SUFFIX: Record<FacilityType, string> = {
  노인요양공동생활가정: '노인요양공동생활가정',
  노인요양시설: '요양원',
  주야간보호: '주야간보호',
  방문요양: '방문요양센터',
  방문목욕: '방문목욕센터',
  방문간호: '방문간호센터',
}

/** index 기반 의사난수 — 같은 회원사는 언제나 같은 값 */
function noise(i: number, salt: number): number {
  let x = (i + 1) * 374761393 + salt * 668265263
  x = (x ^ (x >>> 13)) * 1274126177
  x = x ^ (x >>> 16)
  return Math.abs(x % 10000) / 10000
}

function pick<T>(list: T[], i: number, salt: number): T {
  return list[Math.floor(noise(i, salt) * list.length) % list.length]
}

/** 회원사별 기관 유형 — 시설급여·재가급여를 고르게 섞고 일부는 병설 */
function typeOf(i: number): FacilityType[] {
  const kinds: FacilityType[] = ['노인요양공동생활가정', '노인요양공동생활가정', '노인요양시설', '노인요양시설', '주야간보호', '방문요양', '방문목욕', '방문간호']
  const main = kinds[i % kinds.length]
  const types: FacilityType[] = [main]
  if (i % 29 === 0 && main !== '주야간보호') types.push('주야간보호')
  else if (i % 41 === 0 && main === '노인요양시설') types.push('방문요양')
  return types
}

function planOf(i: number): MemberPlan {
  const n = (i * 7) % 20
  return n < 8 ? '스탠다드' : n < 18 ? '베이직' : '체험'
}

function statusOf(i: number): MemberStatus {
  const n = i % 100
  if (n < 4) return '승인대기'
  if (n < 9) return '이용정지'
  if (n < 12) return '해지'
  return '활성'
}

function residentsOf(i: number, types: FacilityType[]): number {
  const t = types[0]
  if (t === '노인요양공동생활가정') return 7 + (i % 3)
  if (t === '노인요양시설') return 24 + Math.floor(noise(i, 3) * 66)
  if (t === '주야간보호') return 12 + Math.floor(noise(i, 4) * 28)
  if (t === '방문요양') return 0
  return 0
}

function staffOf(i: number, residents: number, types: FacilityType[]): number {
  if (types[0] === '방문요양' || types[0] === '방문간호') return 6 + Math.floor(noise(i, 5) * 18)
  return Math.max(4, Math.round(residents * 0.62) + Math.floor(noise(i, 6) * 4))
}

function storageOf(i: number, residents: number, staff: number, plan: MemberPlan): { used: number; limit: number } {
  const limit = plan === '스탠다드' ? 2048 : plan === '베이직' ? 1024 : 512
  let used = Math.round(residents * 8 + staff * 3 + noise(i, 7) * 240)
  /* 시연에서 용량 경고가 보이도록 3% 정도를 90% 이상으로 둔다 */
  if (i % 33 === 0) used = Math.round(limit * (0.9 + noise(i, 8) * 0.09))
  return { used: Math.min(used, limit), limit }
}

function lastAccessOf(i: number, status: MemberStatus, today: string): string {
  if (status === '승인대기') return '—'
  if (status === '해지' || status === '이용정지') return addDays(today, -(12 + (i % 40)))
  const n = i % 50
  if (n < 4) return addDays(today, -(14 + (i % 10)))
  if (n < 10) return addDays(today, -(3 + (i % 6)))
  return i % 7 === 0 ? `${today} ${String(6 + (i % 12)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}` : addDays(today, -(1 + (i % 2)))
}

function nameOf(i: number): { name: string; orgs: OrgUnit[] } {
  const region = REGIONS[i % REGIONS.length]
  const word = WORDS[Math.floor(i / REGIONS.length) % WORDS.length]
  const types = typeOf(i)
  const type = types[0]
  const name = `${region} ${word}${SUFFIX[type]}`
  const shortRegion = region.replace(/\s/g, '')
  const orgs: OrgUnit[] = [{ id: `vorg-${i}`, name, type, code: `9${String(i + 1).padStart(10, '0')}`, main: true }]
  if (types.length > 1) {
    orgs.push({ id: `vorg-${i}-2`, name: `${shortRegion}${word}주야간보호`, type: '주야간보호', code: `9${String(500001 + i).padStart(10, '0')}` })
  }
  return { name, orgs }
}

let BASE: MemberOrg[] | null = null
let BASE_DAY = ''

/** 가상 회원사 1,000곳 — index 기반으로 매번 같은 값, 오늘 날짜만 갱신 */
export function benchMembers(): MemberOrg[] {
  const today = todayISO()
  if (BASE && BASE_DAY === today) return BASE
  const list: MemberOrg[] = []
  for (let i = 0; i < BENCH_COUNT; i++) {
    const types = typeOf(i)
    const plan = planOf(i)
    const status = statusOf(i)
    const { name, orgs } = nameOf(i)
    const residents = status === '승인대기' ? 0 : residentsOf(i, types)
    const staff = status === '승인대기' ? 0 : staffOf(i, residents, types)
    const { used, limit } = storageOf(i, residents, staff, plan)
    const joined = addDays(today, -(20 + (i % 700)))
    const ops: MemberOps = {
      isolation: status === '승인대기' ? '준비 중' : i % 3 === 0 ? '전용 스키마' : '공용 스키마(행 분리)',
      isolatedAt: status === '승인대기' ? undefined : joined,
      backup: i % 47 === 0 ? '지연' : i % 211 === 0 ? '실패' : '정상',
      backupAt: `${today} 04:${String(i % 60).padStart(2, '0')}`,
      storageUsedMb: used,
      storageLimitMb: limit,
      activeStaff7d: status === '활성' ? Math.max(0, Math.round(staff * 0.84)) : 0,
      recordsToday: status === '활성' ? residents * 5 + Math.round(staff * 0.8) : 0,
      traffic: status === '이용정지' ? '지연' : i % 53 === 0 ? '주의' : '정상',
      trafficPct: Math.min(99, 10 + Math.round(noise(i, 9) * 70)),
      apiLatencyMs: status === '이용정지' ? 480 : residents > 40 ? 180 + Math.round(noise(i, 10) * 90) : 80 + Math.round(noise(i, 11) * 70),
    }
    const area = AREA[i % AREA.length]
    list.push({
      id: `bench-${String(i + 1).padStart(4, '0')}`,
      memberNo: 1001 + i,
      name,
      facilityTypes: types,
      evalSet: evalSetOf(types),
      orgs,
      bizNo: `000-00-${String(30000 + i).slice(-5)}`,
      ceo: `${pick(SURNAMES, i, 1)}${pick(GIVEN, i, 2)}`,
      contact: `${pick(SURNAMES, i, 3)}${pick(GIVEN, i, 4)}`,
      phone: `${area}-${String(100 + (i % 900))}-${String(1000 + (i % 9000))}`,
      email: `member${i + 1}@example.kr`,
      address: `${REGIONS[i % REGIONS.length]} 000로 ${(i % 300) + 1} (가상 주소)`,
      plan,
      status,
      appliedAt: addDays(today, -(22 + (i % 700))),
      joinedAt: status === '승인대기' ? undefined : joined,
      trialEndsAt: plan === '체험' ? addDays(today, (i % 14) - 3) : undefined,
      residents,
      staffCount: staff,
      lastAccess: lastAccessOf(i, status, today),
      evalPct: status === '승인대기' ? 0 : 18 + Math.floor(noise(i, 12) * 80),
      remoteConsent: i % 17 === 0 ? '중지' : i % 5 === 0 ? '허용' : '요청 시 허용',
      memo: '1,000개 회원사 규모 시뮬레이션용 가상 기관 — 실제 자료와 연결되지 않습니다.',
      ops,
    })
  }
  BASE = list
  BASE_DAY = today
  return list
}

/** 상태 변경만 덮어쓴 가상 회원사 목록 */
export function benchMembersWith(bench?: HqBench | null): MemberOrg[] {
  const base = benchMembers()
  const over = bench?.status ?? {}
  const keys = Object.keys(over)
  if (!keys.length) return base
  return base.map((m) => (over[m.id] ? { ...m, status: over[m.id] } : m))
}

/* ───────── 정산 — 가상 회원사의 월별 청구 행 ───────── */

/** 가상 회원사 1곳의 기본 청구 행(청구 실행 전) */
function benchBillingBase(m: MemberOrg, month: string): HqBilling {
  const fee = m.status === '승인대기' ? 0 : feeOfPlan(m.plan)
  const i = Number(m.id.slice(-4))
  const method: HqBilling['method'] = i % 2 === 0 ? '카드 자동결제' : '계좌이체'
  const base: HqBilling = { id: `bl-${m.id}-${month}`, memberId: m.id, month, plan: m.plan, fee, method, state: '결제 예정', invoice: '해당 없음' }
  if (m.status === '승인대기') return { ...base, memo: '가입 승인 후 첫 청구' }
  if (m.plan === '체험') return { ...base, state: '결제 완료', paidAt: `${month}-01`, invoice: '해당 없음', memo: '체험 기간 — 구독료 면제' }
  if (m.status === '이용정지') {
    return {
      ...base,
      state: '연체',
      invoice: '발행 완료',
      invoiceNo: `${month.replace('-', '')}-${String(m.memberNo).padStart(4, '0')}`,
      issuedAt: `${month}-05`,
      memo: '미납 — 이용 정지 중',
    }
  }
  if (m.status === '해지') {
    return {
      ...base,
      state: '결제 완료',
      paidAt: `${month}-03`,
      invoice: '발행 완료',
      invoiceNo: `${month.replace('-', '')}-${String(m.memberNo).padStart(4, '0')}`,
      issuedAt: `${month}-05`,
      memo: '해지 — 최종 정산 완료',
    }
  }
  const n = i % 20
  if (n < 12) {
    return {
      ...base,
      state: '결제 완료',
      paidAt: `${month}-0${(n % 5) + 1}`,
      invoice: '발행 완료',
      invoiceNo: `${month.replace('-', '')}-${String(m.memberNo).padStart(4, '0')}`,
      issuedAt: `${month}-05`,
      memo: method === '카드 자동결제' ? '카드 자동결제 완료' : '계좌이체 수납 완료',
    }
  }
  if (n < 19) return { ...base, invoice: '발행 대기', memo: method === '카드 자동결제' ? '카드 결제 예정' : '계좌이체 청구 — 입금 대기' }
  return {
    ...base,
    state: '연체',
    invoice: '발행 완료',
    invoiceNo: `${month.replace('-', '')}-${String(m.memberNo).padStart(4, '0')}`,
    issuedAt: `${month}-05`,
    memo: '미납 — 독촉 안내 대상',
  }
}

/** 시뮬레이션에서 처리한 청구·수납·발행을 반영한 가상 청구 행 */
export function benchBillingRow(m: MemberOrg, month: string, bench?: HqBench | null): HqBilling {
  const base = benchBillingBase(m, month)
  const mark = bench?.billing?.[month]?.[m.id]
  if (!mark) return base
  let row: HqBilling = { ...base }
  if (mark.c) {
    const fee = feeOfPlan(m.plan)
    const auto = row.method === '카드 자동결제'
    row = {
      ...row,
      state: fee === 0 || auto ? '결제 완료' : '결제 예정',
      paidAt: fee === 0 || auto ? mark.c : undefined,
      invoice: fee === 0 ? '해당 없음' : '발행 대기',
      invoiceNo: undefined,
      issuedAt: undefined,
      memo: fee === 0 ? '체험 — 구독료 면제' : auto ? '카드 자동결제 완료' : '계좌이체 청구 — 입금 대기',
    }
  }
  if (mark.p) row = { ...row, state: '결제 완료', paidAt: mark.p, memo: '납부 확인' }
  if (mark.i) row = { ...row, invoice: '발행 완료', invoiceNo: `${month}-${String(m.memberNo).padStart(4, '0')}`, issuedAt: mark.i }
  return row
}

/** 이번 달 회원사 전체 청구 행 — 실제 회원사는 저장본, 가상 회원사는 계산값 */
export interface HqBillingRow {
  member: MemberOrg
  fee: number
  method: HqBilling['method']
  state: HqBilling['state']
  paidAt?: string
  invoice: HqBilling['invoice']
  invoiceNo?: string
  issuedAt?: string
  memo?: string
  charged: boolean
  virtual: boolean
}

export function billingRowsFor(hq: HqState, members: MemberOrg[], month: string): HqBillingRow[] {
  return members.map((m) => {
    const fee = m.status === '승인대기' ? 0 : feeOfPlan(m.plan)
    if (m.id.startsWith('bench-')) {
      const b = benchBillingRow(m, month, hq.bench)
      return {
        member: m,
        fee: b.fee,
        method: b.method,
        state: b.state,
        paidAt: b.paidAt,
        invoice: b.invoice,
        invoiceNo: b.invoiceNo,
        issuedAt: b.issuedAt,
        memo: b.memo,
        charged: !!hq.bench?.billing?.[month]?.[m.id],
        virtual: true,
      }
    }
    const b = (hq.billing ?? []).find((x) => x.memberId === m.id && x.month === month)
    return {
      member: m,
      fee,
      method: b?.method ?? (m.primary ? '카드 자동결제' : '계좌이체'),
      state: b?.state ?? (m.plan === '체험' ? '결제 완료' : '결제 예정'),
      paidAt: b?.paidAt,
      invoice: b?.invoice ?? (m.plan === '체험' ? '해당 없음' : '발행 대기'),
      invoiceNo: b?.invoiceNo,
      issuedAt: b?.issuedAt,
      memo: b?.memo,
      charged: !!b,
      virtual: false,
    }
  })
}

/* ───────── 대시보드 — 1,000곳에서도 먼저 볼 이상 기관 ───────── */

export interface HqAlertItem {
  id: string
  label: string
  tone: 'danger' | 'warn' | 'blue'
  count: number
  sample: string
}

export function hqAlerts(members: MemberOrg[], month: string, hq: HqState): HqAlertItem[] {
  const active = members.filter((m) => m.status === '활성')
  const rows = billingRowsFor(hq, members, month)
  const overdue = rows.filter((r) => r.state === '연체')
  const invWait = rows.filter((r) => r.invoice === '발행 대기')
  const overStorage = members.filter((m) => m.ops && m.ops.storageUsedMb / Math.max(1, m.ops.storageLimitMb) >= 0.9)
  const backup = members.filter((m) => m.ops && m.ops.backup !== '정상')
  const stale = active.filter((m) => m.lastAccess !== '—' && m.lastAccess < addDays(todayISO(), -14))
  return [
    {
      id: 'overdue',
      label: '구독료 미납',
      tone: 'danger',
      count: overdue.length,
      sample: overdue.slice(0, 2).map((r) => r.member.name).join(', ') || '—',
    },
    {
      id: 'storage',
      label: '저장용량 90% 이상',
      tone: 'danger',
      count: overStorage.length,
      sample: overStorage.slice(0, 2).map((m) => m.name).join(', ') || '—',
    },
    {
      id: 'backup',
      label: '백업 지연·실패',
      tone: 'warn',
      count: backup.length,
      sample: backup.slice(0, 2).map((m) => m.name).join(', ') || '—',
    },
    {
      id: 'stale',
      label: '14일 이상 미접속',
      tone: 'warn',
      count: stale.length,
      sample: stale.slice(0, 2).map((m) => m.name).join(', ') || '—',
    },
    {
      id: 'invoice',
      label: '세금계산서 발행 대기',
      tone: 'blue',
      count: invWait.length,
      sample: invWait.slice(0, 2).map((r) => r.member.name).join(', ') || '—',
    },
  ]
}
