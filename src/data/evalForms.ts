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
export type FieldKind = 'text' | 'multi' | 'date' | 'radio' | 'check' | 'time' | 'photo'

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
  /** 한 번에 넣는 빠른 입력 — 긴 글 대신 '첨부파일 참조' 같은 문구를 누른다 */
  quick?: string[]
  /** 라벨 아래 작게 붙는 근거 — 조문·매뉴얼 쪽수 (칸은 그대로, 근거만 밝힌다) */
  hint?: string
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

export interface FormCheckRow {
  /** 첫 열(구분·주요설비) — 같은 값이 이어지면 한 번만 인쇄한다 */
  group?: string
  /** 점검 항목·세부 점검 항목 */
  item: string
  /** 이 행만의 선택지 (없으면 표의 options) */
  options?: string[]
}

/** 원본 양식지의 점검표 — 줄마다 네모 칸(양호·불량 등)을 눌러 고른다 */
export interface FormCheckTable {
  title?: string
  /** 첫 열 머리 — '주요설비' / '구분' */
  groupHead?: string
  /** 둘째 열 머리 — '점검내용' / '세부 점검 항목' */
  itemHead: string
  /** 결과 열 머리 — '결과' / '점검결과' / '상태' */
  resultHead?: string
  /** 표 전체 기본 선택지 */
  options?: string[]
  rows: FormCheckRow[]
  /** 비고 칸을 쓴다 */
  memo?: boolean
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
  /** 인쇄하지 않는 서식 — 첨부파일로 갈음하는 사업계획서 등 */
  noPrint?: boolean
  /** 현장 사진 증빙이 필요한 서식 — 작성 창과 출력물에「증빙 사진」칸을 함께 둔다 */
  hasPhotos?: boolean
  /** 증빙 사진 칸에 붙는 한 줄 안내(무엇을 찍어야 인정되는지) */
  photoHint?: string
  /** 원본 양식지의 점검표 — 줄마다 선택지(양호·불량)를 눌러 고른다 */
  checkTables?: FormCheckTable[]
  /** 첨부 중심의 가벼운 게시판형 서식 — 입력 칸 없이 파일을 붙이는 것이 본체 */
  attachmentBoard?: boolean
  /** 게시판형 서식에 붙는 안내 */
  boardHint?: string
  /**
   * [작성] 창에서 원본 표(점검표·조사표)를 그대로 눌러 채우는 서식.
   *  930 월간 소방설비 점검표 · 932 월간 전기·가스 자체점검표 · 49 근골격계증상조사표.
   *  이 셋만 예전처럼 표를 직접 쓰고 [출력]을 함께 두며, 나머지 서식은 모두
   *  901/902 표준 모델(계획·결과·보고서 3단 첨부 + 매뉴얼 확인 사항 → [결과 보기])로 간다.
   *  (2026-12-07 사용자 지시 — "나머지 모든 것들을 그렇게 바꿉시다") */
  keepFields?: boolean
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
      f('quarter', '분기', { kind: 'radio', options: ['1분기', '2분기', '3분기', '4분기'] }),
      f('date', '일 시', { kind: 'date', auto: 'today', required: true }),
      f('time', '회의 시간', { kind: 'text', placeholder: '예: 14:00~15:30' }),
      f('place', '장 소', { required: true, placeholder: '예: 2층 프로그램실' }),
      f('attendStats', '출석 현황', { placeholder: '재적위원 5인 · 5인 출석' }),
      f('attendees', '출석위원', { kind: 'multi', span: 3, required: true, placeholder: '예: 김병조(위원장), 김미숙(종사자 대표), 박정숙(보호자 대표), 최영수(외부위원)' }),
      f('absent', '불참위원', { kind: 'multi' }),
      /* 흐름: 안건 → 회의 내용 → 결과 → 발언 요약 → 처우개선·인권·건의사항 (2026-12-05 사용자 지시) */
      f('agenda', '안건', { kind: 'multi', required: true }),
      f('body', '회의 내용', { kind: 'multi', span: 3, required: true, placeholder: '안건별 논의 경과 — 위원장·종사자 대표·보호자 대표 발언을 구분해 적습니다' }),
      f('result', '결과', { kind: 'multi', required: true, placeholder: '안건별 결정·반영 사항' }),
      f('staffRep', '종사자 대표 참석', { kind: 'radio', options: ['예', '아니오'] }),
      f('speechStaff', '종사자 대표 발언 요지', { kind: 'multi', span: 3, placeholder: '예: 야간 순찰 인력을 1명 더 두었으면 합니다.' }),
      f('guardRep', '수급자·보호자 대표 참석', { kind: 'radio', options: ['예', '아니오'] }),
      f('speechGuard', '보호자 대표 발언 요지', { kind: 'multi', span: 3, placeholder: '예: 면회 시간을 주말 오후로 늘려 주세요.' }),
      f('improve', '종사자 처우개선 의견', { kind: 'multi', span: 3 }),
      f('improveDone', '처우개선 의견 반영', { kind: 'radio', options: ['반영', '미반영'] }),
      f('rightsEdu', '노인 인권에 관한 사항', { kind: 'multi', span: 3, placeholder: '분기별 종사자 교육 — 교육일·내용·참석자 (예: 2026-09-11 노인인권보호·학대예방 교육)' }),
      f('request', '건의사항', { kind: 'multi', span: 3 }),
      f('prevAction', '전 분기 건의사항에 대한 조치', { kind: 'multi', span: 3, placeholder: '전 분기 회의록의 건의사항과 이번 분기 조치 결과를 적습니다 — 위의 안내를 그대로 참조하세요' }),
    ],
    note: '붙임 1. 참석자 서명 1부(직책·이름·서명). 끝.',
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
    hasPhotos: true,
    photoHint: '훈련 장면(대피·소화기 사용)·참가자 단체 사진 — 2~4장이면 인정된다',
    fields: [
      f('date', '훈련 일시', { kind: 'date', auto: 'month', required: true }),
      f('time', '시간', { placeholder: '예: 15:00~15:40' }),
      f('place', '장소', { required: true }),
      f('attendees', '참가자명', { kind: 'multi', required: true }),
      f('body', '훈련 내용', { kind: 'multi', span: 3, required: true, placeholder: '화재 상황 가정, 대피 경로, 역할 분담' }),
      f('result', '결과·개선사항', { kind: 'multi' }),
      f('photo', '훈련 사진', { kind: 'photo' }),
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
    title: '야간점검일지(일일업무인계)',
    target: '기관',
    period: 'month',
    /* 2026-12-05 사용자 지시 — 야간 기록지는 1일 2회(24시·04시)를 『똑같은 양식 2장』으로 쓴다.
     *  한 표에 차수 칸만 나눠 넣으면 “한 장으로 두 번을 표현했다”고 지적받는다.
     *  → 1차(24:00) 점검표와 2차(04:00) 점검표를 각각 완전한 양식(점검항목·특이사항·조치·점검자)으로 둔다. */
    fields: [
      f('month', '해당 월', { auto: 'month' }),
      f('author', '작성자(야간근무자)', { auto: 'author' }),
      f('nightWorker', '야간근무자(인력신고 여부)', { placeholder: '예: 이영자(인력 신고자)' }),
      f('prepFire', '준비) 소화기 위치·상태', { kind: 'check' }),
      f('prepExit', '준비) 생활실별 최단 비상대피로', { kind: 'check' }),
      f('prepClear', '준비) 대피로 방해요인 제거', { kind: 'check' }),
      f('prepContact', '준비) 비상연락망 확인', { kind: 'check' }),
      f('prepKit', '준비) 마스터키·손전등 등 준비물', { kind: 'check' }),
      f('round1Time', '1차 점검 시각 (당일 24:00)', { kind: 'time' }),
      f('round1By', '1차 점검자', { placeholder: '점검자 성명' }),
      f('round1Note', '1차 특이사항 (공란 금지)', { kind: 'multi', span: 3, required: true, placeholder: '공란은 불인정 — 없으면 ‘특이사항 없음’이라고 적는다' }),
      f('round1Action', '1차 조치사항', { kind: 'multi', span: 3 }),
      f('round2Time', '2차 점검 시각 (익일 04:00)', { kind: 'time' }),
      f('round2By', '2차 점검자', { placeholder: '점검자 성명' }),
      f('round2Note', '2차 특이사항 (공란 금지)', { kind: 'multi', span: 3, required: true, placeholder: '없으면 ‘특이사항 없음’이라고 적는다' }),
      f('round2Action', '2차 조치사항', { kind: 'multi', span: 3 }),
      f('chiefHand', '시설장 확인) 인계사항 확인', { kind: 'check' }),
      f('chiefOrder', '시설장 확인) 업무 지시·협조 전달', { kind: 'check' }),
      f('chiefTime', '시설장 확인) 야간근무 점검시간 확인', { kind: 'check' }),
      f('chiefAction', '시설장 확인) 특이사항·조치 확인', { kind: 'check' }),
    ],
    tables: [
      {
        title: '인계 (주간→야간 / 야간→주간)',
        cols: ['인계 구분', '일자', '인계 내용', '인계자', '인수자'],
        rowLabels: ['주간→야간', '야간→주간'],
      },
      {
        title: '1차 야간 안전점검표 — 당일 24:00 (점검자: _______)',
        cols: ['점검 항목', '결과', '비고'],
        rowLabels: [
          '수급자 상태(침대난간·배회·호흡)',
          '시설 안전(출입구·창문·소화기·비상구·유도등)',
          '기타(비상연락망·대피로·복도 조명)',
        ],
        cellHint: '√',
      },
      {
        title: '2차 야간 안전점검표 — 익일 04:00 (점검자: _______)',
        cols: ['점검 항목', '결과', '비고'],
        rowLabels: [
          '수급자 상태(침대난간·배회·호흡)',
          '시설 안전(출입구·창문·소화기·비상구·유도등)',
          '기타(비상연락망·대피로·복도 조명)',
        ],
        cellHint: '√',
      },
    ],
    note: '야간근무수칙 22:00~06:00 · 휴게 1시간 · 2회 순찰. 1차(24:00)·2차(04:00) 점검표는 각각 한 장씩 — 두 장 모두 점검항목·특이사항·점검자 서명이 있어야 인정된다. 특이사항 공란은 불인정(Q53).',
  },

  /* ── 교육·인사 ── */
  {
    no: 50,
    title: '교육관리일지',
    target: '기관',
    period: 'month',
    hasPhotos: true,
    photoHint: '교육 진행 장면·참석자 서명 사진 — 지표 4·18·19·25의 교육 증빙',
    fields: [
      f('date', '교육 일시', { kind: 'date', auto: 'month', required: true }),
      f('kind', '교육 구분', { kind: 'radio', options: ['신규교육', '정기교육', '보수교육'], hint: '운영규정·급여제공지침 13개 항목 교육 — 인권·재난·구강 교육은 각 지표의 교육일지(935 등)에 따로 남긴다' }),
      f('place', '교육 장소', {}),
      f('lecturer', '강사명', {}),
      f('subject', '교육 내용', { kind: 'multi', span: 3, required: true }),
      f('method', '교육 방법', { kind: 'radio', options: ['집합', '온라인', '현장실습', '서면'] }),
      f('attendees', '참석자명', { kind: 'multi', auto: 'staffNames', required: true }),
      f('time', '교육 시간', { placeholder: '예: 1시간' }),
    ],
    note: '신규직원은 급여개시일(입사일)로부터 7일 이내에 운영규정·급여제공지침 교육을 마치고, 그 경과일수를 교육 내용에 적는다.',
  },
  {
    no: 52,
    title: '고충 접수 및 처리대장',
    target: '기관',
    period: 'range',
    fields: [
      f('author', '담당자', { auto: 'author' }),
      /* 지표 6④ — 고충처리는 지침·대장·함 세 가지가 함께 있어야 인정된다 */
      f('rule', '고충처리지침 비치', { kind: 'check' }),
      f('box', '고충처리함 설치', { kind: 'check' }),
      f('ledger', '접수·처리 대장 기록', { kind: 'check' }),
    ],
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
    /* 2026-12-07 — 원본 서식(1쪽 인적·작업 + 2쪽 6부위×6질문)을 눌러 채우는 전용 조사표라
     *  표 입력과 [출력]을 그대로 둔다(930·932와 같은 예외). */
    keepFields: true,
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
      f('noticeDate', '공단 통보일', { kind: 'date' }),
      f('startDate', '적용 시작일', { kind: 'date' }),
      f('delayReason', '통보 지연 사유', { kind: 'multi' }),
      f('changeReason', '변경 사유(계획과 다르게 제공한 경우)', { kind: 'multi', span: 3 }),
      f('opinion', '종합의견', { kind: 'multi', span: 3 }),
      f('agree', '수급자(보호자) 확인서명', { placeholder: '서명 또는 동의 여부' }),
    ],
    tables: [
      {
        title: '영역별 제공계획',
        cols: ['필요영역', '세부목표', '필요내용', '세부제공내용', '주기', '횟수·시간', '담당직종'],
        rows: 6,
      },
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
      f('kind2', '상담 구분', { kind: 'radio', options: ['정기', '신규 4주', '수시'] }),
      f('target', '상담대상자(관계)', { auto: 'guardian', required: true }),
      f('body', '상담내용', { kind: 'multi', span: 3, required: true }),
      f('action', '조치·반영', { kind: 'multi', span: 3 }),
      f('reflect', '의견 반영(프로그램 의견수렴과 중복 아님)', { kind: 'radio', options: ['반영', '미반영', '중복 제외'] }),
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
      f('kind2', '상담 구분', { kind: 'radio', options: ['정기', '신규 4주', '수시'] }),
      f('target', '상담대상자(관계)', { auto: 'guardian' }),
      f('body', '상담내용', { kind: 'multi', span: 3, required: true }),
      f('action', '조치·반영', { kind: 'multi', span: 3 }),
      f('reflect', '의견 반영(프로그램 의견수렴과 중복 아님)', { kind: 'radio', options: ['반영', '미반영', '중복 제외'] }),
    ],
  },
  {
    no: 73,
    title: '건강관리 기록부',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('writer', '작성자', { auto: 'author' })],
    tables: [
      /* 간호기록지 「수급자 건강관리(월)」 실측 구성 — 혈압·맥박·체온·호흡·체중·당뇨·피부 */
      { cols: ['측정일', '혈압', '맥박', '체온', '호흡', '체중(kg)', '당뇨(식전/식후)', '피부·욕창'], rows: 3 },
    ],
    note: '피부 칸에는 체위변경 관리·욕창방지 도구·욕창 여부·외상 처치 부위를 함께 적는다.',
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
      f('bathNote', '목욕 전·후 상태(서술)', { kind: 'multi', span: 3, placeholder: '예: 전 — 얼굴색 정상, 피부 손상 없음 / 후 — 이상 없음, 어지럼 없음' }),
    ],
    tables: [
      {
        title: '급여 제공 기록',
        cols: ['일자', '신체활동지원(세면·목욕·식사·체위·화장실·이동)', '인지관리·의사소통', '건강·간호(혈압·체온·투약)', '기능회복훈련', '특이사항', '작성자 서명'],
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
    tables: [{ cols: ['일자', '시간', '배설 상태(양·색·형태)', '조치'], rows: 5, cellHint: '대변 ○일반 △잔변 ☐설사 / 소변 ○다량 △소량' }],
  },
  {
    no: 83,
    title: '체위변경 기록지',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('writer', '작성자', { auto: 'author' })],
    tables: [{ cols: ['일자', '시간', '체위(①앙와 ②복위 ③우측 ④좌측 ⑤좌위 ⑥기타)', '피부 상태', '작성자 서명'], rows: 8, cellHint: '2시간마다 · 시간·제공자 기록 필수' }],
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
    hasPhotos: true,
    photoHint: '프로그램 진행 사진 — 지표 14 가족·지역사회 교류, 29~31 신체·인지·여가 프로그램 증빙',
    fields: [
      f('name', '프로그램명', { required: true }),
      f('area', '영역', { kind: 'radio', options: ['신체', '인지', '여가'] }),
      f('group', '그룹', { placeholder: '예: A / B / C' }),
      f('groupBasis', '그룹 분류 근거', { placeholder: '신체기능 상태 / MMSE 점수 / 욕구' }),
      f('date', '일자', { kind: 'date', auto: 'month', required: true }),
      f('time', '시간', {}),
      f('leader', '진행자명', { auto: 'author' }),
      f('attendees', '참석자명', { kind: 'multi' }),
      f('absentNote', '불참 사유(최초 1회)', { kind: 'multi' }),
      f('body', '진행 내용', { kind: 'multi', span: 3, required: true }),
      f('opinion', '의견수렴(분기 1회·반영 연 1회)', { kind: 'multi', span: 3 }),
    ],
    note: '생일잔치·종교활동·이미용은 여기(프로그램)가 아니라 14 가족·지역사회 교류로 적는다(Q116·Q117).',
  },
  {
    no: 87,
    title: '투약관리 일지',
    target: '어르신별',
    period: 'month',
    fields: [f('month', '해당 월', { auto: 'month' }), f('writer', '작성자', { auto: 'author' }), f('carry', '외출·외박 지참약', { kind: 'multi', span: 2, placeholder: '약품명·잔량·제공자 (복귀 시 확인)' })],
    tables: [{ cols: ['투약일자', '식전/식후', '투약시간(실제 시각)', '약품명', '투약량', '잔량', '제공자명'], rows: 6, cellHint: '실제 시각 필수' }],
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
    /* 2026-12-05 사용자 확정 — 우리 요양원 양식 그대로
     *  연계기록지(작성일자·수급자명·장기요양등급·심신기능 상태·제공한 급여·퇴소 후 서비스 이용계획)
     *  + 연계기록지 제공대장(제공일자·수급자명·제공방법·제공자명·수령자명) */
    fields: [
      f('date', '작성일자', { kind: 'date', auto: 'today', required: true }),
      f('grade', '장기요양등급', { auto: 'residentGrade' }),
      f('state', '심신기능 상태', { kind: 'multi', span: 3, required: true, placeholder: '예: 와상·인지저하, 스스로 이동 어려움, 욕창 2단계 관리 중' }),
      f('given', '제공한 급여', { kind: 'multi', span: 3, required: true, placeholder: '예: 신체활동 지원(식사·배설·목욕), 간호처치, 기능회복훈련 주 3회' }),
      f('after', '퇴소 후 서비스 이용계획', { kind: 'multi', span: 3, required: true, placeholder: '예: 가정으로 퇴소 후 방문요양 주 3회, 방문간호 주 1회 신청 예정' }),
      f('provider', '제공자명', { auto: 'author', required: true }),
      f('method', '제공방법', { kind: 'radio', options: ['직접 전달', '우편', '팩스', '전자문서'] }),
      f('receiver', '수령자명(관계)', { required: true, placeholder: '예: 보호자 홍○○(자녀)' }),
    ],
    tables: [
      {
        title: '연계기록지 제공대장',
        cols: ['제공일자', '수급자명', '제공방법', '제공자명', '수령자명'],
        rows: 3,
      },
    ],
    note: '연계기록지 사본(부본)을 함께 보관한다. 제공대장은 위 기록지와 같은 장에 이어서 적는다 — 제공일자·수급자명·제공방법·제공자명·수령자명이 모두 있어야 인정된다.',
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
      f('kind', '진료 구분', { kind: 'radio', options: ['촉탁', '가정간호', '외래', '입원', '퇴원'] }),
      f('hospital', '병원명', { placeholder: '촉탁의 · 협약의료기관 · 외래 병원' }),
      f('doctor', '의사명', { required: true }),
      f('reason', '진료 사유', { kind: 'multi', span: 3 }),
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
      f('postDate', '게시일', { kind: 'date' }),
      f('postPlace', '게시 장소', { placeholder: '예: 식당 입구 게시판' }),
      f('dislike', '기피식품·대체식 제공', { kind: 'multi', span: 3, placeholder: '예: 이만복 생선 기피 — 두부·계란으로 대체 제공' }),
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
    /* 2026-12-05 매뉴얼 원문 대조 확정 —
     *  ① 매뉴얼 p.15~16 「운영규정 11개 항목」 표(①~⑪) — ① 조직·인사·급여·회계·물품 규정부터 시작해
     *     ⑪ 운영위원회의 설치·운영까지 11개.
     *  ② 근거 법령: 「노인복지법 시행규칙」 제22조 제2항 [별표5] 3.운영규정.
     *     별표5는 가목에서 '조직·인사·급여·회계·물품 기타 시설의 운영에 관한 규정'을 요구하고
     *     나목에서 (1)~(10)을 세므로, 매뉴얼 ①이 별표5 가목, 매뉴얼 ②~⑪이 별표5 (1)~(10)에 해당한다.
     *  → 이전 화면은 매뉴얼 ①을 빠뜨리고 ②~⑪만 10개로 세어 11번째를 '기관 추가 항목'으로 잘못 두었다. */
    fields: [
      f('chk1', '① 조직·인사·급여·회계·물품 규정', { kind: 'check', hint: '별표5 3.가목 · 우리 규정 제2장(제4조)·제5장·제7장·제9장(제60~74조)·제12장' }),
      f('chk2', '② 입소정원 및 모집방법', { kind: 'check', hint: '별표5 (1) · 우리 규정 제5조' }),
      f('chk3', '③ 입소계약(계약기간·목적·이용료·신원인수인 권리·의무·해제)', { kind: 'check', hint: '별표5 (2) · 우리 규정 제6~8조' }),
      f('chk4', '④ 이용료 등 비용에 대한 변경방법 및 절차', { kind: 'check', hint: '별표5 (3) · 우리 규정 제9조' }),
      f('chk5', '⑤ 서비스의 내용과 그 비용의 부담', { kind: 'check', hint: '별표5 (4) · 우리 규정 제10조' }),
      f('chk6', '⑥ 특별한 보호의 서비스 기준·비용', { kind: 'check', hint: '별표5 (5) · 우리 규정 제11조' }),
      f('chk7', '⑦ 의료를 필요로 하는 경우의 처리절차', { kind: 'check', hint: '별표5 (6) · 우리 규정 제12조' }),
      f('chk8', '⑧ 시설물 사용상의 주의사항', { kind: 'check', hint: '별표5 (7) · 우리 규정 제14조' }),
      f('chk9', '⑨ 서비스 제공자의 배상책임·면책범위', { kind: 'check', hint: '별표5 (8) · 우리 규정 제13조' }),
      f('chk10', '⑩ 운영규정의 개정방법 및 절차', { kind: 'check', hint: '별표5 (9) · 우리 규정 제98조' }),
      f('chk11', '⑪ 운영위원회의 설치·운영', { kind: 'check', hint: '별표5 (10) · 우리 규정 제14장(제90~99조)' }),
      /* 개정 절차 — 운영위원회 심의 한 칸과 그 메모만 남긴다(2026-12-06 사용자 지시:
       *  "개정 절차 직원회의 공람·공람 게시·공람 게시일·개정 이력 비고 필요 없어.
       *   차라리 개정 절차 운영위원회 심의에 메모란을 만들어서 언제·관련 근거를 표시하게"
       *  → 작성일·운영규정 현행판도 이 지표에서는 빼고, 심의 시기와 근거(회의록 번호)는 메모에 적는다. */
      f('procMeet', '개정 절차 (운영위원회 심의)', { kind: 'check', hint: '심의 자료(회의록)가 있어야 개정 절차 인정' }),
      f('procMeetMemo', '개정 절차 (운영위원회 심의) 메모', {
        kind: 'multi',
        span: 3,
        placeholder: '예: 2026-03-15 제1차 운영위원회 심의 의결 (관련 근거: 회의록 제2026-1호)',
      }),
    ],
    note: '근거 — 「노인복지법 시행규칙」 제22조 제2항 [별표5] 3. 운영규정(가목: 조직·인사·급여·회계·물품 규정 / 나목 (1)~(10))을 매뉴얼이 11개 항목(①~⑪)으로 세어 제시한다(2025년 노인요양공동생활가정 평가매뉴얼 p.15·16·31). 별표5 나목만 세면 10개로 보이지만, 가목의 조직·인사·급여·회계·물품 규정이 매뉴얼의 ①이며 이것이 빠지면 11개 항목이 되지 않는다. 개정 절차는 운영위원회 심의 여부와 그 심의일·근거(회의록 번호)를 메모에 적어 남긴다.',
  },
  {
    no: 902,
    title: '사업계획서·사업평가서',
    target: '기관',
    period: 'year',
    self: true,
    noPrint: true,
    /* 2026-12-06 사용자 지시 — 사업계획서는 위 ①계획·②결과·③보고서 파일 첨부만 남기고
     *  아래는 매뉴얼 지표 2(사업계획)의 확인 기준만 체크박스로 세운다(연도·분야·세부사업명·빠른 입력 칸은 없앤다).
     *  근거: 2025년 노인요양공동생활가정 평가매뉴얼 지표 2 「사업계획」 —
     *   3분야(기관운영·서비스제공·직원관리) 세부사업 / 세부사업 6요소(사업명·목표·내용·대상·예산·추진일정)
     *   / 예산 수립 내역(총수입·총지출) / 전년도 사업평가 결과의 차기 계획 반영. */
    fields: [
      f('chkField1', '① 기관운영 분야 세부사업 포함', { kind: 'check', hint: '매뉴얼 지표 2 — 3분야 중 기관운영' }),
      f('chkField2', '② 서비스제공 분야 세부사업 포함', { kind: 'check', hint: '매뉴얼 지표 2 — 3분야 중 서비스제공' }),
      f('chkField3', '③ 직원관리 분야 세부사업 포함', { kind: 'check', hint: '매뉴얼 지표 2 — 3분야 중 직원관리' }),
      f('chkElements', '④ 세부사업 필수 요소(세부사업명·목표·내용·대상·예산·추진일정) 포함', {
        kind: 'check',
        hint: '여섯 요소가 모두 있어야 함',
      }),
      f('chkBudget', '⑤ 예산 수립 내역(총수입·총지출) 포함', { kind: 'check' }),
      f('chkEval', '⑥ 사업결과 평가 및 차기 사업계획 반영 확인', { kind: 'check', hint: '전년도 사업평가서의 개선점이 이번 계획에 반영' }),
      /* 2026-12-06 추가 지시 — 사업계획이 운영규정의 내용·기준과 어긋나지 않는지도 확인한다 */
      f('chkOpRule', '⑦ 운영규정 반영 여부 확인', { kind: 'check', hint: '운영규정의 내용과 기준이 사업계획에 반영되어 있는지 확인' }),
    ],
    /* 사업계획서 원본(공문)의 표 구조 — 3분야 × 세부사업 6요소, 예산 수립 내역 */
    tables: [
      {
        title: '세부사업',
        cols: ['분야', '세부사업명', '내용·대상', '예산', '추진일정', '전년도 반영'],
        rows: 3,
      },
      {
        title: '예산 수립 내역',
        cols: ['구분', '금액(원)', '비고'],
        rowLabels: ['총수입', '총지출', '인건비 비율'],
      },
    ],
    note: '매뉴얼 지표 2 — 3분야(기관운영·서비스제공·직원관리)의 세부사업을 모두 세우고, 세부사업마다 사업명·목표·내용·대상·예산·추진일정을 갖추며, 예산 수립 내역(총수입·총지출)과 전년도 사업평가 결과의 차기 반영, 운영규정과의 정합성을 확인한다. 사업계획서·예산안 원본은 위 계획 칸에 올린다.',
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
        cols: ['일자', '1차 환기(시각)', '2차 환기(시각)', '3차 환기(시각)', '실내온도', '습도', '비고'],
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
        rowLabels: ['안전손잡이(화장실·샤워기 포함)', '낙상주의·고위험 안내표시', '문턱·적치물 제거', '휠체어 이동공간', '미끄럼방지 매트', '야간 조명', '호출벨 작동', '침대 높이·난간', '직원 이동방법 시연'],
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
        cols: ['구분(이용·제공·열람)', '이용일자', '요청자(성명·연락처)', '파일명·형태·내용', '이용목적(사유)', '이용시간', '이용장소', '담당자(성명·서명)'],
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
        rowLabels: ['운영규정 개요', '종사자 근무체계(직종별 배치·주휴일)', '제공 급여의 종류', '시설 규모·설비', '화재·영업·배상책임보험 증권 사본', '최종 평가결과', '월간 프로그램 일정'],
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
    tables: [{ cols: ['수급자명', '백신 종류', '접종일', '접종기관', '증빙 종류', '미접종 사유'], rows: 'residents', rowHead: '수급자명' }],
  },
  {
    no: 912,
    title: '욕창 치유율 산출표',
    target: '기관',
    period: 'year',
    self: true,
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [
      {
        cols: ['수급자명', '발생일', '부위/단계', '치유(마감)일', '소요일수', '치유 여부'],
        rows: 'residents',
        rowHead: '수급자명',
        cellHint: '3-6 욕창발생 관리·처치 기록에서 자동으로 채워집니다',
      },
    ],
    note:
      '치유율(%) = (치유 건수 ÷ 전체 발생 건수) × 100 — 37번 화면의 [욕창 치유율 산출표]가 3-6 기록에서 자동으로 계산해 이 양식으로 출력합니다.',
  },
  {
    no: 913,
    title: '장기근속 현황표',
    target: '기관',
    period: 'year',
    self: true,
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [{ cols: ['직원명', '직종', '입사일', '퇴사일', '근속기간', '장기근속 장려금 청구'], rows: 'staff', rowHead: '직원명' }],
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
    title: '급여제공지침 등 13개 항목 비치·직원교육 확인 점검표',
    target: '기관',
    period: 'year',
    self: true,
    /* 2026-12-06 사용자 지시 — 4번 직원교육도 1·2·3번(901·902)처럼
     *  위 계획·결과·보고서 3단 첨부만 남기고, 본문은 매뉴얼 기준 확인 사항 체크리스트로만 만든다.
     *  (점검일·점검자·비고 같은 수기 칸은 없앤다 — 확인 방식은 항목 끝 괄호에 적는다.)
     *  근거: 2025년 노인요양공동생활가정 평가매뉴얼 지표 4 「직원교육」 p.29~30
     *   ① 급여제공지침 등 13개 항목 마련·비치 (기록·현장·전산)
     *   ② 모든 직원 연 1회 이상 운영규정 교육·각 규정 숙지 (면담)
     *      — 신규직원은 급여개시일로부터 7일 이내 교육·내용 숙지 (면담)
     *   ③ 모든 직원 연 1회 이상 급여제공지침 교육·지침별 내용 숙지 (면담) */
    fields: [
      /* 기준 ① — 급여제공지침 10종 + 「직원」 지침 3종, 항목마다 하나씩 */
      f('chk1', '① 종사자 윤리지침', { kind: 'check', hint: '수급자에 대한 윤리·전문직 윤리 — 특정 직종에 국한된 지침은 불인정' }),
      f('chk2', '② 성폭력 예방 및 대응지침', { kind: 'check', hint: '직장 내 성희롱 예방지침만 있으면 불인정 — 직원·수급자 사이 상황 포함' }),
      f('chk3', '③ 응급상황 대응지침', { kind: 'check', hint: '응급상황 종류·발생 시 대응방법' }),
      f('chk4', '④ 감염예방 및 관리지침', { kind: 'check', hint: '감염 종류·예방 및 관리·소독 종류와 실시 방법' }),
      f('chk5', '⑤ 치매예방 및 관리지침', { kind: 'check', hint: '치매 종류·증상·예방·관리 및 치료' }),
      f('chk6', '⑥ 욕창예방 및 관리지침', { kind: 'check', hint: '욕창 발생요인·예방방법·관리 및 치료' }),
      f('chk7', '⑦ 낙상예방 및 관리지침', { kind: 'check', hint: '낙상 요인·예방방법·발생 시 응급조치' }),
      f('chk8', '⑧ 노인인권보호지침', { kind: 'check', hint: '노인 권리보호·학대 유형·예방 및 대응 — 충족 필수' }),
      f('chk9', '⑨ 근골격계질환 예방지침', { kind: 'check' }),
      f('chk10', '⑩ 개인정보보호지침', { kind: 'check', hint: '수집·이용목적, 수집 항목, 보유·이용기간' }),
      f('chk11', '⑪ 「직원」 인권침해 대응지침', { kind: 'check', hint: '폭언·폭행·상해, 성희롱·성폭력 대응, 직원 인권침해 시 기관의 조치사항 — 충족 필수' }),
      f('chk12', '⑫ 고충처리지침', { kind: 'check', hint: '익명 보장 접수창구·처리 과정·접수 및 처리기한' }),
      f('chk13', '⑬ 야간근무지침', { kind: 'check', hint: '야간점검 시간·수급자 확인·시설안전 점검' }),
      /* 기준 ②③ — 교육은 서류가 아니라 면담으로 숙지 여부까지 확인한다.
       *  2026-12-06 추가 지시 — 신규 직원의 7일 이내 교육은 운영규정만이 아니라
       *  급여제공지침 등 13개 항목을 포함한 전체 교육이다. */
      f('chkRule', '⑭ 운영규정 연 1회 이상 전 직원 교육 및 숙지 확인 (면담)', {
        kind: 'check',
        hint: '매뉴얼 기준 ② — 교육 시기와 교육내용(운영규정)을 직원과 면담',
      }),
      f('chkNew7', '⑮ 신규 직원 급여 개시일로부터 7일 이내 전체 교육(급여제공지침 13개 항목 포함) 실시 및 내용 숙지 여부 확인 (면담)', {
        kind: 'check',
        hint: '매뉴얼 기준 ② — 운영규정·급여제공지침 등 13개 항목·담당업무내용까지 전체 교육',
      }),
      f('chkGuide', '⑯ 급여제공지침 연 1회 이상 전 직원 교육 및 지침별 내용 숙지 확인 (면담)', {
        kind: 'check',
        hint: '매뉴얼 기준 ③ — 지침별 내용을 직원과 면담',
      }),
    ],
    note: '근거 — 2025년 노인요양공동생활가정 평가매뉴얼 지표 4 (p.29·30). ①은 기록·현장·전산(지침 원문·비치 상태·전산 연계)으로 확인하며, 급여제공지침 10개 항목(①~⑩) + 「기타지침 3개 항목」(⑪~⑬) = 13개를 마련해 현장에 비치해야 하고 13개 모두 충족하면 1점·11~12개는 0.75점이며 노인인권보호지침(⑧)·「직원」 인권침해 대응지침(⑪)은 충족 필수다. ②③은 서류가 아니라 직원 면담으로 교육 시기와 숙지 여부를 확인하며, 신규직원은 운영규정만이 아니라 급여제공지침 등 13개 항목을 포함한 전체 교육을 급여개시일로부터 7일 이내 받고 내용을 숙지해야 한다. 고충처리대장·고충처리함의 현장 비치는 지표 6 직원권익향상에서 따로 확인한다.',
  },
  {
    no: 925,
    title: '고충처리지침',
    target: '기관',
    period: 'none',
    self: true,
    fields: [
      f('date', '제정·개정일', { kind: 'date', auto: 'today' }),
      f('ver', '판본', { placeholder: '예: 2026년판' }),
      f('body', '지침 내용', {
        kind: 'multi',
        span: 3,
        required: true,
        placeholder:
          '1. 목적\n2. 접수 방법 — 고충처리함·대면·전화·서면, 익명 접수 보장\n3. 처리 절차 — 접수 → 사실 확인·조사 → 조치 → 결과 안내\n4. 처리 기한 — 접수일부터 14일 이내\n5. 담당자·보호자 안내',
      }),
      f('notice', '전 직원 공람일', { kind: 'date' }),
      f('place', '비치 장소', { placeholder: '예: 1층 사무실·직원 게시판' }),
      f('note', '비고', { kind: 'multi', span: 3 }),
    ],
    note: '지표 6 ④ — 고충처리절차 확인사항. 접수 방법(익명 보장 포함)·처리 과정·처리기한이 들어가야 한다. 지침 원문 파일은 [작성] 창 맨 위 파일 첨부로 함께 보관한다.',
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
  /* ── 신설 6종 — MYBOX 실서식 공백 보완(2단계) ── */
  {
    no: 919,
    title: '체중관리 기록지',
    target: '어르신별',
    period: 'month',
    self: true,
    fields: [f('month', '해당 월', { auto: 'month' }), f('writer', '측정자', { auto: 'author' })],
    tables: [
      {
        cols: ['측정일', '체중(kg)', '신장(cm)', 'BMI', '전월 대비(%)', '6개월 대비(%)', '급감 시 조치', '측정자'],
        rows: 4,
        cellHint: '월 1회 · 1개월 5%↑ / 6개월 10%↑이면 조치',
      },
    ],
    note: '체중 급감 시 영양 보충식·진료 의뢰 등 조치를 같은 줄에 적는다(지표 35).',
  },
  {
    no: 920,
    title: '수급자 건강진단 대장',
    target: '기관',
    period: 'year',
    self: true,
    fields: [f('year', '해당 연도', { auto: 'year' }), f('author', '작성자', { auto: 'author' })],
    tables: [
      {
        cols: ['수급자명', '검진일', '검진기관', '결핵검사 포함', '판정', '입소일', '입소 후 경과일(≤30)'],
        rows: 'residents',
        rowHead: '수급자명',
      },
    ],
    note: '신규 입소자는 입소일 포함 30일 이내 검사·입소일까지 제출(지표 22).',
  },
  {
    no: 921,
    title: '낙상위험도 평가(Huhn)',
    target: '어르신별',
    period: 'range',
    self: true,
    fields: [
      f('date', '평가일', { kind: 'date', auto: 'today', required: true }),
      f('score', 'Huhn 점수', { placeholder: '예: 12점' }),
      f('level', '위험 단계', { kind: 'radio', options: ['저위험', '중위험', '고위험(11점↑)'] }),
      f('action', '예방 조치·표지 부착', { kind: 'multi', span: 3 }),
    ],
    tables: [
      {
        cols: ['평가 영역', '점수', '비고'],
        rowLabels: ['최근 낙상력', '의식·인지', '보행·균형', '시력·청력', '복용 약물', '배설', '기타'],
      },
    ],
    note: '11점 이상 고위험 — 침상에 낙상주의 표지를 부착한다(지표 10·23).',
  },
  {
    no: 922,
    title: '욕창위험도 평가(Braden)',
    target: '어르신별',
    period: 'range',
    self: true,
    fields: [
      f('date', '평가일', { kind: 'date', auto: 'today', required: true }),
      f('score', 'Braden 점수', { placeholder: '예: 16점' }),
      f('level', '위험 단계', { kind: 'radio', options: ['저위험', '중위험', '고위험'] }),
      f('action', '예방 조치(체위·보조도구)', { kind: 'multi', span: 3 }),
    ],
    tables: [
      {
        cols: ['평가 영역', '점수', '비고'],
        rowLabels: ['감각 인지', '습기', '활동', '이동', '영양', '마즘·전단'],
      },
    ],
    note: '분기 1회 평가 — 욕창 보유자는 주 1회 관리기록(지표 27).',
  },
  {
    no: 923,
    title: '인지기능검사(K-MMSE)',
    target: '어르신별',
    period: 'range',
    self: true,
    fields: [
      f('date', '검사일', { kind: 'date', auto: 'today', required: true }),
      f('score', 'K-MMSE 점수', { placeholder: '예: 18/30' }),
      f('grade', '판정', { kind: 'radio', options: ['정상', '경도인지장애', '중등도', '중증'] }),
      f('action', '프로그램 연계·조치', { kind: 'multi', span: 3 }),
    ],
    note: '연 1회 이상 — 인지 프로그램 그룹 분류 근거로 쓴다(지표 23·30).',
  },
  {
    no: 924,
    title: '유선 만족도 대응 기록',
    target: '기관',
    period: 'year',
    self: true,
    fields: [
      f('year', '해당 연도', { auto: 'year' }),
      f('period', '조사 시기', { placeholder: '예: 2026년 하반기' }),
      f('result', '공단 조사 결과', { kind: 'multi', span: 3 }),
      f('point', '지적사항', { kind: 'multi', span: 3 }),
      f('action', '개선 조치', { kind: 'multi', span: 3 }),
      f('next', '다음 조사 준비', { kind: 'multi', span: 3 }),
    ],
    note: '공단 유선 조사 원자료는 기관 서류가 아니다. 다만 결과를 알고 개선에 반영했는지가 면담·현장에서 드러난다(지표 40).',
  },

  /* ── 2026-12-05 신설 — 8번 질향상노력 · 11번 재난상황대응 · 12번 시설안전 실서식(MYBOX) ── */
  {
    no: 926,
    title: '인권 지킴이 사업 참여 기록(계획·결과)',
    target: '기관',
    period: 'year',
    self: true,
    hasPhotos: true,
    photoHint: '사업 신청서·방문·캠페인 현장 사진 — 지자체 사업 신청·방문 기록이어야 인정(Q24)',
    fields: [
      f('year', '해당 연도', { auto: 'year' }),
      f('kind', '구분', { kind: 'radio', options: ['계획', '결과'], required: true }),
      f('term', '기간', { kind: 'radio', options: ['상반기', '하반기', '연간'], required: true }),
      f('date', '추진일자', { kind: 'date', auto: 'today', required: true }),
      f('activity', '활동유형', {
        kind: 'radio',
        options: ['지자체 인권지킴이 사업 신청', '인권지킴이 방문·모니터링', '인권보호 캠페인', '교육·간담회 참여', '기타'],
        required: true,
      }),
      f('actors', '참여자', { kind: 'multi', auto: 'staffNames' }),
      f('body', '세부내용', { kind: 'multi', span: 3, required: true, placeholder: '활동 목적·대상·장소·실시 내용' }),
      f('result', '성과·개선사항', { kind: 'multi', span: 3 }),
      f('cost', '비용', { placeholder: '예: 120,000원(지자체 지원)' }),
      f('receipt', '영수증·증빙 사진', { kind: 'photo' }),
    ],
    note: 'MYBOX `08 질향상노력_esg_요보보수/01 인권 지킴이` 실서식(추진계획·결과) 준용. 증빙은 노인보호전문기관 교육 수강이 아니라 지자체 사업 신청·방문 기록이어야 인정(Q24).',
  },
  {
    no: 927,
    title: '친환경(ESG) 경영 노력 기록(계획·결과)',
    target: '기관',
    period: 'year',
    self: true,
    hasPhotos: true,
    photoHint: '실천 현장 사진(분리배출·전등 교체·적정온도)·영수증 — ⑤ 친환경 경영 증빙',
    fields: [
      f('year', '해당 연도', { auto: 'year' }),
      f('kind', '구분', { kind: 'radio', options: ['계획', '결과'], required: true }),
      f('term', '기간', { kind: 'radio', options: ['상반기', '하반기', '연간'], required: true }),
      f('date', '추진일자', { kind: 'date', auto: 'today', required: true }),
      f('activity', '활동유형', {
        kind: 'radio',
        options: ['에너지·온실가스 절감', '자원 재활용·분리배출', '친환경 물품 구매', '지역사회·취약계층 나눔', '기타'],
      }),
      f('actors', '참여자', { kind: 'multi', auto: 'staffNames' }),
      f('body', '세부내용', { kind: 'multi', span: 3, required: true, placeholder: '실천 항목(전등 교체·냉난방 적정온도·재활용품 분리 등)과 실시 결과' }),
      f('result', '성과·개선사항', { kind: 'multi', span: 3 }),
      f('cost', '비용', { placeholder: '예: 0원(자체 실천)' }),
      f('receipt', '영수증·증빙 사진', { kind: 'photo' }),
    ],
    note: 'MYBOX `08 질향상노력_esg_요보보수/02 친환경` `[공문] esg 결과` 실서식 준용 — ⑤ 친환경(ESG) 경영 노력은 기록과 현장 확인을 함께 본다.',
  },
  {
    no: 928,
    title: '재난 대응 매뉴얼 비치·안전관리 책임자 지정',
    target: '기관',
    period: 'year',
    self: true,
    fields: [
      f('date', '작성일', { kind: 'date', auto: 'today' }),
      f('manualName', '대응 매뉴얼 명칭', { required: true, placeholder: '예: 장기요양기관 재난상황 대응매뉴얼' }),
      f('ver', '판본·개정일', { placeholder: '예: 2026년판(2026-01-23 개정)' }),
      f('manualDate', '비치일', { kind: 'date' }),
      f('place', '비치 장소', { placeholder: '예: 1층 사무실·직원 게시판' }),
      f('chiefName', '안전관리 책임자', { required: true, placeholder: '성명' }),
      f('chiefRole', '직책', { placeholder: '예: 시설장' }),
      f('appointDate', '지정(임명)일', { kind: 'date' }),
      f('body', '매뉴얼 주요 내용·교육', { kind: 'multi', span: 3, placeholder: '화재·지진·정전·폭설 대응 절차, 비상연락망, 대피 경로, 직원 교육 이력' }),
    ],
    note: '매뉴얼 원문·안전관리 책임자 임명 공문은 [작성] 창 맨 위 파일 첨부로 함께 보관합니다(지표 11 ①).',
  },
  {
    no: 929,
    title: '재난대응 훈련 계획 및 실시 일지',
    target: '기관',
    period: 'year',
    self: true,
    hasPhotos: true,
    photoHint: '훈련 실시 장면(대피 유도·소화기·비상벨)과 참가자 — 지표 11 ②의 훈련사진 요건',
    fields: [
      f('year', '해당 연도', { auto: 'year' }),
      f('kind', '구분', { kind: 'radio', options: ['계획', '실시'], required: true }),
      f('planDate', '계획 수립일', { kind: 'date' }),
      f('date', '훈련 일자', { kind: 'date', auto: 'today' }),
      f('time', '훈련 시간', { kind: 'time' }),
      f('place', '장소', { required: true, placeholder: '예: 중앙홀·생활실·야외 대피장소' }),
      f('drillType', '훈련 유형', { kind: 'radio', options: ['화재', '지진', '정전', '폭설·한파', '기타'] }),
      f('scenario', '시나리오', { kind: 'multi', span: 3, placeholder: '상황 가정(발화 지점·시간), 역할 분담, 대피 경로' }),
      f('attendees', '참가자명', { kind: 'multi', auto: 'staffNames', required: true }),
      f('residentCount', '참여 수급자', { auto: 'residentCount' }),
      f('body', '훈련 내용', { kind: 'multi', span: 3, required: true }),
      f('result', '결과·개선사항', { kind: 'multi', span: 3 }),
      f('photo', '훈련 사진', { kind: 'photo' }),
    ],
    note: '실버케어투데이 재난대응 훈련 양식(공단서식 30)을 참고해 이식 — ① 계획(연간·중간)과 ② 실시 일지를 각각 남기고, 실시 일지에는 일자·시간·장소·참가자명·훈련내용·훈련사진이 모두 있어야 한다.',
  },
  {
    no: 930,
    title: '월간 소방설비·소화기 점검표(소방설비 자체 점검표)',
    target: '기관',
    period: 'month',
    self: true,
    /* 2026-12-05 사용자 지시로 MYBOX 원본 점검표를 그대로 옮긴 표 — 2026-12-07 일괄 개편에서도
     *  점검표 입력만은 예외로 유지한다(첨부 3단·확인 사항은 위에 함께 붙는다). */
    keepFields: true,
    /* 2026-12-05 사용자 지시 — MYBOX `12 시설안전_소방시설/12-1 소방 자체점검/…/소방설비(자체, 월간).hwp`
     *  원본 표를 그대로 옮겼다. 작성 창에서는 줄마다 [양호]·[불량]을 눌러 고르고, 인쇄는 □ 네모 칸으로 나간다. */
    fields: [
      f('month', '점검 월', { auto: 'month' }),
      f('date', '점검일자', { kind: 'date', auto: 'today', required: true }),
      f('checker', '담당(시설장/원장)', { auto: 'author', required: true }),
      f('approver', '선 결', { auto: 'representative', hint: '원본은 시설장 점검 뒤 대표가 선 결한다' }),
      f('chief', '안전관리 책임자', { auto: 'author' }),
      f('usage', '용도', { placeholder: '예: 간이스프링클러 설비' }),
    ],
    checkTables: [
      {
        title: '□ 점검내용',
        groupHead: '주요설비',
        itemHead: '점검내용',
        resultHead: '결과',
        options: ['이상없음', '해당없음', '불량'],
        memo: true,
        rows: [
          { group: '소화설비', item: '○ 소화기 충압상태 / ○ 스프링클러·옥내소화전설비 배관 등 설비 동파 여부' },
          { group: '경보설비', item: '○ 수신기(제어반) 동작·도통·예비전원 시험 / ○ 각종 소방기기(속보기·감지기·발신기 등) 작동상태' },
          { group: '피난설비', item: '○ 유도등 및 유도표시 점등상태·부착상태 / ○ 피난기구(구조대·완강기) 설치상태' },
          { group: '소화용수설비', item: '○ 소화용수 소화전 설비 동파 여부' },
          { group: '소화활동설비', item: '○ 연결송수관설비 동파 여부' },
        ],
      },
      {
        title: '□ 세부 점검 내역 (○ = 양호 · X = 불량)',
        itemHead: '세부 점검 항목',
        resultHead: '상태',
        options: ['양호', '불량'],
        memo: true,
        rows: [
          { item: '대상물의 관계자(대표·관리자·방화관리자)의 변동은 없는가?' },
          { item: '시설물의 변동(내부구조·기타)은 없는가?' },
          { item: '수신기 설치장소의 주변 정돈은 청결한가?' },
          { item: '수신기의 상태는 정상인가(도통 및 동작시험·스위치 상태)?' },
          { item: '제어밸브의 개폐상태는 정상인가?' },
          { item: '소화기 비치상태 및 파손부위는 없는가?' },
          { item: '옥내 소화전함의 외관 및 호스·노즐 비치여부는 정상인가?' },
          { item: '각 설비별 수동 조작함의 상태 및 상시등은 정상인가?' },
          { item: '발신기함의 위치표시등 점등 및 발신기의 외관은 정상인가?' },
          { item: '감지기의 설치 상태는 정상인가?' },
          { item: '유도등 및 유도표지의 상태는 정상인가?' },
          { item: '방화문 및 피난계단에 장애물은 없는가?' },
          { item: '실내 화기사용은 안전하게 관리되고 있는가?' },
          { item: '화재위험성이 있는 부분의 관리 상태는 양호한가?' },
        ],
      },
    ],
    hasPhotos: true,
    photoHint: '점검 장면·소화기 압력계·수신기 화면 등 — X(불량) 항목은 조치 후 사진까지',
    note: '지표 12 ① — MYBOX `12-1 소방 자체점검`의 「소방설비(자체, 월간)」 원본 표 그대로. 매월 1일(1월은 2일) 시설장이 점검하고 X(불량) 항목은 당월 안에 조치해 비고에 남긴다. 연 1회 작동기능점검(931)은 별도.',
  },
  {
    no: 931,
    title: '소방시설 작동기능점검 결과 보고서(첨부 보관)',
    target: '기관',
    period: 'year',
    self: true,
    /* 2026-12-05 사용자 지시 — 보고서는 점검업체가 발급한 원본을 붙이는 것이 본체라
     *  입력 칸을 최소로 줄이고 파일 첨부(계획·결과·보고서 + 증빙 사진) 중심의 게시판으로 둔다. */
    attachmentBoard: true,
    boardHint: '점검업체(소방시설관리업)가 발급한 작동기능점검 결과보고서·계획서를 그대로 올립니다',
    hasPhotos: true,
    photoHint: '점검표 사진·현장 점검 장면 — 원본 PDF가 있으면 사진은 없어도 됩니다',
    fields: [
      f('kind', '구분', { kind: 'radio', options: ['점검 계획', '점검 결과보고서'] }),
      f('year', '해당 연도', { auto: 'year' }),
      f('date', '점검일', { kind: 'date', auto: 'today' }),
      f('agency', '점검업체', { placeholder: '예: (주)○○소방시설관리' }),
      f('result', '점검 결과', { kind: 'radio', options: ['적합', '부적합'] }),
      f('memo', '간단 비고', { kind: 'multi', span: 3, placeholder: '부적합 사항·조치 정도만 — 자세한 내용은 첨부한 보고서 원본' }),
    ],
    note: '지표 12 ② — 연 1회 작동기능점검. 결과보고서 원본(PDF·한글·스캔)을 붙이면 되고, 앱에는 일자·업체·적합 여부만 남긴다.',
  },
  {
    no: 932,
    title: '월간 전기·가스 설비 자체점검표',
    target: '기관',
    period: 'month',
    self: true,
    /* 930과 같은 이유로 점검표 입력을 유지한다(2026-12-07). */
    keepFields: true,
    /* 2026-12-05 사용자 지시 — MYBOX `12-3 전기가스설비/…/가스+전기점검(자체, 월간).hwp`
     *  원본 두 장(가스 안전 자체 점검표 · 전기 안전 자체 점검표)을 그대로 옮겼다. */
    fields: [
      f('month', '점검 월', { auto: 'month' }),
      f('chief', '안전관리 책임자', { auto: 'author' }),
      f('gasDate', '가스 점검일', { kind: 'date' }),
      f('gasChecker', '가스 점검자(담당)', { auto: 'author' }),
      f('gasKind', '사용가스', { placeholder: '예: LNG(취사·난방)' }),
      f('elecDate', '전기 점검일', { kind: 'date' }),
      f('elecChecker', '전기 점검자(담당)', { auto: 'author' }),
      f('elecUse', '용도', { placeholder: '예: 가정용' }),
      f('gasNote', '가스 점검 종합(특이사항)', { kind: 'multi', span: 3, placeholder: '원본 마지막 줄 — 예: 특이사항 없음' }),
      f('elecNote', '전기 점검 종합(특이사항)', { kind: 'multi', span: 3, placeholder: '원본 마지막 줄 — 예: 특이사항 없음' }),
    ],
    checkTables: [
      {
        title: '□ 가스 안전 자체 점검표',
        itemHead: '점검 항목 · 확인 내용',
        resultHead: '점검 결과',
        options: ['양호', '불량', '해당 없음'],
        memo: true,
        rows: [
          { item: '용기보관상태 ①용기보관실 설치(저장량 100㎏ 초과) ②전도·전락방지·차광막 ③용기 실내보관 ④기화장치 미설치 시설의 사이폰용기 ⑤화기와 8m 이상 거리' },
          { item: '배관의 설치방법 ①도색·부식방지·고정 ②전기설비와 이격거리 ③보호관·부식방지코팅 ④배관 마감' },
          { item: '가스누출경보·차단장치 ①가스누출자동차단장치 정상 작동' },
          { item: '누출점검 ①가스누출 여부 ②누출 부위' },
          { item: '중간밸브 ①휴즈콕크 설치 ②각실 분기 주배관 설치 ③중간밸브 전단 배관 미설치' },
          { item: '가스용품 ①미검사품 사용 여부' },
          { item: '가스계량기 ①화기 이격·환기가능 장소 설치 ②전기설비와 이격거리' },
          { item: '호스 ①3m 이내 및 “T”형 사용 ②호스 연결상태' },
          { item: '연소기 설치방법 ①환기 양호한 장소 ②환기·급배기구 ③전용보일러실' },
          { item: '기타안전관리 ①보험가입 ②체적거래시설(집합시설·계량기·절체기)' },
        ],
      },
      {
        title: '□ 전기 안전 자체 점검표',
        groupHead: '구분',
        itemHead: '세부 점검 사항',
        resultHead: '점검결과',
        options: ['양호', '불량'],
        rows: [
          { group: '코드', item: '닳아 해어지지 않고 갈라지지 않도록 좋은 상태를 유지해야 한다' },
          { group: '코드', item: '못이나 스테이플 등으로 다른 물체에 고정시키거나 코드 위에 가구를 놓아서는 안 된다' },
          { group: '플러그', item: '각 콘센트에 적합한 타입의 플러그를 사용한다' },
          { group: '플러그', item: '2구 콘센트에 3핀 플러그를 쓸 때 접지핀을 분리하면 안 된다' },
          { group: '플러그', item: '플러그는 콘센트에 안전하게 삽입되고 콘센트에 과부하가 없어야 한다' },
          { group: '콘센트', item: '플러그가 헐겁게 끼워져 과열로 화재가 발생할 우려는 없는가' },
          { group: '콘센트', item: '외부 파손이 없고 쓰지 않는 콘센트에는 플러그 마개를 해야 한다' },
          { group: '누전/차단기', item: '물과 전기가 접촉될 수 있는 모든 장소에 부착되었는지' },
          { group: '누전/차단기', item: '작동시험을 실시' },
          { group: '전구', item: '전등설비에 적정한 와트량이 사용되었는지 모든 전구를 확인' },
          { group: '전구', item: '헐겁게 끼워진 전구로 과열되어 화재 위험이 있는지 확인' },
          { group: '차단기/휴즈', item: '차단기와 휴즈는 회로에 맞게 적정규격인지 확인' },
          { group: '기타', item: '전기기구가 싱크대·욕조와 같이 물이 있는 근처에 없는지 확인' },
          { group: '기타', item: '물 근처에서 사용하는 전기기구는 사용하지 않을 때 플러그를 빼두는가' },
          { group: '기타', item: '안정기는 정격 휴즈를 사용하고 있는지 확인' },
          { group: '기타', item: '전기기구를 문어발식으로 사용하고 있는지 확인' },
        ],
      },
    ],
    hasPhotos: true,
    photoHint: '분전반·누전차단기·가스계량기·경보기 사진 — 법정점검 접수증도 함께',
    note: '지표 12 ④ — MYBOX `12-3 전기가스설비`의 「가스+전기점검(자체, 월간)」 원본 표 그대로. 연 1회 법정점검(한국전기안전공사·도시가스)은 933에 붙인다 — 선임 안전관리자 점검은 ③④ 어느 쪽으로도 인정되지 않는다.',
  },
  {
    no: 934,
    title: '식사(간식) 기호도·선호도 조사지',
    target: '어르신별',
    period: 'year',
    self: true,
    /* 2026-12-05 사용자 지시 — 39번은 「욕구조사 기록지」가 아니라 MYBOX `39 식단(간식)제공결과`의
     *  「식사 선호도 조사」·「선호비선호 반영 결과」 양식으로 다시 세운다. */
    fields: [
      f('date', '조사일', { kind: 'date', auto: 'today', required: true }),
      f('writer', '조사자', { auto: 'author', required: true }),
      f('method', '조사방법', { kind: 'radio', options: ['면담', '관찰', '보호자 확인'], required: true }),
      f('dietForm', '현재 식이형태', { placeholder: '예: 일반식 / 다진식 / 미음식 / 경관유동식' }),
      f('likeMeal', '선호하는 식사·반찬', { kind: 'multi', span: 3, required: true, placeholder: '예: 잡채, 김치수제비, 카레, 된장찌개(간은 약하게)' }),
      f('dislikeMeal', '기피(비선호) 식사·반찬', { kind: 'multi', span: 3, required: true, placeholder: '예: 생선구이(비린내), 나물 무침(질김) — 기피 시 대체식' }),
      f('likeSnack', '선호하는 간식', { kind: 'multi', span: 3, placeholder: '예: 우유, 두유, 바나나, 부드러운 빵, 요거트' }),
      f('dislikeSnack', '기피하는 간식', { kind: 'multi', span: 2, placeholder: '예: 견과류(저작 곤란)' }),
      f('chew', '저작 상태', { kind: 'radio', options: ['정상', '씹기 어려움', '치아 없음(틀니)', '연하 곤란'] }),
      f('swallow', '연하(삼킴) 상태', { kind: 'radio', options: ['정상', '사래 자주 참', '연하곤란식 필요', '경관급식'] }),
      f('reflect', '식단 반영사항', { kind: 'multi', span: 3, required: true, placeholder: '예: 기피 식단은 두부·계란으로 대체, 간식에 두유 추가 — 다음 주 식단표부터 반영' }),
      f('reflectDate', '반영 시작일', { kind: 'date' }),
      f('note', '비고(보호자 의견 등)', { kind: 'multi', span: 3 }),
    ],
    tables: [
      {
        title: '선호 · 비선호 반영 결과(월간)',
        cols: ['구분(밥·국·반찬·간식)', '선호', '비선호', '대체식', '반영일'],
        rows: 4,
      },
    ],
    note:
      'MYBOX `39 식단(간식)제공결과` — 「식사 선호도 조사」·「(공문)선호비선호 반영 결과」 서식 준용. 조사 결과는 다음 주 식단표에 반영하고, 반영 결과를 급여제공기록지·간호일지 특이사항에도 남긴다(지표 39 ①②).',
  },
  {
    no: 933,
    title: '법정점검 결과 및 부적합 사항 조치(첨부 보관)',
    target: '기관',
    period: 'year',
    self: true,
    /* 2026-12-05 사용자 지시 — 결과서·접수증·조치 사진을 붙이는 것이 본체라
     *  따로 작성할 내용이 없다. 일자·점검종류·적합 여부·간단 비고만 받는 첨부 게시판으로 둔다. */
    attachmentBoard: true,
    boardHint: '한국전기안전공사·서울도시가스·소방서(점검업체)의 점검 결과서·접수증·진단보고서 원본을 그대로 올립니다',
    hasPhotos: true,
    photoHint: '부적합 사항의 조치 전·후 사진 — 결과서 원본(PDF)과 함께 붙이면 지표 12 ③ 충족',
    fields: [
      f('kind', '점검 종류', { kind: 'radio', options: ['전기(한국전기안전공사)', '가스(도시가스)', '소방(소방서·점검업체)', '기타 법정점검'] }),
      f('year', '해당 연도', { auto: 'year' }),
      f('date', '점검일', { kind: 'date', auto: 'today' }),
      f('agency', '점검기관', { placeholder: '예: 한국전기안전공사' }),
      f('result', '점검 결과', { kind: 'radio', options: ['적합', '부적합'] }),
      f('memo', '간단 비고', { kind: 'multi', span: 3, placeholder: '부적합 건수·조치일 정도만 — 자세한 내용은 첨부한 결과서 원본' }),
    ],
    note: '지표 12 ③ — 법정점검 결과서(접수증·진단보고서)와 부적합 조치 증빙을 붙이는 칸. 앱에는 일자·기관·적합 여부만 남기고 원본은 파일로 보관한다.',
  },
  {
    no: 935,
    title: '노인인권·노인학대 예방 교육일지',
    target: '기관',
    period: 'quarter',
    self: true,
    /* 2026-12-05 사용자 지시 — 18번 노인인권보호는 「분기 1회 학대예방교육」이 기준이라
     *  직원교육(4번·공단서식 50)과 섞지 않고 인권교육 전용 일지로 따로 둔다.
     *  (2024·2025 노인인권교육 자료와 MYBOX `18 노인인권보호` 교육일지 구성을 따름) */
    hasPhotos: true,
    photoHint: '교육 진행 장면·참석자 서명 사진 — ③ 학대예방교육 증빙',
    fields: [
      f('quarter', '분기', { kind: 'radio', options: ['1분기', '2분기', '3분기', '4분기'], required: true }),
      f('date', '교육일시', { kind: 'date', auto: 'today', required: true }),
      f('place', '교육 장소', { placeholder: '예: 1층 프로그램실' }),
      f('lecturer', '강사명', { placeholder: '예: 김○○ 사회복지사' }),
      f('org', '강사 소속', { placeholder: '예: 노인보호전문기관 / 아름다운요양원' }),
      f('method', '교육방법', { kind: 'radio', options: ['집합', '온라인', '자체'] }),
      f('target', '교육 대상', { kind: 'radio', options: ['직원', '수급자', '보호자', '직원·수급자'] }),
      f('headcount', '참석인원', { placeholder: '예: 8명' }),
      f('topic', '교육주제', { required: true, placeholder: '예: 노인학대 유형과 신고 절차' }),
      f('body', '주요 교육내용', {
        kind: 'multi',
        span: 3,
        required: true,
        placeholder:
          '1. 노인인권의 개념과 노인학대 유형(신체·정서·성적·경제·방임·유기)\n2. 학대 의심 시 신고 절차(노인보호전문기관 1577-1389)\n3. 신체적 제한 금지와 최소 제한 원칙\n4. 사례 토의',
      }),
      f('material', '교육자료', { placeholder: '예: 노인학대 예방 리플릿, 영상(중앙노인보호전문기관)' }),
      f('attendees', '참석자 명단', { kind: 'multi', span: 2, auto: 'staffNames' }),
      f('evaluation', '평가·특이사항', { kind: 'multi', span: 3, placeholder: '이해도 확인 방법, 보완할 점, 미참석자 보충교육 계획' }),
    ],
    note: '지표 18 ③ — 학대예방교육(교육일시·강사명·소속·교육내용·교육방법·참석자명(서명)). 분기 1회 이상 실시하고, 미참석자는 보충교육 일자를 남긴다. 직원교육(4번 운영규정·급여제공지침)과는 별도로 관리한다.',
  },
]

export const formOf = (no: number): EvalFormDef | undefined => EVAL_FORM_CATALOG.find((x) => x.no === no)

/** 지표별로 함께 쓰는 자체 서식 — 공단서식만으로는 매뉴얼의 ①②③을 다 담을 수 없을 때 */
export const SELF_FORM_OF_ITEM: Record<number, number> = {
  1: 901,
  2: 902,
  4: 915,
  5: 916,
  6: 925,
  7: 903,
  8: 904,
  9: 905,
  10: 906,
  15: 907,
  17: 908,
  18: 935,
  20: 909,
  25: 918,
  32: 910,
  36: 911,
  37: 912,
  38: 913,
  23: 921,
  22: 920,
  35: 919,
  39: 934,
  /* 40번 서비스 만족도 유선조사는 공단이 직접 하는 조사라 기관 서식이 없다 —
   * 예전 924(유선 만족도 대응 기록) 연결을 끊고 안내만 남긴다(2026-12-05 요청). */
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
