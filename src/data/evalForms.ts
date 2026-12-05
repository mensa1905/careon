/**
 * 평가 확인 서류 · 공단서식 양식지 카탈로그 (42종 + 자체 서식)
 *  · 실버케어투데이 '발급 · 양식 › 평가 확인 서류만'(42종)과 같은 번호·서식명·대상·자동/손 칸 구성을 옮겼다.
 *  · 각 서식은 「라벨–칸」 표(작성 화면)와 「공단서식 양식」(출력 화면)을 함께 만든다.
 *    · fields : 제목·머리에 놓이는 칸 (auto 가 있으면 앱 기록에서 자동으로 채운다)
 *    · table  : 본문 표 (열 이름 + 행 만들기)
 *    · note   : 서식 아래 붙는 문구(붙임·유의사항)
 */

export type FormTarget = '기관' | '직원별' | '어르신별'
export type FormPeriod = 'month' | 'range' | 'year' | 'quarter' | 'none'
export type FieldKind = 'text' | 'multi' | 'date' | 'radio' | 'check' | 'time'

/** 앱 기록에서 자동으로 채우는 값 */
export type AutoKey =
  | 'orgName'
  | 'orgCode'
  | 'author'
  | 'today'
  | 'month'
  | 'year'
  | 'term'
  | 'residentName'
  | 'residentBirth'
  | 'residentGrade'
  | 'residentCert'
  | 'residentRoom'
  | 'residentAdmit'
  | 'guardian'
  | 'staffNames'
  | 'staffCount'
  | 'residentCount'
  | 'representative'

export interface FormField {
  key: string
  label: string
  kind?: FieldKind
  options?: string[]
  /** 자동으로 채우는 값 — 없으면 사람이 손으로 적는다 */
  auto?: AutoKey
  /** 필수 칸 (*) */
  required?: boolean
  /** 넓게 쓰는 칸 (1~3) */
  span?: 1 | 2 | 3
  placeholder?: string
}

export interface FormTable {
  /** 표 위 제목 (없으면 생략) */
  title?: string
  cols: string[]
  /** 행 수 또는 행을 만드는 방법 */
  rows?: number | 'residents' | 'staff' | 'dates'
  /** 첫 열에 들어갈 이름 (residents·staff 일 때 자동) */
  rowHead?: string
  /** 행 머리(점검 항목)를 직접 적는다 */
  rowLabels?: string[]
  /** 각 칸 안내 (예: '√') */
  cellHint?: string
}

export interface EvalFormDef {
  no: number
  title: string
  target: FormTarget
  period: FormPeriod
  fields: FormField[]
  tables?: FormTable[]
  note?: string
  /** 자체 서식(공단서식 번호 없음) */
  self?: boolean
}

const f = (
  key: string,
  label: string,
  opt: Omit<FormField, 'key' | 'label'> = {},
): FormField => ({ key, label, ...opt })

