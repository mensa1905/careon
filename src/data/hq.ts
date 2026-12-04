import type { CsTicket, FacilityType, HqAudit, HqBilling, HqRelease, HqState, MemberOps, MemberOrg, MemberPlan, OrgUnit, RemoteRequest, ServiceControl } from '../lib/types'
import { addDays, nowStamp, todayISO } from '../lib/date'
import { EVAL_SETS, SET_ORDER } from './evalSets'

/* ────────────────────────────────────────────────────────────
 * 운영사(본사) 슈퍼어드민 — 시드와 공통 상수
 *  · 회원사는 플랫폼에 가입한 요양원이다. 아름다운요양원(primary)만
 *    이 화면의 실제 데이터와 연결되고, 나머지는 시제품용 가상 회원사다.
 *  · 본사 계정은 시제품 고정값(hq_admin / 0000)이며 직원 명부와 분리한다.
 * ──────────────────────────────────────────────────────────── */

export const HQ_ID = 'hq_admin'
export const HQ_PW = '0000'
export const HQ_NAME = '본사 운영자'

export const MEMBER_STATUS_TONE: Record<MemberOrg['status'], 'brand' | 'warn' | 'danger' | 'gray'> = {
  활성: 'brand',
  승인대기: 'warn',
  이용정지: 'danger',
  해지: 'gray',
}

export const PLAN_TONE: Record<MemberOrg['plan'], 'brand' | 'blue' | 'violet'> = {
  스탠다드: 'brand',
  베이직: 'blue',
  체험: 'violet',
}

/** 회원사 기관 유형 — 시설급여 2종 + 재가급여 4종. 병설이면 복수 선택한다. */
export const FACILITY_TYPES: { value: FacilityType; group: '시설급여' | '재가급여'; label: string; short: string; hint: string }[] = [
  { value: '노인요양공동생활가정', group: '시설급여', label: '노인요양공동생활가정', short: '공동생활가정', hint: '9인 이하' },
  { value: '노인요양시설', group: '시설급여', label: '노인요양시설', short: '요양시설', hint: '10인 이상' },
  { value: '주야간보호', group: '재가급여', label: '주야간보호', short: '주야간보호', hint: '데이케어센터' },
  { value: '방문요양', group: '재가급여', label: '방문요양', short: '방문요양', hint: '가정 방문 돌봄' },
  { value: '방문목욕', group: '재가급여', label: '방문목욕', short: '방문목욕', hint: '차량·이동 목욕' },
  { value: '방문간호', group: '재가급여', label: '방문간호', short: '방문간호', hint: '간호사 방문' },
]

export const facilityLabel = (t: string): string => FACILITY_TYPES.find((x) => x.value === t)?.short ?? t

/** 여러 유형을 한 줄로 — 예: '노인요양시설·주야간보호' */
export function facilityText(types: string[] | undefined): string {
  const list = types ?? []
  return list.length ? list.map(facilityLabel).join('·') : '유형 미정'
}

/** 유형에서 적용 평가 세트를 계산한다 — 병설이면 두 세트를 함께 표시(지표 수까지) */
export function evalSetOf(types: string[] | undefined): string {
  const list = types ?? []
  const sets = SET_ORDER.filter((t) => list.includes(t)).map((t) => {
    const set = EVAL_SETS[t]
    return `${set.short} ${set.items.length}지표`
  })
  return sets.join(' / ') || '평가 세트 미정'
}

/** 예전 단일 facilityType 저장본을 배열로 맞춘다 */
export function normalizeFacilityTypes(m: MemberOrg): MemberOrg {
  const legacy = (m as MemberOrg & { facilityType?: FacilityType }).facilityType
  const types: FacilityType[] = Array.isArray(m.facilityTypes) && m.facilityTypes.length
    ? m.facilityTypes
    : legacy
      ? [legacy]
      : (['노인요양공동생활가정'] as FacilityType[])
  return { ...m, memberNo: m.memberNo ?? 0, facilityTypes: types, evalSet: m.evalSet ?? evalSetOf(types) }
}

/** 회원 번호 표기 — #0001 */
export const memberNoText = (n?: number): string => `#${String(n ?? 0).padStart(4, '0')}`
/** 가입 순번 표기 — 제1호 회원사 */
export const memberOrdinal = (n?: number): string => (n ? `제${n}호` : '—')

