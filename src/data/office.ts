import type { ApprovalDoc, ClosingEntry, EditLogEntry, MissingRequest } from '../lib/types'
import { addDays, nowStamp } from '../lib/date'

/* ────────────────────────────────────────────────────────────
 * 2-8 하루 마감 · 전자결재의 기본 시연 자료
 *  · 모두 가상 데이터(어1~어9 · 직1~직7)다. 실명을 새로 넣지 않는다.
 *  · 어제 마감은 일부만 닫아 두어 「어제 마감 남음」이 보이게 하고,
 *    오늘 마감은 비워 두어 시연에서 직접 마감할 수 있게 한다.
 * ──────────────────────────────────────────────────────────── */

/** 어제까지 마감해 둔 기록 — 오늘은 직접 마감하는 시연을 위해 비워 둔다 */
export function seedClosings(today: string): Record<string, ClosingEntry> {
  const out: Record<string, ClosingEntry> = {}
  const prev = addDays(today, -1)
  const prev2 = addDays(today, -2)
  const at = nowStamp()
  ;['어1', '어2', '어3', '어4', '어5'].forEach((rid) => {
    out[`${rid}|${prev}`] = { rid, date: prev, state: '마감', by: '직1', at }
  })
  ;['어1', '어2', '어3', '어4', '어5', '어6', '어7', '어8', '어9'].forEach((rid) => {
    out[`${rid}|${prev2}`] = { rid, date: prev2, state: '마감', by: '직1', at }
  })
  /* 외박으로 저녁 기록이 없는 날 — 사유를 남기고 마감한 예 */
  out[`어4|${prev}`] = {
    rid: '어4',
    date: prev,
    state: '마감',
    by: '직1',
    at,
    reason: '외박(가족 행사)으로 저녁 식사·구강관리 기록 없음',
  }
  return out
}

/** 빠진 기록 요청 — 로그인 직원의 화면 위 띠에 바로 뜨는 예 */
export function seedMissingReqs(today: string): MissingRequest[] {
  const at = nowStamp()
  return [
    {
      id: 'mr1',
      rid: '어4',
      date: today,
      items: ['요양급여제공 기록(2-1)', '식이형태·섭취량(2-2)'],
      screen: 'care',
      toId: '직3',
      fromId: '직1',
      memo: '점심 드신 뒤 기록이 비어 있어요. 확인해서 남겨 주세요.',
      at,
      state: '요청',
    },
    {
      id: 'mr2',
      rid: '어7',
      date: today,
      items: ['배설관찰기록(2-4)'],
      screen: 'care-excretion',
      toId: '직4',
      fromId: '직1',
      memo: '오전 배설 기록이 빠졌습니다.',
      at,
      state: '요청',
    },
  ]
}

/** 전자결재 문서 — 작성 → 검토 → 승인/반려 흐름을 바로 눌러 볼 수 있는 4건 */
export function seedApprovals(today: string): ApprovalDoc[] {
  const day = (n: number) => addDays(today, -n)
  return [
    {
      id: 'ap1',
      no: '2026-결재-0127',
      title: '박종수 12월 급여제공계획 변경(안)',
      kind: '급여제공계획서',
      rid: '어2',
      author: '직3',
      at: `${day(1)} 16:20`,
      state: '검토요청',
      summary: '식사 형태를 죽식에서 일반식으로 바꾸고, 저녁 산책 도움을 주 3회로 늘리는 변경안입니다.',
      history: [
        { at: `${day(1)} 16:20`, by: '직3', action: '작성', note: '어르신·보호자 면담 후 작성' },
        { at: `${day(1)} 16:22`, by: '직3', action: '검토 요청', note: '시설장 검토 요청' },
      ],
    },
    {
      id: 'ap2',
      no: '2026-결재-0126',
      title: '박영희 낙상 예방 조치 결과 보고',
      kind: '상담일지',
      rid: '어5',
      author: '직4',
      at: `${day(2)} 11:05`,
      state: '검토완료',
      summary: '침대 높이를 낮추고 야간 조명을 설치한 뒤 2주간 낙상이 없었습니다. 관찰을 1개월 연장합니다.',
      reviewer: '직1',
      history: [
        { at: `${day(2)} 11:05`, by: '직4', action: '작성' },
        { at: `${day(2)} 11:10`, by: '직4', action: '검토 요청' },
        { at: `${day(2)} 14:30`, by: '직1', action: '검토 완료', note: '조치 내용 확인, 승인 요청' },
      ],
    },
    {
      id: 'ap3',
      no: '2026-결재-0124',
      title: '2027년 운영규정 개정(안)',
      kind: '운영규정',
      author: '직1',
      at: `${day(3)} 09:40`,
      state: '반려',
      summary: '종사자 인권보호 조항과 고충처리 절차를 2026년 공단 기준에 맞춰 정비했습니다.',
      reviewer: '직1',
      approver: '직2',
      rejectReason: '제12조(고충처리) 개정 사유와 시행일을 보완해 다시 올려 주세요.',
      history: [
        { at: `${day(3)} 09:40`, by: '직1', action: '작성' },
        { at: `${day(3)} 09:42`, by: '직1', action: '검토 요청', note: '검토 직책 없음 — 바로 승인 요청' },
        { at: `${day(3)} 15:10`, by: '직2', action: '반려', note: '제12조 개정 사유·시행일 보완' },
      ],
    },
    {
      id: 'ap4',
      no: '2026-결재-0121',
      title: '11월 운영위원회 결과 보고',
      kind: '회의록',
      author: '직2',
      at: `${day(5)} 10:15`,
      state: '승인',
      summary: '11월 운영위원회 심의 결과와 12월 급식·프로그램 계획을 보고합니다.',
      reviewer: '직1',
      approver: '직2',
      selfApproved: true,
      history: [
        { at: `${day(5)} 10:15`, by: '직2', action: '작성' },
        { at: `${day(5)} 10:20`, by: '직2', action: '검토 요청' },
        { at: `${day(4)} 09:05`, by: '직1', action: '검토 완료' },
        { at: `${day(4)} 09:20`, by: '직2', action: '승인', note: '관리자가 한 명뿐이라 자기 승인으로 처리' },
      ],
    },
  ]
}

/** 수정·취소 사유 이력 — 화면의 「변경 이력」에 그대로 보이는 예 */
export function seedEditLog(today: string): EditLogEntry[] {
  return [
    {
      id: 'el-seed-1',
      at: `${addDays(today, -1)} 18:42`,
      by: '직3',
      target: '2-1 요양급여제공기록 · 김영수 · 저녁 식사',
      rid: '어1',
      date: addDays(today, -1),
      action: '수정',
      reason: '반 이상이 아니라 전량 드셔서 섭취량을 고쳤습니다.',
      before: '1/2 이상',
      after: '전량',
    },
    {
      id: 'el-seed-2',
      at: `${addDays(today, -2)} 20:10`,
      by: '직5',
      target: '2-1 요양급여제공기록 · 박영희 · 저녁 위생',
      rid: '어5',
      date: addDays(today, -2),
      action: '취소',
      reason: '다른 어르신(정재식)을 잘못 눌러 취소했습니다.',
      before: '✓',
      after: '',
    },
  ]
}
