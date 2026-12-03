/**
 * 욕구사정 기록지(1-1-4) 양식 정의
 * 구성: 아름다운요양원 `(양식) 2026_욕구사정-급여계획-평가.xlsx` 「욕구사정」 시트의 1~11 영역·항목 순서
 *       + 케어포 1-1-4 「욕구사정」 입력창의 선택지 문구(영양상태·식사형태·식사 시 문제점·구강·질병·인지·의사소통·가족·자원·재활)
 * 각 영역의 판단근거는 needs.basis[영역 id]에 저장되고, 선택값은 form.vals / form.lists 에 저장된다.
 */

export type AssessFieldKind = 'radio' | 'multi' | 'text' | 'area' | 'num'

export interface AssessField {
  id: string
  label: string
  kind: AssessFieldKind
  options?: string[]
  placeholder?: string
  unit?: string
  /** 표에서 차지하는 칸(기본 1) */
  span?: number
}

export interface AssessRow {
  id: string
  label: string
  fields: AssessField[]
}

export interface AssessSection {
  /** needs.basis / needs.checks 키와 동일 */
  id: string
  no: number
  label: string
  hint: string
  rows: AssessRow[]
  /** 판단근거(작성자 의견) 영역 여부 */
  basis: boolean
}

const ADL_OPTS = ['자립', '부분 도움', '완전 도움']

function adl(label: string, id: string): AssessRow {
  return { id, label, fields: [{ id: `adl_${id}`, label, kind: 'radio', options: ADL_OPTS }] }
}