/* ───────── 서비스 제어 기본값 — 본사가 끄기 전에는 모두 켜져 있다 ───────── */

/** 서비스 제어가 붙을 좌측 메뉴 대분류 — 번호와 이름 */
/* 대분류 스위치 — id 는 화면 그룹 키(NAV 의 id)와 같다.
 *  2026-12-02 메뉴 재정렬에 맞춰 표시 순서·이름만 바꿨다(기존 회원사 설정은 id 로 유지). */
export const SERVICE_GROUPS: { id: string; label: string }[] = [
  { id: '1', label: '1. 수급자관리' },
  { id: '2', label: '2. 요양급여 기록' },
  { id: '3', label: '3. 간호급여 기록' },
  { id: 'kitchen', label: '4. 조리실 관리 기록' },
  { id: '5', label: '5. 직원관리' },
  { id: '6', label: '6. 본인 부담금관리' },
  { id: '7', label: '7. 기초설정 및 운영관리' },
  { id: '8', label: '8. 직원 급여관리' },
]

/** 메뉴 단위 기능 스위치 */
export const SERVICE_FEATURES: { key: string; label: string; desc: string }[] = [
  { key: 'evalPrep', label: '평가 매뉴얼', desc: '상단·좌측 평가 매뉴얼 버튼' },
  { key: 'sign', label: '전자서명', desc: '서류 결재란 서명·보호자 서명 요청' },
]

export function seedService(): ServiceControl {
  return {
    groups: Object.fromEntries(SERVICE_GROUPS.map((g) => [g.id, { on: true, plans: [] }])),
    features: Object.fromEntries(SERVICE_FEATURES.map((f) => [f.key, { on: true, plans: [] }])),
    banner: { on: false, text: '' },
  }
}

/** 사업체(기관기호) 목록 — 회원사별 시드 */
const ORGS: Record<string, OrgUnit[]> = {
  'm-areumdaun': [
    { id: 'org-areum-home', name: '아름다운요양원', type: '노인요양공동생활가정', code: '00000000001', main: true },
    { id: 'org-areum-day', name: '아름다운주간보호', type: '주야간보호', code: '00000000002', note: '시제품 예시' },
  ],
  'm-gimpo': [
    { id: 'org-gimpo-fac', name: '김포효도마을', type: '노인요양시설', code: '00000010001', main: true },
    { id: 'org-gimpo-day', name: '김포효도마을 주야간보호', type: '주야간보호', code: '00000010002' },
  ],
  'm-hangang': [{ id: 'org-hangang', name: '한강실버홈', type: '노인요양시설', code: '00000020001', main: true }],
  'm-haetsal': [{ id: 'org-haetsal', name: '햇살노인요양공동생활가정', type: '노인요양공동생활가정', code: '00000030001', main: true }],
  'm-saebom': [
    { id: 'org-saebom-day', name: '새봄주야간보호', type: '주야간보호', code: '00000040001', main: true },
    { id: 'org-saebom-care', name: '새봄방문요양', type: '방문요양', code: '00000040002' },
    { id: 'org-saebom-bath', name: '새봄방문목욕', type: '방문목욕', code: '00000040003' },
  ],
  'm-hangyeol': [
    { id: 'org-hangyeol-care', name: '한결방문요양', type: '방문요양', code: '00000050001', main: true },
    { id: 'org-hangyeol-nurse', name: '한결방문간호', type: '방문간호', code: '00000050002' },
  ],
}

/** 저장본의 회원사 목록을 정리한다 — 제1호/primary를 맨 앞에 두고 번호·사업체를 채운다 */
export function normalizeMembers(members: MemberOrg[]): MemberOrg[] {
  const ordered = [...members].sort((a, b) => Number(!!b.primary) - Number(!!a.primary))
  return ordered.map((m, i) => {
    const orgs = m.orgs?.length ? m.orgs : ORGS[m.id] ?? []
    return { ...normalizeFacilityTypes(m), memberNo: m.memberNo || i + 1, orgs }
  })
}

export function memberOf(hq: HqState | undefined, id?: string): MemberOrg | undefined {
  return hq?.members.find((m) => m.id === id)
}

export function memberName(hq: HqState | undefined, id?: string): string {
  return memberOf(hq, id)?.name ?? '—'
}


