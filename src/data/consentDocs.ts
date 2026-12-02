/* ────────────────────────────────────────────────────────────
 * 입소 시 제공문서 · 서약·동의서 표준 목록
 *  · 1-1 개인 편철 1-1-3 「각종 서약서 및 동의서」가 이 목록을 그대로 쓴다.
 *  · 저장본에 빠진 서류는 불러올 때 '미작성'으로 채워 넣는다(예전 저장본 호환).
 *  · 각 서류의 본문은 서약서·동의서 카드를 눌렀을 때 바로 펼쳐 보이는 전문이다.
 * ──────────────────────────────────────────────────────────── */

export interface DocSpec {
  key: string
  label: string
  /** 보호자 동의·서명이 필요한 서류인가 */
  consent: boolean
  /** 본문 머리 — 무엇에 대한 동의인지 */
  purpose: string
  /** 수집·이용 항목 (없으면 빈 배열) */
  items?: string[]
  /** 보유·이용 기간 */
  retention?: string
  /** 동의 문구 */
  statement: string
}

export const DOC_SPECS: DocSpec[] = [
  {
    key: 'contract',
    label: '입소 계약서',
    consent: true,
    purpose: '장기요양급여 이용계약(입소) 체결 — 계약 당사자·급여종류·수가·본인부담·제공일정',
    statement: '위 계약 내용을 설명받고 이에 동의하며, 계약서 1부와 약관 전문 1부를 받았습니다.',
  },
  {
    key: 'privacy',
    label: '개인정보 수집·이용 동의서',
    consent: true,
    purpose: '급여제공·건강관리·본인부담금 청구를 위한 개인정보 수집·이용',
    items: ['성명·생년월일·성별', '인정번호·인정등급·인정기간', '건강·투약·식사·배설 등 급여제공 기록', '보호자 성명·관계·연락처', '본인부담금 청구·수납 자료'],
    retention: '입소 기간 및 퇴소 후 5년(관련 법령이 정한 기간)',
    statement: '개인정보 수집·이용 목적과 항목, 보유기간을 설명받고 동의합니다.',
  },
  {
    key: 'portrait',
    label: '초상권(사진·영상) 사용 동의서',
    consent: true,
    purpose: '기관 홍보·프로그램 기록·보호자 안내를 위한 사진·영상 촬영 및 사용',
    items: ['프로그램 활동 사진·영상', '시설 행사 사진·영상', '보호자 안내용 활동 사진'],
    retention: '촬영일로부터 3년 또는 동의 철회 시까지',
    statement: '촬영·사용 범위를 설명받고 동의하며, 언제든지 철회할 수 있음을 확인합니다.',
  },
  {
    key: 'emergencyCare',
    label: '응급이송·응급처치 동의서',
    consent: true,
    purpose: '응급상황 발생 시 119 이송 및 응급처치, 진료정보 제공',
    items: ['응급상황 발생 시 119 신고·이송', '의료기관 진료 및 처치', '진료를 위한 건강정보 제공'],
    retention: '입소 기간 및 퇴소 후 5년',
    statement: '응급상황에서 지체 없이 이송·처치를 받는 것에 동의하며, 보호자에게 즉시 연락받기로 합니다.',
  },
  {
    key: 'cctv',
    label: 'CCTV 촬영(영상정보처리기기) 동의서',
    consent: true,
    purpose: '수급자 안전·사고 예방·분쟁 대응을 위한 영상정보처리기기 설치·운영',
    items: ['생활실·복도·공용공간 영상', '설치 대수·위치 안내', '보관·열람 절차 안내'],
    retention: '촬영일로부터 30일(관련 법령에 따른 경우 예외)',
    statement: '영상정보처리기기 설치·운영과 영상정보 처리 방법을 설명받고 동의합니다.',
  },
  {
    key: 'guide',
    label: '급여제공 안내문',
    consent: true,
    purpose: '급여 종류·제공 방법·일정·본인부담금 등 이용 안내',
    statement: '급여제공 안내문을 받고 내용을 설명받았습니다.',
  },
  {
    key: 'emergency',
    label: '응급연락 안내문',
    consent: true,
    purpose: '응급상황 시 연락 체계와 보호자 연락처 확인',
    statement: '응급연락 절차와 보호자 연락처를 확인했습니다.',
  },
  {
    key: 'std',
    label: '장기요양급여 이용 약관',
    consent: false,
    purpose: '입소 계약서에 첨부되는 표준약관(제10068호) 전문',
    statement: '약관 전문을 교부받았습니다.',
  },
]

export const DOC_SPEC_MAP: Record<string, DocSpec> = Object.fromEntries(DOC_SPECS.map((d) => [d.key, d]))

/** 저장본의 수급자 docs를 표준 목록에 맞춘다 — 빠진 서류는 '미작성'으로 채운다 */
export function ensureDocs<T extends { docs?: { key: string; label: string; state: '제공' | '미작성' | '필요시 안내' }[] }>(r: T): T {
  const current = r.docs ?? []
  const next = DOC_SPECS.filter((s) => s.key !== 'contract').map((s) => {
    const found = current.find((d) => d.key === s.key)
    return found ? { ...found, label: s.label } : { key: s.key, label: s.label, state: '미작성' as const }
  })
  /* 예전 저장본에만 있던 사용자 문서는 목록 끝에 그대로 남긴다 */
  const extra = current.filter((d) => !DOC_SPEC_MAP[d.key] && d.key !== 'contract')
  return { ...r, docs: [...next, ...extra] }
}