export const ASSESS_SECTIONS: AssessSection[] = [
  {
    id: 'body',
    no: 1,
    label: '신체상태 (일상생활동작 수행능력)',
    hint: 'ADL 13항목 · 신체 계측 · 기본 활력',
    basis: true,
    rows: [
      {
        id: 'basic',
        label: '기본 정보',
        fields: [
          { id: 'bodyState', label: '수급자 상태', kind: 'radio', options: ['자립', '준와상', '와상'] },
          { id: 'height', label: '키', kind: 'text', unit: 'cm', placeholder: '165' },
          { id: 'weight', label: '체중', kind: 'text', unit: 'kg', placeholder: '58' },
          { id: 'bp', label: '혈압', kind: 'text', unit: 'mmHg', placeholder: '120/80' },
          { id: 'temp', label: '체온', kind: 'text', unit: '℃', placeholder: '36.5' },
        ],
      },
      adl('식사하기', 'meal'),
      adl('세수하기', 'wash'),
      adl('목욕하기', 'bath'),
      adl('양치질하기', 'teeth'),
      adl('옷 입고 벗기', 'clothes'),
      adl('일어나 앉기', 'sitUp'),
      adl('옮겨 앉기', 'transfer'),
      adl('이동하기', 'move'),
      adl('화장실 이용하기', 'toilet'),
      adl('소변 조절하기', 'urine'),
      adl('대변 조절하기', 'stool'),
      adl('체위 변경하기', 'position'),
      adl('몸단장하기', 'groom'),
    ],
  },
  {
    id: 'rehab',
    no: 2,
    label: '재활상태 (관절구축 여부, 상태)',
    hint: '운동장애 부위 · 관절구축 · 보행상태',
    basis: true,
    rows: [
      {
        id: 'motor',
        label: '운동장애',
        fields: [
          { id: 'motorDeficit', label: '운동장애 부위', kind: 'multi', options: ['우측 상지', '좌측 상지', '우측 하지', '좌측 하지', '없음'] },
        ],
      },
      {
        id: 'contracture',
        label: '관절구축',
        fields: [
          {
            id: 'contract',
            label: '관절구축 부위',
            kind: 'multi',
            options: [
              '좌 어깨',
              '우 어깨',
              '좌 팔꿈치',
              '우 팔꿈치',
              '좌 손목',
              '우 손목',
              '좌 고관절',
              '우 고관절',
              '좌 무릎',
              '우 무릎',
              '좌 발목',
              '우 발목',
              '없음',
            ],
          },
        ],
      },
      {
        id: 'gait',
        label: '보행상태',
        fields: [
          { id: 'fallFreq', label: '낙상 빈도', kind: 'radio', options: ['매일', '주 1회 이상', '월 1회 이상', '가끔', '없음'] },
          { id: 'gaitBalance', label: '걸음걸이 및 균형', kind: 'radio', options: ['안정적', '불안정', '매우 불안정'] },
          { id: 'walkHelp', label: '보행 정도', kind: 'radio', options: ['자립 보행', '보조기구 사용', '부축 필요', '휠체어', '와상'] },
        ],
      },
    ],
  },
  {
    id: 'disease',
    no: 3,
    label: '질병상태',
    hint: '과거병력·현 진단명·계통별 질환·욕창',
    basis: true,
    rows: [
      {
        id: 'dx',
        label: '진단',
        fields: [
          { id: 'pastDx', label: '과거 병력', kind: 'text', placeholder: '예) 2019년 뇌경색' },
          { id: 'nowDx', label: '현 진단명', kind: 'text', placeholder: '예) 뇌졸중 후유증(좌측 편마비), 고혈압' },
        ],
      },
      {
        id: 'chronic',
        label: '만성질환',
        fields: [{ id: 'chronic', label: '만성질환', kind: 'multi', options: ['당뇨', '고혈압', '만성호흡기질환', '암', '기타'] }],
      },
      {
        id: 'system',
        label: '계통별 질환',
        fields: [
          { id: 'circulatory', label: '순환기계', kind: 'multi', options: ['뇌경색', '뇌출혈', '협심증', '심근경색증', '기타'] },
          { id: 'neuro', label: '신경계', kind: 'multi', options: ['경도인지장애', '중등도치매', '중증치매', '파킨슨병', '간질', '기타'] },
          { id: 'muscular', label: '근골격계', kind: 'multi', options: ['관절염', '요통·좌골통', '골절 후유증', '기타'] },
          { id: 'psych', label: '정신, 행동장애', kind: 'multi', options: ['중풍', '우울증', '수면장애', '정신질환', '기타'] },
          { id: 'respiratory', label: '호흡기계', kind: 'multi', options: ['호흡곤란', '결핵', '기관지절개관', '흡인', '산소요법', '기타'] },
          { id: 'kidney', label: '만성신장질환', kind: 'multi', options: ['만성신부전(복막투석)', '만성신부전(혈액투석)', '기타'] },
          { id: 'otherDx', label: '기타 질환', kind: 'multi', options: ['알레르기(식품)', '알레르기(기타)', '기타'] },
        ],
      },
      {
        id: 'pressure',
        label: '욕창',
        fields: [
          { id: 'pressureStage', label: '욕창 단계', kind: 'radio', options: ['없음', '1단계', '2단계', '3단계', '4단계'] },
          { id: 'pressureSite', label: '욕창 부위', kind: 'multi', options: ['천골부', '미골부', '엉덩이', '대전자', '뒤꿈치', '발목', '기타'] },
          { id: 'antiTool', label: '욕창방지 도구', kind: 'multi', options: ['에어매트', '쿠션', '체위변경용구', '기타'] },
        ],
      },
    ],
  },
  {
    id: 'cognition',
    no: 4,
    label: '인지상태 (인지기능, 정신상태, 감정, 문제행동 등)',
    hint: '지남력·기억력·판단력 · 감정 · 문제행동 · 치매',
    basis: true,
    rows: [
      {
        id: 'orient',
        label: '인지기능',
        fields: [
          { id: 'cogTime', label: '시간에 대한 인지', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogPlace', label: '장소에 대한 인지', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogPerson', label: '사람에 대한 인지', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogFamily', label: '가족에 대한 인지', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogLife', label: '생활에 대한 인지', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
        ],
      },
      {
        id: 'memory',
        label: '기억·사고',
        fields: [
          { id: 'cogPastMem', label: '과거 기억력', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogRecentMem', label: '최근 기억력', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogAttention', label: '주의집중력', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogCalc', label: '계산력', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogJudge', label: '판단력', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
          { id: 'cogLang', label: '언어기능(표현능력)', kind: 'radio', options: ['양호', '가끔 혼란', '항상 혼란'] },
        ],
      },
      {
        id: 'emotion',
        label: '감정',
        fields: [
          { id: 'emoDepress', label: '우울', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
          { id: 'emoAnxiety', label: '불안', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
          { id: 'emoFear', label: '공포', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
        ],
      },
      {
        id: 'behavior',
        label: '정신 및 문제행동',
        fields: [
          { id: 'beDelusion', label: '망상, 환각', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
          { id: 'beWander', label: '배회', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
          { id: 'beCling', label: '집착 및 편집증적 행동', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
          { id: 'beRepeat', label: '반복적 행동', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
          { id: 'beInappropriate', label: '부적절한 행동', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
          { id: 'beAbuse', label: '폭언', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
          { id: 'beAggressive', label: '공격성 및 폭력행동', kind: 'radio', options: ['없음', '가끔 있음', '자주 있음'] },
        ],
      },
      {
        id: 'dementia',
        label: '치매',
        fields: [
          { id: 'dementiaDx', label: '치매 진단', kind: 'radio', options: ['없음', '경도인지장애', '중등도 치매', '중증 치매'] },
          { id: 'dementiaDrug', label: '치매 치료제', kind: 'radio', options: ['복용 중', '미복용'] },
        ],
      },
    ],
  },
  {
    id: 'comm',
    no: 5,
    label: '의사소통상태',
    hint: '시각·청취·표현·발음',
    basis: true,
    rows: [
      {
        id: 'senses',
        label: '감각·표현',
        fields: [
          { id: 'commVision', label: '시각능력', kind: 'radio', options: ['정상', '한쪽 시력 저하', '양쪽 시력 저하', '안경 사용', '시력 상실'] },
          { id: 'commHearing', label: '청취능력', kind: 'radio', options: ['정상', '한쪽 청력 저하', '양쪽 청력 저하', '보청기 사용', '청력 상실'] },
          { id: 'commExpress', label: '표현능력', kind: 'radio', options: ['정상', '어눌함', '부분 표현 가능', '표현 불가'] },
          { id: 'commPronounce', label: '발음능력', kind: 'radio', options: ['정상', '어눌함', '발음 곤란', '발음 불가'] },
          { id: 'commMethod', label: '의사소통 방법', kind: 'multi', options: ['구어', '필담', '몸짓', '보청기', '기타'] },
        ],
      },
    ],
  },
  {
    id: 'oral',
    no: 6,
    label: '구강상태',
    hint: '치아·잇몸·구강관리',
    basis: true,
    rows: [
      {
        id: 'teeth',
        label: '치아·잇몸',
        fields: [
          { id: 'oralTeeth', label: '치아 상태', kind: 'radio', options: ['양호', '청결 불량', '치아 약함', '틀니(부분)', '틀니(전체)', '잔존 치아', '치아 없음', '기타'] },
          { id: 'oralGum', label: '잇몸 상태', kind: 'radio', options: ['양호', '치은 염증', '치석', '잇몸 출혈', '기타'] },
          {
            id: 'oralCare',
            label: '구강관리',
            kind: 'multi',
            options: ['스스로 가능', '칫솔질 도움 필요', '틀니 세척 도움 필요', '구강건조 관리 필요', '구강 통증'],
          },
        ],
      },
    ],
  },
  {
    id: 'nutrition',
    no: 7,
    label: '영양상태',
    hint: '영양·식이형태·식사 시 문제점·배설',
    basis: true,
    rows: [
      {
        id: 'nutState',
        label: '영양·식이',
        fields: [
          { id: 'nutritionState', label: '영양 상태', kind: 'radio', options: ['양호', '적당', '부족', '매우 나쁨'] },
          {
            id: 'mealForm',
            label: '식사 형태',
            kind: 'multi',
            options: [
              '일반식',
              '다진식',
              '죽식',
              '미음',
              '유동식(경관식)',
              '연하식',
              '갈은식',
              '치료식이(당뇨식)',
              '치료식이(저염식)',
              '치료식이(고단백식)',
              '치료식이(체중조절식)',
              '기타',
            ],
          },
          { id: 'intake', label: '식사량', kind: 'radio', options: ['1', '1/2 이상', '1/2 미만'] },
          { id: 'avoidFood', label: '기피식품', kind: 'radio', options: ['없음', '있음'] },
          { id: 'avoidNote', label: '기피식품 내용', kind: 'text', placeholder: '예) 생선, 우유' },
        ],
      },
      {
        id: 'mealIssue',
        label: '식사 시 문제점',
        fields: [
          {
            id: 'mealIssue',
            label: '식사 시 문제점',
            kind: 'multi',
            options: ['양호', '저작곤란', '소화불량', '오심·구토', '가끔 사레걸림', '자주 사레걸림', '연하곤란', '경관영양', '기타'],
          },
        ],
      },
      {
        id: 'excretion',
        label: '배설',
        fields: [
          { id: 'urineState', label: '소변상태', kind: 'radio', options: ['양호', '요실금', '배뇨곤란', '유치도뇨관', '방광루', '요루', '기타'] },
          { id: 'stoolState', label: '대변상태', kind: 'radio', options: ['양호', '지속적인 설사', '변비', '장루', '기타'] },
          { id: 'diaper', label: '기저귀', kind: 'radio', options: ['착용', '미착용'] },
        ],
      },
    ],
  },
  {
    id: 'family',
    no: 8,
    label: '가족 및 환경상태',
    hint: '동거·자녀·주수발자·경제·수발부담',
    basis: true,
    rows: [
      {
        id: 'household',
        label: '가족관계',
        fields: [
          { id: 'liveWith', label: '동거인', kind: 'radio', options: ['독거', '배우자', '자녀', '기타'] },
          { id: 'sons', label: '아들', kind: 'text', unit: '명', placeholder: '1' },
          { id: 'daughters', label: '딸', kind: 'text', unit: '명', placeholder: '2' },
          { id: 'caregiver', label: '주수발자', kind: 'radio', options: ['유', '무'] },
          { id: 'caregiverRel', label: '수발자 관계', kind: 'text', placeholder: '예) 자녀' },
          { id: 'visitFreq', label: '면회', kind: 'radio', options: ['주 1회 이상', '월 1~2회', '분기 1회', '없음'] },
        ],
      },
      {
        id: 'economy',
        label: '경제·부담',
        fields: [
          { id: 'economy', label: '경제상태', kind: 'radio', options: ['안정', '불안정', '연금생활', '기초생활수급', '의료급여'] },
          { id: 'burden', label: '수발부담', kind: 'radio', options: ['없음', '약간', '보통', '심함', '매우 심함'] },
        ],
      },
    ],
  },
  {
    id: 'resource',
    no: 9,
    label: '자원이용 욕구',
    hint: '진료병원·정기진료·종교·지역사회 자원',
    basis: true,
    rows: [
      {
        id: 'medical',
        label: '의료기관',
        fields: [
          { id: 'hospital', label: '진료병원', kind: 'text', placeholder: '예) 한빛요양병원' },
          { id: 'dept', label: '진료과', kind: 'text', placeholder: '예) 내과' },
          { id: 'regularVisit', label: '정기진료', kind: 'radio', options: ['무', '유'] },
          { id: 'hospitalPhone', label: '병원 연락처', kind: 'text', placeholder: '031-000-0000' },
        ],
      },
      {
        id: 'community',
        label: '지역사회·종교',
        fields: [
          { id: 'religion', label: '종교', kind: 'radio', options: ['무교', '기독교', '천주교', '불교', '기타'] },
          { id: 'communityRes', label: '지역사회 자원', kind: 'multi', options: ['없음', '지역사회 서비스', '복지용구', '병원 동행', '기타'] },
        ],
      },
    ],
  },
  {
    id: 'wish',
    no: 10,
    label: '그 외 수급자 및 보호자의 개별 욕구 (주관적 욕구)',
    hint: '본인·보호자가 직접 말한 바람',
    basis: false,
    rows: [
      {
        id: 'wish',
        label: '주관적 욕구',
        fields: [
          {
            id: 'wishText',
            label: '수급자·보호자 욕구',
            kind: 'area',
            placeholder: '예) 오전 산책을 좋아하시고, 자녀 면회를 기다리심. 보호자는 낙상 예방을 가장 걱정함.',
            span: 3,
          },
        ],
      },
    ],
  },
  {
    id: 'summary',
    no: 11,
    label: '총평',
    hint: '11개 영역을 종합한 사정 소견 — 급여제공계획 목표의 근거가 됩니다',
    basis: false,
    rows: [
      {
        id: 'summary',
        label: '총평',
        fields: [{ id: 'summaryText', label: '총평', kind: 'area', placeholder: '종합 소견과 급여 방향을 작성하세요.', span: 3 }],
      },
    ],
  },
]

/** 영역 id → 케어포/욕구사정 11영역 라벨 (계획·평가·인쇄에서 공통 사용) */
export const SECTION_LABEL: Record<string, string> = Object.fromEntries(ASSESS_SECTIONS.map((s) => [s.id, s.label]))

/** 영역별 선택 요약 문구 (계획서 참고자료용) */
export function summarizeSection(form: { vals?: Record<string, string>; lists?: Record<string, string[]> } | undefined, id: string): string[] {
  if (!form) return []
  const out: string[] = []
  for (const row of ASSESS_SECTIONS.find((s) => s.id === id)?.rows ?? []) {
    for (const f of row.fields) {
      if (f.kind === 'multi') {
        const v = form.lists?.[f.id] ?? []
        if (v.length) out.push(`${f.label}: ${v.join(', ')}`)
      } else if (f.kind === 'radio' || f.kind === 'text' || f.kind === 'num') {
        const v = form.vals?.[f.id]
        if (v) out.push(`${f.label}: ${v}`)
      }
    }
  }
  return out
}