/* ────────────────────────────────────────────────────────────
 * HQ-7 정산 · 세금계산서 — 요금제별 월 구독료와 회원사별 청구
 *  · 체험 0원 / 베이직 99,000원 / 스탠다드 199,000원 (월, VAT 별도)
 *  · 청구는 회원사·월마다 1건. 청구 실행 → 결제 예정 → 납부 확인 / 세금계산서 발행.
 * ──────────────────────────────────────────────────────────── */

export const MEMBER_FEES: Record<MemberPlan, number> = { 체험: 0, 베이직: 99000, 스탠다드: 199000 }

export const feeOfPlan = (plan: MemberPlan): number => MEMBER_FEES[plan] ?? 0

export const won = (n: number): string => `${n.toLocaleString('ko-KR')}원`

/** 이번 달 회원사별 청구 시드 — 시제품 화면이 비어 보이지 않게 */
export function seedBilling(members: MemberOrg[], today = todayISO()): HqBilling[] {
  const month = today.slice(0, 7)
  const lastMonth = addDays(today, -28).slice(0, 7)
  const rows: HqBilling[] = []
  members.forEach((m) => {
    const fee = feeOfPlan(m.plan)
    if (m.status === '승인대기') {
      rows.push({
        id: `bl-${m.id}-${month}`,
        memberId: m.id,
        month,
        plan: m.plan,
        fee,
        method: '계좌이체',
        state: '결제 예정',
        invoice: '해당 없음',
        memo: '가입 승인 후 첫 청구',
      })
      return
    }
    if (m.plan === '체험') {
      rows.push({
        id: `bl-${m.id}-${month}`,
        memberId: m.id,
        month,
        plan: m.plan,
        fee: 0,
        method: '카드 자동결제',
        state: '결제 완료',
        paidAt: `${month}-01`,
        invoice: '해당 없음',
        memo: '체험 기간 — 구독료 면제',
      })
      return
    }
    if (m.status === '이용정지') {
      rows.push({
        id: `bl-${m.id}-${month}`,
        memberId: m.id,
        month,
        plan: m.plan,
        fee,
        method: '계좌이체',
        state: '연체',
        invoice: '발행 완료',
        invoiceNo: `${month.replace('-', '')}-${String(m.memberNo).padStart(4, '0')}`,
        issuedAt: `${month}-05`,
        memo: '미납 2개월 — 이용 정지 중',
      })
      rows.push({
        id: `bl-${m.id}-${lastMonth}`,
        memberId: m.id,
        month: lastMonth,
        plan: m.plan,
        fee,
        method: '계좌이체',
        state: '연체',
        invoice: '발행 완료',
        invoiceNo: `${lastMonth.replace('-', '')}-${String(m.memberNo).padStart(4, '0')}`,
        issuedAt: `${lastMonth}-05`,
        memo: '미납',
      })
      return
    }
    rows.push({
      id: `bl-${m.id}-${month}`,
      memberId: m.id,
      month,
      plan: m.plan,
      fee,
      method: m.primary ? '카드 자동결제' : '계좌이체',
      state: m.primary ? '결제 완료' : '결제 예정',
      paidAt: m.primary ? `${month}-01` : undefined,
      invoice: m.primary ? '발행 완료' : '발행 대기',
      invoiceNo: m.primary ? `${month.replace('-', '')}-${String(m.memberNo).padStart(4, '0')}` : undefined,
      issuedAt: m.primary ? `${month}-02` : undefined,
      memo: m.primary ? '카드 자동결제 완료' : '',
    })
  })
  return rows
}

/** 회원사별 운영 상태 시드 — 격리·백업·저장용량·접속 */
export function seedOps(m: MemberOrg, today = todayISO()): MemberOps {
  const base: MemberOps = {
    isolation: m.primary ? '전용 스키마' : m.status === '승인대기' ? '준비 중' : '공용 스키마(행 분리)',
    isolatedAt: m.joinedAt,
    backup: m.status === '이용정지' ? '지연' : '정상',
    backupAt: `${today} 04:10`,
    storageUsedMb: Math.round(m.residents * 8 + m.staffCount * 3 + (m.id === 'm-areumdaun' ? 240 : 0)),
    storageLimitMb: m.plan === '스탠다드' ? 2048 : m.plan === '베이직' ? 1024 : 512,
    activeStaff7d: Math.max(0, Math.round(m.staffCount * (m.status === '이용정지' ? 0 : 0.86))),
    recordsToday: m.residents * (m.status === '이용정지' ? 0 : 5) + Math.round(m.staffCount * 0.8),
    traffic: m.status === '이용정지' ? '지연' : '정상',
    trafficPct: Math.min(99, Math.round(12 + m.residents * 1.3 + m.staffCount)),
    apiLatencyMs: m.status === '이용정지' ? 480 : m.residents > 30 ? 186 : 92,
  }
  if (m.id === 'm-areumdaun') return { ...base, backup: '정상', traffic: '정상', trafficPct: 24, apiLatencyMs: 88 }
  return base
}

