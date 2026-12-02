import type { MenuRecord } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 12-16 기관 게시 4종 — 평가(17번 정보제공)에서 현장 확인하는 게시물
 *  · 비급여 비용표 · 주간 식단표 · 직원 배치표 · 프로그램 일정표
 *  · 원본 화면(1-1·6-1·8-1·5-2)의 값을 요약해 게시한다.
 * ──────────────────────────────────────────────────────────── */

export interface RequiredPosting {
  key: string
  label: string
  hint: string
  source: string
  sourceKey: string
  template: string
}

export const REQUIRED_POSTINGS: RequiredPosting[] = [
  {
    key: '비급여',
    label: '비급여 비용표',
    hint: '상급침실료 등 비급여 금액',
    source: '1-1 입소 계약서',
    sourceKey: 'basic',
    template:
      '상급침실료 — 1인실 월 300,000원, 2인실 월 150,000원. 급여비용과 별도로 부과하며 퇴소 시 일할 계산합니다. 그 밖의 비급여 항목은 이용계약서와 같습니다.',
  },
  {
    key: '식단표',
    label: '주간 식단표',
    hint: '이번 주 식단·기능별 식이',
    source: '4-1 주간식단표',
    sourceKey: 'menu',
    template: '이번 주 주간 식단표를 게시합니다. 기능별 식이(당뇨·저염·경관·고단백) 대상자는 조리원실에서 확인할 수 있습니다.',
  },
  {
    key: '배치',
    label: '직원 배치표',
    hint: '직종별 배치·근무 형태',
    source: '8-1 직원정보·8-2 근무표',
    sourceKey: 'staff',
    template:
      '직종별 배치와 근무 형태를 게시합니다. 시설장·사회복지사·간호조무사·물리치료사·요양보호사·조리원의 담당 업무는 8-1 직원 정보와 같습니다.',
  },
  {
    key: '프로그램',
    label: '프로그램 일정표',
    hint: '주간·월간 프로그램',
    source: '6-1 프로그램 일정',
    sourceKey: 'progPlan',
    template:
      '주간 프로그램 일정을 게시합니다. 프로그램별 시간·장소·대상 그룹은 6-1 일정관리와 같으며, 변경 시 이 게시물을 갱신합니다.',
  },
]

/** 기본 저장본에 넣는 게시물 — 평가 4종이 처음부터 게시된 상태로 보이게 한다 */
export function seedRequiredPostings(today: string, author = '직1'): MenuRecord[] {
  return REQUIRED_POSTINGS.map((r) => ({
    id: `n-post-${r.key}`,
    values: {
      date: today,
      kind: '공지사항',
      title: `${r.label} — ${today.replace(/-/g, '.')} 기준`,
      content: r.template,
      target: '전체',
      pinned: '고정',
      until: '',
      author,
    },
  }))
}
