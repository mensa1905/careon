/* ────────────────────────────────────────────────────────────
 * 월간 점검표 항목 — 6-2 일일점검 · 6-3 정기점검 · 6-3-1 감염병 관리
 * 케어포 화면의 점검 구분과 「노인복지시설 안전관리 매뉴얼」 점검 항목을 참고해
 * 하루/월 단위로 한 장에 찍는 형태로 묶었다. 값은 ○ 양호 / △ 보완 / × 미실시.
 * ──────────────────────────────────────────────────────────── */

export interface CheckItem {
  key: string
  label: string
}

export interface CheckGroup {
  label: string
  items: CheckItem[]
}

export interface CheckSet {
  screen: string
  no: string
  title: string
  sub: string
  /** 점검 주기 안내 */
  cycle: string
  /** 인쇄 제목 */
  printTitle: string
  groups: CheckGroup[]
  /** 이 점검표가 근거가 되는 평가 지표 */
  indicators: string
}

export const CHECK_SETS: Record<string, CheckSet> = {
  'm-6-2': {
    screen: 'm-6-2',
    no: '6-2',
    title: '일일점검',
    sub: '야간보호·간호비품·급식운영·위생·시설안전·인계사항을 매일 한 장으로 점검합니다.',
    cycle: '매일 1회 · 야간 근무자 인계 전',
    printTitle: '일일점검표',
    indicators: '지표 26 시설 안전점검 · 지표 30 급식 위생 · 지표 31 감염 예방',
    groups: [
      {
        label: '야간보호',
        items: [
          { key: 'n1', label: '2시간 간격 순회' },
          { key: 'n2', label: '야간 인수인계 실시' },
          { key: 'n3', label: '응급벨 작동 확인' },
          { key: 'n4', label: '야간 투약 확인' },
        ],
      },
      {
        label: '간호비품',
        items: [
          { key: 'c1', label: '응급카트 약품 유효기간' },
          { key: 'c2', label: '혈압계·체온계 작동' },
          { key: 'c3', label: '산소·흡인기 준비' },
          { key: 'c4', label: '소독제·거즈 재고' },
        ],
      },
      {
        label: '급식운영',
        items: [
          { key: 'f1', label: '식재료 보관온도' },
          { key: 'f2', label: '조리실 위생·종사자 복장' },
          { key: 'f3', label: '식사 전 손위생' },
          { key: 'f4', label: '잔반·유분 처리' },
        ],
      },
      {
        label: '위생점검',
        items: [
          { key: 'h1', label: '기저귀 교체·욕창 예방' },
          { key: 'h2', label: '침상·리넨 청결' },
          { key: 'h3', label: '화장실·욕실 소독' },
          { key: 'h4', label: '쓰레기 분리·배출' },
        ],
      },
      {
        label: '시설안전',
        items: [
          { key: 's1', label: '소화기 압력·위치' },
          { key: 's2', label: '비상구 폐쇄 여부' },
          { key: 's3', label: '미끄럼 방지·문단속' },
          { key: 's4', label: '난방·온도 적정' },
        ],
      },
      {
        label: '인계사항',
        items: [
          { key: 'p1', label: '사고·특이사항 보고' },
          { key: 'p2', label: '보호자 연락 완료' },
          { key: 'p3', label: '외출·외박 복귀 확인' },
          { key: 'p4', label: '다음 날 일정 공유' },
        ],
      },
    ],
  },
  'm-6-3': {
    screen: 'm-6-3',
    no: '6-3',
    title: '정기점검',
    sub: '소방·전기·가스·급수·승강기·방역을 월 1회 이상 점검하고 점검기관과 결과를 남깁니다.',
    cycle: '월 1회 · 외부 점검기관 방문 시',
    printTitle: '정기점검표',
    indicators: '지표 26 시설 안전점검 · 지표 37 소방·전기·가스 점검',
    groups: [
      {
        label: '소방',
        items: [
          { key: 'f1', label: '소화기·소화전 압력' },
          { key: 'f2', label: '화재감지기·경보 작동' },
          { key: 'f3', label: '피난통로·유도등' },
          { key: 'f4', label: '소방훈련·교육 기록' },
        ],
      },
      {
        label: '전기',
        items: [
          { key: 'e1', label: '누전차단기 작동' },
          { key: 'e2', label: '배선·콘센트 상태' },
          { key: 'e3', label: '비상발전기·비상등' },
          { key: 'e4', label: '절연저항 측정' },
        ],
      },
      {
        label: '가스',
        items: [
          { key: 'g1', label: '가스누출 경보기' },
          { key: 'g2', label: '배관·밸브 누출' },
          { key: 'g3', label: '환기·배기 상태' },
        ],
      },
      {
        label: '급수·수질',
        items: [
          { key: 'w1', label: '저수조 청소' },
          { key: 'w2', label: '수질검사 성적' },
          { key: 'w3', label: '정수기 필터 교체' },
        ],
      },
      {
        label: '승강기·계단',
        items: [
          { key: 'v1', label: '승강기 정기검사' },
          { key: 'v2', label: '난간·미끄럼 방지' },
          { key: 'v3', label: '계단 조명·손잡이' },
        ],
      },
      {
        label: '소독·방역',
        items: [
          { key: 'd1', label: '정기 소독 실시' },
          { key: 'd2', label: '해충·쥐 방제' },
          { key: 'd3', label: '방역 일지 기록' },
        ],
      },
    ],
  },
  'm-6-3-1': {
    screen: 'm-6-3-1',
    no: '6-3-1',
    title: '감염병 관리',
    sub: '호흡기·접촉 감염 예방 활동을 주 1회 점검합니다. 유행 시기에는 매일 기록합니다.',
    cycle: '주 1회 · 감염병 유행 시 매일',
    printTitle: '감염병 관리 점검표',
    indicators: '지표 31 감염 예방 관리 · 지표 32 종사자 건강관리',
    groups: [
      {
        label: '손위생·보호구',
        items: [
          { key: 'i1', label: '손소독제 비치·충전' },
          { key: 'i2', label: '마스크·장갑 착용' },
          { key: 'i3', label: '손위생 교육·점검' },
        ],
      },
      {
        label: '증상 감시',
        items: [
          { key: 'i4', label: '발열·호흡기 증상 모니터링' },
          { key: 'i5', label: '종사자 건강 자가확인' },
          { key: 'i6', label: '방문객 발열 확인' },
        ],
      },
      {
        label: '환경 관리',
        items: [
          { key: 'i7', label: '일 3회 환기' },
          { key: 'i8', label: '공용물품 소독' },
          { key: 'i9', label: '격리실 운영·물품' },
        ],
      },
      {
        label: '발생 시 조치',
        items: [
          { key: 'i10', label: '의심자 격리·검사' },
          { key: 'i11', label: '보고·역학조사 협조' },
          { key: 'i12', label: '접촉자 관리 기록' },
        ],
      },
    ],
  },
}

export const CHECK_MARKS = ['○', '△', '×'] as const