export const EVAL_FORM_CATALOG: EvalFormDef[] = [
  /* ── 운영위원회·회의 ── */
  {
    no: 8,
    title: '○○요양시설 운영위원회 정기(수시) 회의록',
    target: '기관',
    period: 'month',
    fields: [
      f('kind', '회의 구분', { kind: 'radio', options: ['정기', '수시'], required: true }),
      f('date', '일 시', { kind: 'date', auto: 'today', required: true }),
      f('time', '회의 시간', { kind: 'text', placeholder: '예: 14:00~15:30' }),
      f('place', '장 소', { required: true, placeholder: '예: 2층 프로그램실' }),
      f('attendStats', '출석 현황', { placeholder: '재적위원 5인 · 5인 출석' }),
      f('attendees', '출석위원', { kind: 'multi', span: 3, required: true, placeholder: '예: 홍길동(위원장·시설장), 김○○(종사자 대표), 이○○(보호자 대표)' }),
      f('absent', '불참위원', { kind: 'multi' }),
      f('agenda', '안건', { kind: 'multi', required: true }),
      f('result', '결과', { kind: 'multi', required: true }),
      f('staffRep', '종사자 대표 참석', { kind: 'radio', options: ['예', '아니오'] }),
      f('guardRep', '수급자·보호자 대표 참석', { kind: 'radio', options: ['예', '아니오'] }),
      f('body', '회의내용 (발언 요지)', { kind: 'multi', span: 3, required: true, placeholder: '위원장 / 간사 / 위원 발언을 구분해 적어 주세요' }),
      f('improve', '종사자 처우개선 의견·반영', { kind: 'multi' }),
      f('rights', '노인인권보호 교육 보고·학대예방 의견', { kind: 'multi' }),
      f('request', '건의사항', { kind: 'multi' }),
    ],
    note: '붙임 1. 참석자 서명 1부. 끝.',
  },
  {
    no: 12,
    title: '직원회의',
    target: '기관',
    period: 'month',
    fields: [
      f('date', '일 시', { kind: 'date', auto: 'month', required: true }),
      f('place', '장 소', {}),
      f('attendees', '참석자', { kind: 'multi', auto: 'staffNames', required: true }),
      f('agenda', '안건', { kind: 'multi', required: true }),
      f('body', '회의 내용', { kind: 'multi', span: 3, required: true }),
      f('result', '결정·전달사항', { kind: 'multi' }),
    ],
    note: '회의 결과는 다음 근무자에게 인계한다.',
  },
  {
    no: 70,
    title: '보호자 회의록',
    target: '기관',
    period: 'range',
    fields: [
      f('date', '일 시', { kind: 'date', auto: 'month', required: true }),
      f('place', '장 소', {}),
      f('attendees', '참석 보호자', { kind: 'multi', required: true }),
      f('agenda', '안건', { kind: 'multi' }),
      f('body', '회의 내용', { kind: 'multi', span: 3 }),
      f('result', '건의·결과', { kind: 'multi' }),
    ],
  },
  {
    no: 88,
    title: '사례관리 회의',
    target: '어르신별',
    period: 'range',
    fields: [
      f('date', '일 시', { kind: 'date', auto: 'month', required: true }),
      f('attendees', '참석자', { kind: 'multi', auto: 'staffNames' }),
      f('subject', '사례 내용', { kind: 'multi', span: 3, required: true }),
      f('discuss', '논의', { kind: 'multi' }),
      f('decision', '결정·조치', { kind: 'multi' }),
    ],
  },

  /* ── 시설·안전 ── */
  {
    no: 30,
    title: '소방훈련·교육 결과기록부',
    target: '기관',
    period: 'year',
    fields: [
      f('date', '훈련 일시', { kind: 'date', auto: 'month', required: true }),
      f('time', '시간', { placeholder: '예: 15:00~15:40' }),
      f('place', '장소', { required: true }),
      f('attendees', '참가자명', { kind: 'multi', required: true }),
      f('body', '훈련 내용', { kind: 'multi', span: 3, required: true, placeholder: '화재 상황 가정, 대피 경로, 역할 분담' }),
      f('result', '결과·개선사항', { kind: 'multi' }),
      f('photo', '훈련 사진', { placeholder: '사진 파일은 보관함에 올려 주세요' }),
    ],
    note: '붙임 1. 훈련 사진 1부. 끝.',
  },
  {
    no: 33,
    title: '소방시설현황',
    target: '기관',
    period: 'none',
    fields: [
      f('org', '기관명', { auto: 'orgName' }),
      f('date', '작성일', { kind: 'date', auto: 'today' }),
      f('author', '작성자', { auto: 'author' }),
    ],
    tables: [
      {
        title: '소방시설 설치 현황',
        cols: ['설비명', '설치 여부', '점검일', '비고'],
        rowLabels: ['소화기', '간이스프링클러', '자동화재탐지설비', '자동화재속보설비', '유도등·비상조명'],
        cellHint: '○ / ×',
      },
    ],
  },
  {
    no: 38,
    title: '화재예방 안전 점검표',
    target: '기관',
    period: 'month',
    fields: [
      f('date', '점검일', { kind: 'date', auto: 'month', required: true }),
      f('checker', '점검자', { auto: 'author', required: true }),
    ],
    tables: [
      {
        cols: ['점검 항목', '결과', '조치·비고'],
        rowLabels: ['소화기 압력·위치', '비상구 개방·표지', '피난 통로 장애물', '전기 콘센트·배선', '가스 밸브·경보기', '화재경보기 작동'],
        cellHint: '적 / 부적',
      },
    ],
  },
  {
    no: 36,
    title: '가스 안전 점검표',
    target: '기관',
    period: 'month',
    fields: [
      f('date', '점검일', { kind: 'date', auto: 'month', required: true }),
      f('checker', '점검자', { auto: 'author' }),
    ],
    tables: [
      {
        cols: ['점검 항목', '결과', '조치·비고'],
        rowLabels: ['가스 누출 여부', '연결 호스 상태', '중간밸브 잠금', '가스 경보기 작동', '환기 상태'],
        cellHint: '적 / 부적',
      },
    ],
  },
  {
    no: 37,
    title: '전기 안전 점검표',
    target: '기관',
    period: 'month',
    fields: [
      f('date', '점검일', { kind: 'date', auto: 'month', required: true }),
      f('checker', '점검자', { auto: 'author' }),
    ],
    tables: [
      {
        cols: ['점검 항목', '결과', '조치·비고'],
        rowLabels: ['누전차단기 작동', '콘센트·플러그 상태', '전선 피복 손상', '분전반 표시', '접지 상태'],
        cellHint: '적 / 부적',
      },
    ],
  },
  {
    no: 31,
    title: '소독증명서',
    target: '기관',
    period: 'month',
    fields: [
      f('company', '소독업체', { required: true }),
      f('date', '소독일자', { kind: 'date', auto: 'month', required: true }),
      f('body', '소독 내용·약제', { kind: 'multi', span: 3, required: true }),
      f('certNo', '증명서 번호', {}),
      f('cost', '지출 금액', { placeholder: '예: 120,000원' }),
    ],
    note: '소독업체 계약서·지출내역과 함께 보관한다.',
  },
  {
    no: 34,
    title: '간호비품 소독대장',
    target: '기관',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('author', '작성자', { auto: 'author' })],
    tables: [
      {
        cols: ['일자', '소독 대상(비품)', '소독 방법', '소독자', '비고'],
        rows: 4,
      },
    ],
  },
  {
    no: 29,
    title: '야간점검일지',
    target: '기관',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('author', '작성자', { auto: 'author' })],
    tables: [
      {
        cols: ['일자', '점검시간', '수급자 상태', '안전점검 내용', '점검자', '특이사항(인계)'],
        rows: 5,
        cellHint: '22시 이후 2회 이상',
      },
    ],
    note: '특이사항에는 주간→야간, 야간→주간 인계 내용을 구분해 적는다.',
  },

  /* ── 교육·인사 ── */
  {
    no: 50,
    title: '교육관리일지',
    target: '기관',
    period: 'month',
    fields: [
      f('date', '교육 일시', { kind: 'date', auto: 'month', required: true }),
      f('place', '교육 장소', {}),
      f('lecturer', '강사명', {}),
      f('subject', '교육 내용', { kind: 'multi', span: 3, required: true }),
      f('method', '교육 방법', { kind: 'radio', options: ['집합', '온라인', '현장실습', '서면'] }),
      f('attendees', '참석자명', { kind: 'multi', auto: 'staffNames', required: true }),
      f('time', '교육 시간', { placeholder: '예: 1시간' }),
    ],
    note: '참석자 서명은 붙임 서명부로 보관한다.',
  },
  {
    no: 52,
    title: '고충 접수 및 처리대장',
    target: '기관',
    period: 'range',
    fields: [f('author', '담당자', { auto: 'author' })],
    tables: [
      {
        cols: ['접수일', '대상(직원·수급자)', '고충 내용', '처리 내용', '처리일', '담당자'],
        rows: 3,
      },
    ],
    note: '고충처리함·고충처리지침과 함께 비치한다.',
  },
  {
    no: 49,
    title: '근골격계증상조사표',
    target: '직원별',
    period: 'year',
    fields: [
      f('staff', '직원명', { auto: 'staffNames', required: true }),
      f('date', '조사일', { kind: 'date', auto: 'today' }),
      f('part', '증상 부위', { kind: 'radio', options: ['목', '어깨', '허리', '손목', '무릎', '없음'] }),
      f('level', '증상 정도', { kind: 'radio', options: ['없음', '경미', '중간', '심함'] }),
      f('action', '조치', { kind: 'multi', span: 2 }),
    ],
  },
  {
    no: 55,
    title: '교육시간 관리 대장(종사자)',
    target: '기관',
    period: 'year',
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [
      {
        cols: ['직원명', '교육명', '교육시간', '이수일', '비고'],
        rows: 'staff',
        rowHead: '직원명',
      },
    ],
  },
  {
    no: 15,
    title: '자원봉사 활동일지',
    target: '기관',
    period: 'month',
    fields: [
      f('date', '일자', { kind: 'date', auto: 'month', required: true }),
      f('name', '봉사자명', { required: true }),
      f('body', '활동 내용', { kind: 'multi', span: 3 }),
      f('time', '활동 시간', {}),
      f('manager', '담당자', { auto: 'author' }),
    ],
  },
  {
    no: 10,
    title: '협약서',
    target: '기관',
    period: 'none',
    fields: [
      f('org', '기관명', { auto: 'orgName' }),
      f('partner', '협약 기관', { required: true }),
      f('from', '협약 시작', { kind: 'date', auto: 'today' }),
      f('to', '협약 종료', { kind: 'date' }),
      f('body', '협약 내용', { kind: 'multi', span: 3, required: true }),
    ],
    note: '협약서 사본 1부를 기관에 보관한다.',
  },

  /* ── 급여·기록 (어르신별) ── */
  {
    no: 62,
    title: '욕구조사기록지',
    target: '어르신별',
    period: 'year',
    fields: [
      f('date', '조사일', { kind: 'date', auto: 'today', required: true }),
      f('writer', '작성자', { auto: 'author' }),
      f('body1', '신체·재활 욕구', { kind: 'multi', span: 3 }),
      f('body2', '질병·인지·의사소통 욕구', { kind: 'multi', span: 3 }),
      f('body3', '구강·영양 욕구', { kind: 'multi', span: 3 }),
      f('body4', '가족·환경·주관적 욕구', { kind: 'multi', span: 3 }),
      f('body5', '자원이용 욕구·총평', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 60,
    title: '사정 기록지(초기사정, 재사정)',
    target: '어르신별',
    period: 'year',
    fields: [
      f('date', '사정일', { kind: 'date', auto: 'today', required: true }),
      f('writer', '사정자', { auto: 'author' }),
      f('kind', '구분', { kind: 'radio', options: ['초기사정', '재사정'] }),
      f('body', '사정 내용', { kind: 'multi', span: 3, required: true }),
      f('opinion', '종합의견', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 64,
    title: '장기요양급여 제공 계획서(시설급여·주야간·단기)',
    target: '어르신별',
    period: 'year',
    fields: [
      f('date', '작성일자', { kind: 'date', auto: 'today', required: true }),
      f('writer', '작성자명', { auto: 'author', required: true }),
      f('goal', '장기요양 세부목표', { kind: 'multi', span: 3, required: true }),
      f('need', '장기요양 필요내용', { kind: 'multi', span: 3 }),
      f('service', '세부제공내용', { kind: 'multi', span: 3, required: true }),
      f('count', '횟수 또는 시간', { placeholder: '예: 주 3회 · 1회 40분' }),
      f('opinion', '종합의견', { kind: 'multi', span: 3 }),
      f('agree', '수급자(보호자) 확인서명', { placeholder: '서명 또는 동의 여부' }),
    ],
  },
  {
    no: 71,
    title: '수급자 상담일지 1',
    target: '어르신별',
    period: 'range',
    fields: [
      f('date', '상담일자', { kind: 'date', auto: 'today', required: true }),
      f('staff', '상담직원명', { auto: 'author', required: true }),
      f('method', '상담방법', { kind: 'radio', options: ['대면', '전화', '서면'] }),
      f('target', '상담대상자(관계)', { auto: 'guardian', required: true }),
      f('body', '상담내용', { kind: 'multi', span: 3, required: true }),
      f('action', '조치·반영', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 72,
    title: '수급자 상담일지 2',
    target: '어르신별',
    period: 'range',
    fields: [
      f('date', '상담일자', { kind: 'date', auto: 'today', required: true }),
      f('staff', '상담직원명', { auto: 'author', required: true }),
      f('method', '상담방법', { kind: 'radio', options: ['대면', '전화', '서면'] }),
      f('target', '상담대상자(관계)', { auto: 'guardian' }),
      f('body', '상담내용', { kind: 'multi', span: 3, required: true }),
      f('action', '조치·반영', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 73,
    title: '건강관리 기록부',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('writer', '작성자', { auto: 'author' })],
    tables: [
      { cols: ['측정일', '혈압', '맥박', '체온', '체중', '특이사항'], rows: 3 },
    ],
  },
  {
    no: 74,
    title: '입소자 간호기록지 1',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' })],
    tables: [{ cols: ['일자', '시간', '관찰·처치 내용', '작성자'], rows: 5 }],
  },
  {
    no: 75,
    title: '입소자 간호기록지 2',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' })],
    tables: [{ cols: ['일자', '시간', '관찰·처치 내용', '작성자'], rows: 5 }],
  },
  {
    no: 76,
    title: '간호급여제공기록지',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' })],
    tables: [{ cols: ['일자', '제공 내용', '시간', '제공자'], rows: 5 }],
  },
  {
    no: 77,
    title: '간호경과기록(NURSING PROGRESS NOTES)',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' })],
    tables: [{ cols: ['일자', '경과', '조치', '작성자'], rows: 5 }],
  },
  {
    no: 78,
    title: '병원입원기록지',
    target: '어르신별',
    period: 'month',
    fields: [
      f('date', '입원일', { kind: 'date', auto: 'month', required: true }),
      f('hospital', '병원명', { required: true }),
      f('reason', '입원 사유', { kind: 'multi', span: 2 }),
      f('outDate', '퇴원일', { kind: 'date' }),
      f('progress', '경과·조치', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 79,
    title: '장기요양급여 제공기록지(시설급여/단기보호)',
    target: '어르신별',
    period: 'month',
    fields: [
      f('org', '장기요양기관명', { auto: 'orgName' }),
      f('orgCode', '기관기호', { auto: 'orgCode' }),
      f('month', '해당 월', { auto: 'month' }),
      f('state', '수급자 상태', { placeholder: '와상 · 치매 · 기저귀 · 욕창부위 등' }),
    ],
    tables: [
      {
        title: '급여 제공 기록',
        cols: ['일자', '신체활동지원(세면·목욕·식사·체위변경·화장실·이동)', '인지관리 및 의사소통', '건강 및 간호관리(혈압·체온·간호)', '기능회복훈련', '작성자 성명(서명)'],
        rows: 3,
        cellHint: '√',
      },
    ],
    note: '수급자의 입·퇴소시간, 외박 및 복귀시간, 외출시간을 함께 적는다.',
  },
  {
    no: 80,
    title: '급여제공결과평가',
    target: '어르신별',
    period: 'range',
    fields: [
      f('date', '평가일자', { kind: 'date', auto: 'today', required: true }),
      f('writer', '작성자명', { auto: 'author', required: true }),
      f('body', '총평 또는 종합소견', { kind: 'multi', span: 3, required: true }),
      f('replan', '30일 이내 급여제공계획 재작성', { kind: 'radio', options: ['재작성함', '해당 없음'] }),
    ],
  },
  {
    no: 82,
    title: '집중배설관찰기록표',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('writer', '작성자', { auto: 'author' })],
    tables: [{ cols: ['일자', '시간', '배설 상태(양·색·형태)', '조치'], rows: 5 }],
  },
  {
    no: 83,
    title: '체위변경 기록지',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('writer', '작성자', { auto: 'author' })],
    tables: [{ cols: ['일자', '시간', '체위(좌·우·앙와위)', '피부 상태', '작성자'], rows: 6, cellHint: '2시간마다' }],
  },
  {
    no: 84,
    title: '욕창 상태 평가 도구',
    target: '어르신별',
    period: 'range',
    fields: [
      f('date', '평가일', { kind: 'date', auto: 'today', required: true }),
      f('part', '부위', { required: true }),
      f('size', '크기', { placeholder: '예: 2.0 × 1.5cm' }),
      f('stage', '단계', { kind: 'radio', options: ['1단계', '2단계', '3단계', '4단계', '심부조직손상', '회복'] }),
      f('exudate', '삼출물·주변 피부', {}),
      f('action', '조치 내용', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 86,
    title: '프로그램 운영 기록지',
    target: '기관',
    period: 'month',
    fields: [
      f('name', '프로그램명', { required: true }),
      f('date', '일자', { kind: 'date', auto: 'month', required: true }),
      f('time', '시간', {}),
      f('leader', '진행자명', { auto: 'author' }),
      f('attendees', '참석자명', { kind: 'multi' }),
      f('body', '진행 내용', { kind: 'multi', span: 3, required: true }),
    ],
  },
  {
    no: 87,
    title: '투약관리 일지',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('writer', '작성자', { auto: 'author' })],
    tables: [{ cols: ['투약일자', '투약시간', '약품명', '투약량', '잔량', '제공자명'], rows: 5, cellHint: '실제 시각' }],
  },
  {
    no: 85,
    title: '입·퇴원/진료/검진 관리 상황부',
    target: '기관',
    period: 'year',
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [
      { cols: ['일자', '수급자명', '구분(입원·진료·검진)', '기관·병원', '비고'], rows: 'residents', rowHead: '수급자명' },
    ],
  },
  {
    no: 94,
    title: '전원/퇴소 연계기록지',
    target: '어르신별',
    period: 'none',
    fields: [
      f('date', '작성일자', { kind: 'date', auto: 'today', required: true }),
      f('grade', '등급', { auto: 'residentGrade' }),
      f('state', '심신기능 상태', { kind: 'multi', span: 3 }),
      f('given', '제공한 급여', { kind: 'multi', span: 3 }),
      f('after', '퇴소 후 서비스 이용계획', { kind: 'multi', span: 3 }),
      f('provider', '제공자명', { auto: 'author' }),
      f('receiver', '수령자명', {}),
    ],
    note: '연계기록지 사본(부본)과 제공대장을 함께 보관한다.',
  },
  {
    no: 96,
    title: '사례관리 종결 및 평가 기록지',
    target: '어르신별',
    period: 'none',
    fields: [
      f('date', '종결일', { kind: 'date', auto: 'today' }),
      f('body', '평가 내용', { kind: 'multi', span: 3 }),
      f('writer', '작성자', { auto: 'author' }),
    ],
  },
  {
    no: 65,
    title: '진료기록부',
    target: '어르신별',
    period: 'month',
    fields: [
      f('date', '진찰일', { kind: 'date', auto: 'month', required: true }),
      f('doctor', '의사명', { required: true }),
      f('opinion', '진찰 소견', { kind: 'multi', span: 3, required: true }),
      f('rx', '처방·조치', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 22,
    title: '약품점검대장',
    target: '기관',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('author', '점검자', { auto: 'author' })],
    tables: [{ cols: ['일자', '의약품명', '효능', '사용기한', '점검자명', '폐기일자'], rows: 3 }],
  },
  {
    no: 23,
    title: '식단표(월간)',
    target: '기관',
    period: 'month',
    fields: [
      f('month', '해당 월', { auto: 'month' }),
      f('writer', '작성자(영양사)', { auto: 'author' }),
      f('target', '대상 인원', { auto: 'residentCount' }),
    ],
    tables: [{ cols: ['일자', '아침', '점심', '저녁', '간식'], rows: 7, cellHint: '1식 4찬' }],
    note: '식단표는 게시판에 게시하고, 기피식품·대체식품 제공은 급여제공기록지에 남긴다.',
  },

  /* ── 자체 서식 (공단서식 번호 없음) ── */
  {
    no: 901,
    title: '운영규정 비치·개정 기록',
    target: '기관',
    period: 'none',
    self: true,
    fields: [
      f('date', '작성일', { kind: 'date', auto: 'today' }),
      f('ver', '운영규정 버전', { placeholder: '예: 2026년 개정판' }),
      f('items', '11개 항목 비치 확인', { kind: 'multi', span: 3, placeholder: '목적·조직·인사·급여·안전·인권 등 11개 항목' }),
      f('body', '개정 절차(이사회·운영위원회·직원회의)', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 902,
    title: '사업계획서·사업평가서',
    target: '기관',
    period: 'year',
    self: true,
    fields: [
      f('year', '사업 연도', { auto: 'year' }),
      f('field', '분야', { kind: 'radio', options: ['급여제공', '기관운영', '지역사회'] }),
      f('name', '세부사업명', { required: true }),
      f('goal', '목표', { kind: 'multi', span: 2 }),
      f('body', '내용·대상', { kind: 'multi', span: 3 }),
      f('budget', '예산(총수입·총지출)', { placeholder: '예: 수입 00만원 / 지출 00만원' }),
      f('plan', '추진 일정', { kind: 'multi', span: 2 }),
      f('review', '전년도 결과평가·차기 반영', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 903,
    title: '제공·안내 대장',
    target: '기관',
    period: 'range',
    self: true,
    fields: [f('author', '작성자', { auto: 'author' })],
    tables: [{ cols: ['일자', '수급자명', '보호자명(관계)', '안내 내용', '안내 방법', '담당자'], rows: 4 }],
  },
  {
    no: 904,
    title: '질 향상(QI) 활동 기록',
    target: '기관',
    period: 'year',
    self: true,
    fields: [
      f('date', '활동일', { kind: 'date', auto: 'today' }),
      f('subject', '개선 주제', { required: true }),
      f('body', '활동 내용', { kind: 'multi', span: 3 }),
      f('result', '개선 결과·다음 계획', { kind: 'multi', span: 3 }),
    ],
  },
  {
    no: 905,
    title: '실내환기 일일 점검표',
    target: '기관',
    period: 'month',
    self: true,
    fields: [f('month', '해당 월', { auto: 'month' }), f('author', '점검자', { auto: 'author' })],
    tables: [
      {
        cols: ['일자', '오전 환기(시각)', '오후 환기(시각)', '실내온도', '습도', '비고'],
        rows: 7,
        cellHint: '1일 3회 이상',
      },
    ],
  },
  {
    no: 906,
    title: '낙상예방 환경 자가 점검표',
    target: '기관',
    period: 'quarter',
    self: true,
    fields: [f('date', '점검일', { kind: 'date', auto: 'today' }), f('checker', '점검자', { auto: 'author' })],
    tables: [
      {
        cols: ['점검 항목', '결과', '조치'],
        rowLabels: ['문턱 제거', '복도·화장실 안전손잡이', '미끄럼방지 매트', '야간 조명', '호출벨 작동', '침대 높이·난간'],
        cellHint: '적 / 부적',
      },
    ],
  },
  {
    no: 907,
    title: '영상정보 열람대장',
    target: '기관',
    period: 'range',
    self: true,
    fields: [f('author', '담당자', { auto: 'author' })],
    tables: [
      {
        cols: ['구분(이용·제공·열람)', '이용일자', '요청자(성명·연락처)', '파일명·형태', '이용목적', '이용시간', '담당자'],
        rows: 3,
      },
    ],
    note: 'CCTV 내부관리계획과 함께 보관한다.',
  },
  {
    no: 908,
    title: '게시물·정보공개 점검표',
    target: '기관',
    period: 'quarter',
    self: true,
    fields: [f('date', '점검일', { kind: 'date', auto: 'today' }), f('checker', '점검자', { auto: 'author' })],
    tables: [
      {
        cols: ['게시물', '게시 여부', '게시일', '비고'],
        rowLabels: ['비급여 비용', '식단표', '직원 배치', '프로그램 일정', '화재·영업·배상책임 보험 증권'],
        cellHint: '○ / ×',
      },
    ],
  },
  {
    no: 909,
    title: '사고·응급 대장',
    target: '기관',
    period: 'range',
    self: true,
    fields: [f('author', '작성자', { auto: 'author' })],
    tables: [{ cols: ['일자', '수급자명', '상황', '조치·이송', '보고 대상', '담당자'], rows: 3 }],
  },
  {
    no: 910,
    title: '관절가동범위(ROM) 비교표',
    target: '어르신별',
    period: 'year',
    self: true,
    fields: [
      f('date', '작성일', { kind: 'date', auto: 'today' }),
      f('writer', '작성자', { auto: 'author' }),
      f('body', '이전 사정 대비 변화', { kind: 'multi', span: 3 }),
    ],
    tables: [
      {
        cols: ['관절', '이전 각도', '현재 각도', '변화', '조치'],
        rowLabels: ['어깨', '팔꿈치', '손목', '고관절', '무릎', '발목'],
      },
    ],
  },
  {
    no: 911,
    title: '예방접종 대장',
    target: '기관',
    period: 'year',
    self: true,
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [{ cols: ['수급자명', '백신 종류', '접종일', '접종기관', '동의 여부'], rows: 'residents', rowHead: '수급자명' }],
  },
  {
    no: 912,
    title: '욕창 치유율 산출표',
    target: '기관',
    period: 'year',
    self: true,
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [{ cols: ['수급자명', '발생일', '부위', '치유일', '치유 여부'], rows: 'residents', rowHead: '수급자명' }],
  },
  {
    no: 913,
    title: '장기근속 현황표',
    target: '기관',
    period: 'year',
    self: true,
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [{ cols: ['직원명', '직종', '입사일', '근속기간', '장기근속 장려금 청구'], rows: 'staff', rowHead: '직원명' }],
  },
  {
    no: 914,
    title: '서비스 만족도 조사 집계표',
    target: '기관',
    period: 'year',
    self: true,
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [{ cols: ['조사일', '대상', '친절도', '청결도', '전반 만족도', '개선 의견'], rows: 4 }],
  },
  {
    no: 915,
    title: '급여제공지침·인권지침 비치 점검표',
    target: '기관',
    period: 'year',
    self: true,
    fields: [f('date', '점검일', { kind: 'date', auto: 'today' }), f('checker', '점검자', { auto: 'author' })],
    tables: [
      {
        cols: ['지침', '비치', '교육 여부', '비고'],
        rowLabels: ['급여제공지침 10종', '직원 인권침해 대응지침', '고충처리지침', '야간근무지침', '고충처리대장', '고충처리함'],
        cellHint: '○ / ×',
      },
    ],
  },
  {
    no: 916,
    title: '직무스트레스 해소 프로그램 기록',
    target: '기관',
    period: 'year',
    self: true,
    fields: [
      f('date', '실시일', { kind: 'date', auto: 'today' }),
      f('body', '프로그램 내용', { kind: 'multi', span: 3 }),
      f('attendees', '참여 직원', { kind: 'multi', auto: 'staffNames' }),
    ],
  },
  {
    no: 917,
    title: '보수교육 참여 기록',
    target: '직원별',
    period: 'year',
    self: true,
    fields: [
      f('staff', '직원명', { auto: 'staffNames' }),
      f('date', '교육일', { kind: 'date', auto: 'today' }),
      f('body', '교육명·시간', { kind: 'multi', span: 2 }),
    ],
  },
  {
    no: 918,
    title: '보호자 소통 기록',
    target: '어르신별',
    period: 'range',
    self: true,
    fields: [
      f('date', '일자', { kind: 'date', auto: 'today' }),
      f('target', '대상(관계)', { auto: 'guardian' }),
      f('method', '방법', { kind: 'radio', options: ['방문', '전화', '문자', '알림장'] }),
      f('body', '내용', { kind: 'multi', span: 3 }),
    ],
  },
]

export const formOf = (no: number): EvalFormDef | undefined => EVAL_FORM_CATALOG.find((x) => x.no === no)

/** 지표별로 함께 쓰는 자체 서식 — 공단서식만으로는 매뉴얼의 ①②③을 다 담을 수 없을 때 */
export const SELF_FORM_OF_ITEM: Record<number, number> = {
  1: 901,
  2: 902,
  4: 915,
  5: 916,
  6: 903,
  7: 903,
  8: 904,
  9: 905,
  10: 906,
  15: 907,
  17: 908,
  18: 903,
  20: 909,
  25: 918,
  32: 910,
  36: 911,
  37: 912,
  38: 913,
  40: 914,
}

/** 지표에 붙는 자체 서식(없으면 null) */
export const selfFormOf = (itemNo: number): EvalFormDef | undefined => {
  const no = SELF_FORM_OF_ITEM[itemNo]
  return no ? formOf(no) : undefined
}

/** 지표의 '쓰기 →' 주 서식 — 공단서식이 있으면 그 첫 서식, 없으면 자체 서식 */
export const primaryFormOf = (itemNo: number, forms: number[]): { form: EvalFormDef; own: boolean } | undefined => {
  const first = forms.map(formOf).find(Boolean)
  if (first) return { form: first, own: !SELF_FORM_OF_ITEM[itemNo] || SELF_FORM_OF_ITEM[itemNo] !== first.no ? false : true }
  const self = selfFormOf(itemNo)
  if (self) return { form: self, own: true }
  /* 어떤 지표를 눌러도 빈 껍데기가 나오지 않도록 마지막 기본 서식 */
  return { form: formOf(903)!, own: true }
}