/** 오래된 저장본에 정산·운영 값이 없으면 읽을 때 채운다 */
export function ensureHqData(hq: HqState, today = todayISO()): HqState {
  const members = (hq.members ?? []).map((m) => (m.ops ? m : { ...m, ops: seedOps(m, today) }))
  const billing = hq.billing?.length ? hq.billing : seedBilling(members, today)
  /* 1,000개 회원사 시뮬레이션 자리 — 저장본에 없으면 꺼진 상태로 채운다 */
  const bench = { on: !!hq.bench?.on, status: hq.bench?.status ?? {}, billing: hq.bench?.billing ?? {} }
  return { ...hq, members, billing, bench }
}

export function seedHq(today = todayISO()): HqState {
  const stamp = nowStamp()
  const members: MemberOrg[] = [
    {
      id: 'm-areumdaun',
      memberNo: 1,
      name: '아름다운요양원',
      facilityTypes: ['노인요양공동생활가정'],
      evalSet: evalSetOf(['노인요양공동생활가정']),
      bizNo: '000-00-00000',
      ceo: '이상훈',
      contact: '김병조',
      phone: '031-000-0000',
      email: 'help@example.kr',
      address: '경기도 000시 000로 00 (가상 주소)',
      plan: '스탠다드',
      status: '활성',
      primary: true,
      appliedAt: '2025-12-20',
      joinedAt: '2026-01-05',
      residents: 9,
      staffCount: 7,
      lastAccess: `${today} 07:36`,
      evalPct: 83,
      remoteConsent: '허용',
      memo: '이 화면의 실제 기관 — 원격 지원 시 지금 데이터로 열립니다. 시제품 편의를 위해 원격 허용 ON.',
    },
    {
      id: 'm-gimpo',
      memberNo: 2,
      name: '김포효도마을',
      facilityTypes: ['노인요양시설', '주야간보호'],
      evalSet: evalSetOf(['노인요양시설', '주야간보호']),
      bizNo: '000-00-10001',
      ceo: '박영수',
      contact: '이정민',
      phone: '031-000-1001',
      email: 'gimpo@example.kr',
      address: '경기도 김포시 000로 00',
      plan: '체험',
      status: '활성',
      appliedAt: addDays(today, -21),
      joinedAt: addDays(today, -20),
      trialEndsAt: addDays(today, 13),
      residents: 42,
      staffCount: 28,
      lastAccess: addDays(today, -1),
      evalPct: 61,
      remoteConsent: '요청 시 허용',
      memo: '체험 14일 남음 — 정식 전환 상담 예정. 40지표 61%.',
    },
    {
      id: 'm-hangang',
      memberNo: 3,
      name: '한강실버홈',
      facilityTypes: ['노인요양시설'],
      evalSet: evalSetOf(['노인요양시설']),
      bizNo: '000-00-10002',
      ceo: '최미경',
      contact: '최미경',
      phone: '02-000-2002',
      email: 'hangang@example.kr',
      address: '서울시 000구 000로 00',
      plan: '베이직',
      status: '승인대기',
      appliedAt: addDays(today, -2),
      residents: 0,
      staffCount: 0,
      lastAccess: '—',
      evalPct: 0,
      remoteConsent: '요청 시 허용',
      memo: '가입 신청 — 사업자등록증·장기요양기관 지정서 확인 후 승인.',
    },
    {
      id: 'm-haetsal',
      memberNo: 4,
      name: '햇살노인요양공동생활가정',
      facilityTypes: ['노인요양공동생활가정'],
      evalSet: evalSetOf(['노인요양공동생활가정']),
      bizNo: '000-00-10003',
      ceo: '정해원',
      contact: '정해원',
      phone: '031-000-3003',
      email: 'haetsal@example.kr',
      address: '경기도 000군 000읍 00',
      plan: '스탠다드',
      status: '이용정지',
      appliedAt: addDays(today, -160),
      joinedAt: addDays(today, -150),
      residents: 9,
      staffCount: 6,
      lastAccess: addDays(today, -18),
      evalPct: 44,
      remoteConsent: '중지',
      memo: '이용요금 2개월 미납 — 정지. 연락 두절, 해제 시 미납 정산 조건.',
    },
    {
      id: 'm-saebom',
      memberNo: 5,
      name: '새봄요양원',
      facilityTypes: ['주야간보호', '방문요양', '방문목욕'],
      evalSet: evalSetOf(['주야간보호', '방문요양', '방문목욕']),
      bizNo: '000-00-10004',
      ceo: '한지훈',
      contact: '오세라',
      phone: '031-000-4004',
      email: 'saebom@example.kr',
      address: '경기도 000시 000로 00',
      plan: '베이직',
      status: '활성',
      appliedAt: addDays(today, -90),
      joinedAt: addDays(today, -88),
      residents: 28,
      staffCount: 19,
      lastAccess: `${today} 06:50`,
      evalPct: 72,
      remoteConsent: '허용',
      memo: '베이직 — 주야간보호·방문요양·방문목욕 병설. 평가 매뉴얼·공단 서식 배포 대상.',
    },
    {
      id: 'm-hangyeol',
      memberNo: 6,
      name: '한결재가센터',
      facilityTypes: ['방문요양', '방문간호'],
      evalSet: evalSetOf(['방문요양', '방문간호']),
      bizNo: '000-00-10005',
      ceo: '서민호',
      contact: '김유진',
      phone: '031-000-5005',
      email: 'hangyeol@example.kr',
      address: '경기도 000시 000로 00',
      plan: '베이직',
      status: '활성',
      appliedAt: addDays(today, -46),
      joinedAt: addDays(today, -44),
      residents: 0,
      staffCount: 12,
      lastAccess: addDays(today, -2),
      evalPct: 58,
      remoteConsent: '요청 시 허용',
      memo: '재가급여 전용(방문요양·방문간호) — 시설 수급자 없이 방문 기록 중심. 유형별 평가 세트 전환 대상.',
    },
  ]

  const requests: RemoteRequest[] = [
    {
      id: 'rq1',
      memberId: 'm-gimpo',
      at: addDays(today, -0) + ' 08:40',
      by: '회원사',
      reason: '2-1 요양급여 제공기록에서 식사 도움을 저장하면 화면이 멈춥니다. 확인 부탁드립니다.',
      status: '대기',
    },
  ]

  const releases: HqRelease[] = [
    {
      id: 'rel1',
      kind: '매뉴얼',
      title: '2025년 평가 매뉴얼 40지표 — 2026년 12월 개정판',
      version: '2026-12',
      body: '40지표 중 17번(정보제공) 게시 항목과 27번(욕창) 기록 주기를 보완했습니다. 10-11 평가 매뉴얼에 반영되어 지표별 판정 기준이 함께 바뀝니다.',
      targets: [],
      status: '배포됨',
      createdAt: addDays(today, -4),
      distributedAt: addDays(today, -3),
      author: HQ_NAME,
    },
    {
      id: 'rel2',
      kind: '서식',
      title: '공단 표준 서식 12종 — 2026년 11월 판',
      version: '2026-11',
      body: '급여제공계획·결과평가·운영위원회 회의록 서식의 결재란 칸 폭을 조정했습니다. 기존 작성본은 그대로 두고 새로 만드는 문서부터 적용됩니다.',
      targets: [],
      status: '배포됨',
      createdAt: addDays(today, -12),
      distributedAt: addDays(today, -10),
      author: HQ_NAME,
    },
    {
      id: 'rel3',
      kind: '공지',
      title: '12월 정기 서비스 점검 안내 (12/6 02:00~04:00)',
      version: '',
      body: '서버 점검 동안 로그인·기록 저장·출력이 잠시 멈춥니다. 야간 근무 기록은 점검 전후로 나누어 작성해 주세요. 점검 전에 저장한 자료는 그대로 이어집니다.',
      targets: [],
      status: '작성 중',
      createdAt: today,
      author: HQ_NAME,
    },
  ]

  const tickets: CsTicket[] = [
    {
      id: 't1',
      memberId: 'm-areumdaun',
      writerName: '김병조',
      title: '2-1 식사 도움 기록이 저장되지 않습니다',
      body: '어르신 3분 식사 도움을 입력하고 저장을 누르면 잠깐 멈췄다가 값이 사라집니다. 오늘 오전부터 그렇습니다.',
      screen: '2-1',
      urgency: '급함',
      status: '처리 중',
      createdAt: addDays(today, -1) + ' 09:12',
      replies: [
        {
          at: addDays(today, -1) + ' 09:40',
          by: HQ_NAME,
          text: '2-1 식사 도움 탭 저장 경로를 확인했습니다. 원격 지원으로 들어가 같은 화면을 재현해 보겠습니다. 잠시만 기다려 주세요.',
        },
      ],
      assignee: HQ_NAME,
    },
    {
      id: 't2',
      memberId: 'm-gimpo',
      writerName: '이정민',
      title: '보호자 서명 링크가 열리지 않아요',
      body: '보호자에게 보낸 서명 링크를 누르면 빈 화면이 나옵니다. 휴대폰은 안드로이드입니다.',
      screen: '10-12',
      urgency: '급함',
      status: '접수',
      createdAt: addDays(today, -1) + ' 15:05',
      replies: [],
    },
    {
      id: 't3',
      memberId: 'm-hangang',
      writerName: '최미경',
      title: '가입 승인 후 직원 초대는 어디서 하나요?',
      body: '가입 신청은 했는데 승인 전입니다. 승인되면 직원 계정은 어떻게 만드나요?',
      screen: '0',
      urgency: '보통',
      status: '답변 완료',
      createdAt: addDays(today, -2) + ' 11:20',
      replies: [
        {
          at: addDays(today, -2) + ' 13:02',
          by: HQ_NAME,
          text: '승인되면 기관 대표 계정으로 로그인한 뒤 5-1 직원 정보의 [직원 초대]에서 코드를 발급하실 수 있습니다. 그 코드로 직원이 가입 신청하면 대표가 승인합니다.',
        },
      ],
      assignee: HQ_NAME,
    },
    {
      id: 't4',
      memberId: 'm-haetsal',
      writerName: '정해원',
      title: '평가 매뉴얼 40지표가 보이지 않습니다',
      body: '10-11 평가 매뉴얼을 눌러도 목록이 비어 있습니다. 이용 정지와 관계가 있나요?',
      screen: '10-11',
      urgency: '보통',
      status: '접수',
      createdAt: addDays(today, -3) + ' 10:30',
      replies: [],
    },
  ]

  const audit: HqAudit[] = [
    {
      id: 'a1',
      at: addDays(today, -3) + ' 10:12',
      actor: HQ_NAME,
      action: '공지 배포',
      detail: '평가 매뉴얼 2026-12 개정판을 전체 회원사에 배포했습니다.',
    },
    {
      id: 'a2',
      at: addDays(today, -5) + ' 16:40',
      actor: HQ_NAME,
      memberId: 'm-saebom',
      memberName: '새봄요양원',
      action: '원격 접속',
      detail: '회원사 요청으로 원격 지원을 시작했습니다.',
    },
    {
      id: 'a3',
      at: addDays(today, -5) + ' 16:58',
      actor: HQ_NAME,
      memberId: 'm-saebom',
      memberName: '새봄요양원',
      action: '원격 종료',
      detail: '원격 지원을 종료했습니다. (18분)',
    },
    {
      id: 'a4',
      at: addDays(today, -20) + ' 09:00',
      actor: HQ_NAME,
      memberId: 'm-gimpo',
      memberName: '김포효도마을',
      action: '회원 승인',
      detail: '체험 요금제로 가입을 승인했습니다.',
    },
    {
      id: 'a5',
      at: stamp,
      actor: HQ_NAME,
      memberId: 'm-hangang',
      memberName: '한강실버홈',
      action: '가입 신청',
      detail: '홈페이지 가입 신청을 접수했습니다. (베이직)',
    },
  ]

  return {
    session: null,
    remote: null,
    members: members.map((m) => ({ ...m, orgs: ORGS[m.id] ?? [], ops: seedOps(m, today) })),
    requests,
    releases,
    tickets,
    audit,
    service: seedService(),
    billing: seedBilling(members, today),
  }
}
