import { rolesTextOf } from '../lib/permissions'
import type { AppState, Assessment, MenuRecord } from '../lib/types'
import { BRADEN_ITEMS, FALL_ITEMS, NAV } from './catalog'
import { addDays, startOfWeek, todayISO } from '../lib/date'

/* ────────────────────────────────────────────────────────────────
 * 빈 메뉴 기본 샘플 채우기
 *  · 왼쪽 메뉴 1~12 가운데 공통 기록 엔진(표)만 있던 화면이 비어 보이지 않도록
 *    표 열에 맞춘 가상 샘플을 채운다.
 *  · 인물·기관은 전부 비식별(어1~어9, 직1~직7, 보1~보9, 000 기관)이다.
 *  · 이미 값이 있는 메뉴는 건드리지 않는다(mergeDemoRecords).
 * ──────────────────────────────────────────────────────────────── */

const R = (id: string, v: Record<string, string | number>): MenuRecord => ({
  id,
  values: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)])),
})
/** 수급자별 기록 — 2-2 배설 관찰처럼 rid로 나뉘는 기록 */
const RR = (id: string, rid: string, v: Record<string, string | number>): MenuRecord => ({
  id,
  rid,
  values: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)])),
})

const sumOf = (items: { id: string }[], map: Record<string, number>) =>
  items.reduce((a, i) => a + (map[i.id] ?? 0), 0)

const admitted = (s: AppState) => s.residents.filter((r) => r.status !== '퇴소')
const nameOf = (s: AppState, rid: string) => s.residents.find((r) => r.id === rid)?.name ?? rid
const guardianOf = (s: AppState, rid: string) => {
  const r = s.residents.find((x) => x.id === rid)
  return r ? `${r.guardian.name}(${r.guardian.relation})` : '보호자'
}
const phoneOf = (s: AppState, rid: string) => s.residents.find((x) => x.id === rid)?.guardian.phone ?? '010-0000-0000'
const assessOf = (s: AppState, rid: string): Assessment | undefined => s.assessments[rid]?.[0]

/**
 * 1-11(→1-7 탭) 수급자 호전현황 — 관절·욕창 기록의 기본 샘플.
 * · 대표 3∼4명의 통증·관절가동범위(ROM) 변화와 욕창 호전을 날짜 순으로 남긴다.
 * · id가 고정이라 저장본을 올릴 때 중복으로 생기지 않는다.
 */
export function jointRecoveryDemo(today: string): MenuRecord[] {
  const d = (n: number) => addDays(today, n)
  return [
    RR('dm-111-1a', '어1', { kind: '관절', date: d(-20), area: '어깨', joint: '우측 견관절 굴곡 90°→105°', pain: '6', rom: '105', change: '호전', note: '물리치료 주 2회 후 굴곡 범위 증가', author: '직3' }),
    RR('dm-111-2a', '어3', { kind: '관절', date: d(-14), area: '무릎', joint: '좌측 슬관절 굴곡 80°→90°', pain: '4', rom: '90', change: '호전', note: '보행 시 통증 감소', author: '직3' }),
    RR('dm-111-3a', '어1', { kind: '욕창', date: d(-7), area: '천골부', stage: '1단계(발적)', pressure: '천골부 2단계 → 1단계', change: '호전', note: '체위변경 2시간 간격 유지', author: '직1' }),
    RR('dm-111-4a', '어2', { kind: '관절', date: d(-5), area: '무릎', joint: '좌측 슬관절 굴곡 70°→85°', pain: '5', rom: '85', change: '호전', note: '온열찜질 병행, 계단 오르내리기 훈련 시작', author: '직3' }),
    RR('dm-111-5a', '어5', { kind: '관절', date: d(-3), area: '허리', joint: '요추 굴곡 60°→70°', pain: '3', rom: '70', change: '호전', note: '보조기 착용 시간 단축, 통증 3점으로 감소', author: '직3' }),
    RR('dm-111-6a', '어2', { kind: '욕창', date: d(-2), area: '천골부', stage: '없음', pressure: '천골부 2단계 → 없음', change: '호전', note: '에어매트 유지, 피부 발적 소실', author: '직2' }),
    RR('dm-111-7a', '어7', { kind: '관절', date: d(-1), area: '어깨', joint: '좌측 견관절 외전 60°→75°', pain: '4', rom: '75', change: '호전', note: '물리치료사 지도하에 수건 운동 주 3회', author: '직3' }),
  ]
}

export function demoRecords(s: AppState): Record<string, MenuRecord[]> {
  const t = todayISO()
  const d = (n: number) => addDays(t, n)
  const list = admitted(s)
  const month = t.slice(0, 7)
  const out: Record<string, MenuRecord[]> = {}

  /* ── 1 수급자관리 ─────────────────────────────────────────── */

  /* 1-1-1 대기 수급자 */
  out['m-1-1-1'] = [
    R('dm-111-1', { name: '어10', grade: '3등급', apply: d(-12), note: '2인실 입소 희망 · 보호자 사전 면담 완료', state: '입소 확정' }),
    R('dm-111-2', { name: '어11', grade: '4등급', apply: d(-5), note: '가족 간병 어려움 · 서류 확인 중', state: '대기' }),
    R('dm-111-3', { name: '어12', grade: '2등급', apply: d(-25), note: '일정 조율 중 자체 취소', state: '취소' }),
  ]

  /* 1-2 전체 기초평가 현황 — 실제 화면(AssessSummary)이 저장본을 그대로 집계하므로 표 기록은 두지 않는다 */

  /* 1-8 수급자 현황 리포트 (읽기 전용 집계) */
  {
    const byGrade = new Map<string, number>()
    for (const r of list) byGrade.set(r.grade, (byGrade.get(r.grade) ?? 0) + 1)
    const male = list.filter((r) => r.gender === '남').length
    const ages = list.map((r) => 2026 - Number(r.birth.slice(0, 4)))
    const avg = ages.length ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10 : 0
    out['m-1-8'] = [
      R('dm-18-1', {
        kind: '등급별',
        count: String(list.length),
        rate: '100%',
        memo: [...byGrade.entries()].map(([g, n]) => `${g} ${n}명`).join(' · '),
      }),
      R('dm-18-2', { kind: '성별', count: String(list.length), rate: '100%', memo: `남 ${male}명 · 여 ${list.length - male}명` }),
      R('dm-18-3', { kind: '연령', count: String(list.length), rate: '100%', memo: `평균 ${avg}세 · 최고령 ${Math.max(...ages)}세` }),
      R('dm-18-4', {
        kind: '현황',
        count: String(list.length),
        rate: '100%',
        memo: s.residents.map((r) => `${r.name} ${r.status}`).slice(0, 5).join(' · ') + (s.residents.length > 5 ? ' 외' : ''),
      }),
    ]
  }

  /* 1-9 수급자 외출·외박 리포트 — 1-5 기록에서 그대로 만든다 */
  out['m-1-9'] = (s.records['m-1-5'] ?? []).map((rec, i) =>
    R(`dm-19-${i + 1}`, {
      name: rec.rid ? nameOf(s, rec.rid) : '—',
      kind: rec.values.kind ?? '',
      outDate: rec.values.outDate ?? '',
      backDate: rec.values.backDate || '미복귀',
      place: rec.values.place || rec.values.hospital || '—',
    }),
  )

  /* 1-10 수급자 월별 통계 — 입소일 기준 누적 현원 */
  {
    const months = Array.from({ length: 11 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)
    let cur = 0
    out['m-1-10'] = months.map((m, i) => {
      const inn = s.residents.filter((r) => r.admitDate.startsWith(m)).length
      cur += inn
      const outN = s.residents.filter((r) => r.status === '퇴소' && r.admitDate.startsWith(m)).length
      return R(`dm-110-${i + 1}`, {
        month: m,
        in: inn,
        out: outN,
        current: cur - outN,
        memo: inn ? `신규 입소 ${inn}명` : '변동 없음',
      })
    })
  }

  /* 1-11 수급자 호전현황(관절·욕창) */
  out['m-1-11'] = jointRecoveryDemo(t)

  /* 1-12 연계기록지 제공(발송) 리포트 */
  out['m-1-12'] = [
    R('dm-112-1', { date: d(-9), name: '어1', kind: '요양병원', method: '팩스', result: '발송 완료' }),
    R('dm-112-2', { date: d(-6), name: '어4', kind: '보건소', method: '우편', result: '발송 완료' }),
    R('dm-112-3', { date: d(-2), name: '어6', kind: '요양병원', method: '방문 전달', result: '발송 완료' }),
  ]

  /* ── 2 요양 급여제공 ──────────────────────────────────────── */

  /* 2-1-1 통합식사도움기록 */
  out['m-2-1-1'] = [
    R('dm-211-1', { date: d(-1), form: '일반식', amount: '2/3', help: '부분 도움', memo: '저작 곤란으로 잘게 다져 제공' }),
    R('dm-211-2', { date: d(-1), form: '당뇨식', amount: '전량', help: '자립', memo: '식후 혈당 148mg/dL' }),
    R('dm-211-3', { date: d(-2), form: '경관식', amount: '500mL', help: '전적 도움', memo: 'L-tube 4회 분할 제공' }),
  ]

  /* 2-1-3 요양급여 특이사항 관리 */
  out['m-2-1-3'] = [
    R('dm-213-1', { date: d(-1), kind: '신체', content: '야간에 2회 화장실 이동 시 부축 필요', action: '침상 난간 상시 올림, 야간 순회 2시간 간격', author: '직4' }),
    R('dm-213-2', { date: d(-2), kind: '식사', content: '점심 식사량 1/2로 감소', action: '간식 추가 제공, 3일간 식사량 관찰', author: '직5' }),
    R('dm-213-3', { date: d(-4), kind: '정서', content: '가족 면회 후 일시적 불안 호소', action: '보호자 통화 연결, 정서지원 프로그램 참여', author: '직7' }),
  ]

  /* 2-1-4 식사(간식) 선호도 조사 및 반영 */
  out['m-2-1-4'] = [
    R('dm-214-1', { date: d(-18), food: '된장찌개', prefer: '선호', reflect: '주 2회 식단 반영', author: '직7' }),
    R('dm-214-2', { date: d(-18), food: '생선구이', prefer: '보통', reflect: '주 1회 유지', author: '직7' }),
    R('dm-214-3', { date: d(-18), food: '우유', prefer: '비선호', reflect: '두유로 대체 제공', author: '직7' }),
  ]

  /* 2-2 집중배설관찰 기록 */
  /* 2-2 배설 관찰 기록 — 2-1 화면의 「배설 관찰 기록」 카드와 같은 값(수급자별) */
  out['m-2-2'] = list.flatMap((r) => [
    RR(`dm-22-${r.id}-1`, r.id, { date: d(-1), time: '06:20', urine: '정상', stool: '1회', character: '무름', author: '직4' }),
    RR(`dm-22-${r.id}-2`, r.id, { date: d(-1), time: '14:10', urine: '정상', stool: '없음', character: '—', author: '직6' }),
    RR(`dm-22-${r.id}-3`, r.id, { date: d(-2), time: '21:40', urine: '감소', stool: '1회', character: '경결', author: '직5' }),
  ])

  /* 2-1 주간 특이사항 및 조치사항 — 원본 요양기록지 맨 아래 칸(수급자·주 단위) */
  const week = startOfWeek(t)
  out['care-week'] = list.slice(0, 2).map((r, i) =>
    RR(`cw|${r.id}|${week}`, r.id, {
      week,
      note:
        i === 0
          ? '목욕 후 어지럼 호소 — 30분 휴식, 활력 안정 확인. 배설 1회(무름)로 기저귀 교환 및 피부 관찰.'
          : '저녁 식사량 감소(1/2) — 죽으로 변경 제공, 다음 날 섭취량 확인. 야간 수면 양호.',
    }),
  )

  /* 2-3 목욕일정 및 제공현황 */
  out['m-2-3'] = [
    R('dm-23-1', { day: '월', time: '10:00~11:00', provide: '제공 완료', author: '직4' }),
    R('dm-23-2', { day: '수', time: '10:00~11:00', provide: '제공 완료', author: '직5' }),
    R('dm-23-3', { day: '금', time: '14:00~15:00', provide: '제공 완료', author: '직6' }),
  ]

  /* 2-4 신체제재 기록 */
  out['m-2-4'] = [
    R('dm-24-1', { date: d(-6), reason: '낙상 위험(야간 자리에서 일어나려 함)', method: '침상 난간', from: '22:00', to: '06:00', observe: '30분 간격 상태 확인', agree: '보호자 동의 완료' }),
    R('dm-24-2', { date: d(-3), reason: '스스로 이동 중 넘어짐 반복', method: '보행벨트(보조)', from: '09:00', to: '17:00', observe: '이동 시 상시 동행', agree: '보호자 동의 완료' }),
  ]

  /* 2-5 요양/식사(조치사항)/화장실 리포트 */
  out['m-2-5'] = [
    R('dm-25-1', { date: d(-1), care: '세면·구강청결 도움', meal: '점심 2/3 섭취, 저녁 전량', toilet: '오전 2회·오후 1회', author: '직4' }),
    R('dm-25-2', { date: d(-1), care: '체위변경 2시간 간격', meal: '경관식 500mL', toilet: '유치도뇨 1,200mL', author: '직5' }),
    R('dm-25-3', { date: d(-2), care: '전신 목욕 제공', meal: '아침 1/2 섭취', toilet: '오전 1회', author: '직6' }),
  ]

  /* 2-6 목욕도움 리포트 */
  out['m-2-6'] = [
    R('dm-26-1', { date: d(-2), name: '어1', provide: '제공 완료', author: '직4' }),
    R('dm-26-2', { date: d(-2), name: '어3', provide: '제공 완료', author: '직5' }),
    R('dm-26-3', { date: d(-3), name: '어5', provide: '제공 완료', author: '직6' }),
  ]

  /* 2-7 체위변경 대상자 관리 리포트 — 욕창위험도 18점 이하 */
  {
    const rows: MenuRecord[] = []
    list.forEach((r, i) => {
      const a = assessOf(s, r.id)
      const total = a ? sumOf(BRADEN_ITEMS, a.pressure) : 0
      if (a && total > 0 && total <= 18) {
        rows.push(
          R(`dm-27-${i + 1}`, {
            name: r.name,
            score: `${total}점`,
            position: '2시간마다 체위변경',
            tool: total <= 12 ? '에어매트리스 · 쿠션' : '쿠션 · 보조 방석',
          }),
        )
      }
    })
    if (rows.length) out['m-2-7'] = rows
  }

  /* 2-8 집중배설관찰 리포트 */
  out['m-2-8'] = [
    R('dm-28-1', { date: d(-1), name: '어2', urine: '정상(4회)', stool: '1회' }),
    R('dm-28-2', { date: d(-1), name: '어7', urine: '감소(2회)', stool: '없음' }),
    R('dm-28-3', { date: d(-2), name: '어9', urine: '정상(5회)', stool: '2회' }),
  ]

  /* 2-9 급여제공 리포트 */
  out['m-2-9'] = [
    R('dm-29-1', { kind: '신체활동지원', count: '270', rate: '100%' }),
    R('dm-29-2', { kind: '식사 도움', count: '270', rate: '100%' }),
    R('dm-29-3', { kind: '배설 지원', count: '268', rate: '99%' }),
    R('dm-29-4', { kind: '목욕 서비스', count: '36', rate: '100%' }),
  ]

  /* 2-10 급여제공 서비스 집계 */
  out['m-2-10'] = [
    R('dm-210-1', { service: '세면·구강청결', count: '268', missing: '2' }),
    R('dm-210-2', { service: '체위변경', count: '196', missing: '4' }),
    R('dm-210-3', { service: '식사 도움', count: '270', missing: '0' }),
    R('dm-210-4', { service: '목욕', count: '36', missing: '0' }),
  ]

  /* ── 3 간호 급여제공 ──────────────────────────────────────── */

  /* 3-1-1 통합 간호관리 기록 */
  out['m-3-1-1'] = [
    R('dm-311-1', { date: d(-1), item: '활력징후', content: '혈압 128/78 · 맥박 72 · 체온 36.6℃', author: '직3' }),
    R('dm-311-2', { date: d(-1), item: '투약', content: '처방 8종 오전분 투약 완료', author: '직3' }),
    R('dm-311-3', { date: d(-3), item: '상처관리', content: '천골부 1단계 욕창 드레싱 교체', author: '직3' }),
  ]

  /* 3-1-2 수급자 체중 관리 */
  out['m-3-1-2'] = [
    R('dm-312-1', { date: d(-12), weight: '54.2', change: '-0.8kg', memo: '식사량 감소 · 영양 관찰' }),
    R('dm-312-2', { date: d(-10), weight: '61.5', change: '+0.3kg', memo: '유지' }),
    R('dm-312-3', { date: d(-9), weight: '48.7', change: '-1.1kg', memo: '단백질 보충 간식 추가' }),
  ]

  /* 3-1-3 구강상태 점검관리 */
  out['m-3-1-3'] = [
    R('dm-313-1', { date: d(-7), denture: '하악 부분틀니', item: '틀니 세척·잇몸 상태', action: '틀니 세정제 세척 교육, 잇몸 이상 없음', author: '직3' }),
    R('dm-313-2', { date: d(-7), denture: '없음', item: '구강 점막·치아 상태', action: '구강 건조 → 물섭취 권장', author: '직3' }),
    R('dm-313-3', { date: d(-8), denture: '상악 총틀니', item: '틀니 밀착도', action: '틀니 조정 의뢰 안내', author: '직3' }),
  ]

  /* 3-1-4 응급상황 기록(필요시) */
  out['m-3-1-4'] = [
    R('dm-314-1', { date: `${d(-11)} 03:40`, situation: '야간 호흡곤란 호소, 산소포화도 88%', action: '산소 2L 적용, 체위 상승', report: '당직 간호사 보고 · 보호자 통화', author: '직3' }),
    R('dm-314-2', { date: `${d(-22)} 15:10`, situation: '식사 중 사레들림', action: '즉시 식사 중단, 기도 확인', report: '보호자 안내 후 경과 관찰', author: '직4' }),
  ]

  /* 3-4 욕창발생 위험 수급자 평가현황 */
  {
    const rows: MenuRecord[] = []
    list.forEach((r, i) => {
      const a = assessOf(s, r.id)
      const total = a ? sumOf(BRADEN_ITEMS, a.pressure) : 0
      if (a && total > 0 && total <= 18) {
        rows.push(R(`dm-34-${i + 1}`, { name: r.name, score: `${total}점`, site: '천골부·발뒤꿈치', state: total <= 12 ? '1단계 발생 · 간호 중' : '발생 없음' }))
      }
    })
    if (rows.length) out['m-3-4'] = rows
  }

  /* 3-5 배설관리/비위관/도뇨관 관리 리포트 */
  out['m-3-5'] = [
    R('dm-35-1', { name: '어5', kind: '유치도뇨관', date: d(-9), content: '카테터 교환 · 소변 양상 맑음, 1,200mL' }),
    R('dm-35-2', { name: '어8', kind: '비위관(L-tube)', date: d(-6), content: '고정 상태 양호 · 경관식 500mL 제공' }),
    R('dm-35-3', { name: '어2', kind: '배설 관찰', date: d(-3), content: '변비 경향 → 복부 마사지·수분 섭취 권장' }),
  ]

  /* 3-6 통합 간호제공 리포트 */
  out['m-3-6'] = [
    R('dm-36-1', { kind: '활력징후 측정', count: '270', memo: '1일 1회 · 이상 수치 3건 보고' }),
    R('dm-36-2', { kind: '투약', count: '264', memo: '처방 변경 2건 반영' }),
    R('dm-36-3', { kind: '상처·욕창 간호', count: '84', memo: '2일 1회 드레싱' }),
  ]

  /* 3-7 욕창간호 제공 리포트 */
  out['m-3-7'] = [
    R('dm-37-1', { date: d(-1), name: '어1', care: '천골부 1단계 드레싱 · 체위변경', author: '직3' }),
    R('dm-37-2', { date: d(-3), name: '어4', care: '발뒤꿈치 보호 쿠션 적용', author: '직3' }),
    R('dm-37-3', { date: d(-5), name: '어7', care: '피부 건조 관리 · 보습제 도포', author: '직4' }),
  ]

  /* ── 4 물리(작업)치료 ─────────────────────────────────────── */

  out['m-4-3'] = [
    R('dm-43-1', { date: d(-1), name: '어2', method: '관절가동범위 운동(PROM)', minutes: '30' }),
    R('dm-43-2', { date: d(-1), name: '어5', method: '근력 강화 운동', minutes: '30' }),
    R('dm-43-3', { date: d(-2), name: '어7', method: '보행 훈련', minutes: '20' }),
  ]
  out['m-4-4'] = [
    R('dm-44-1', { date: d(0), name: '어2', method: '관절가동범위 운동', time: '10:00' }),
    R('dm-44-2', { date: d(0), name: '어5', method: '근력 강화 운동', time: '11:00' }),
    R('dm-44-3', { date: d(1), name: '어7', method: '보행 훈련', time: '14:00' }),
  ]

  /* ── 5 프로그램 급여제공 ──────────────────────────────────── */

  out['m-5-1-1'] = [
    R('dm-511-1', { name: '강사1', kind: '외부강사', field: '인지미술', contact: '010-0000-1001', active: '활동 중' }),
    R('dm-511-2', { name: '봉사1', kind: '자원봉사자', field: '음악활동(노래)', contact: '010-0000-1002', active: '활동 중' }),
    R('dm-511-3', { name: '봉사2', kind: '자원봉사자', field: '이미용', contact: '010-0000-1003', active: '활동 중' }),
  ]

  /* 그룹 편성은 5-1 일지의 참여 그룹(A·B·C)과 같은 사람으로 맞춰 둔다 — 두 화면이 어긋나지 않게 */
  out['m-5-3'] = list.map((r, i) =>
    R(`dm-53-${i + 1}`, {
      group: i < 3 ? 'A그룹' : i < 6 ? 'B그룹' : 'C그룹',
      name: r.name,
      date: d(-45),
      memo: i < 3 ? '인지기능 유지 대상' : i < 6 ? '일상생활동작 훈련 대상' : '와상·기능회복 대상',
    }),
  )

  out['m-5-4'] = s.programs.slice(0, 5).map((p, i) =>
    R(`dm-54-${i + 1}`, { program: p.name, type: p.type, minutes: p.minutes, place: p.place, prep: p.prep }),
  )

  out['m-5-6'] = [
    R('dm-56-1', { period: `${t.slice(0, 4)}년 12월`, subject: '겨울 실내 신체활동', content: '실내 볼링·풍선 배구로 상지 기능 유지, 주 3회', author: '직7' }),
    R('dm-56-2', { period: `${t.slice(0, 4)}년 12월`, subject: '회상 요법(겨울 추억)', content: '사진 카드·음악을 활용한 회상 활동, 주 2회', author: '직7' }),
    R('dm-56-3', { period: `${t.slice(0, 4)}년 12월`, subject: '송년 행사', content: '보호자 초청 소규모 발표회 및 다과', author: '직7' }),
  ]

  {
    const rows: MenuRecord[] = []
    list.slice(0, 5).forEach((r, i) => {
      const logs = Object.values(s.programLogs).filter((l) => l.done && (l.participants ?? []).includes(r.id))
      rows.push(R(`dm-57-${i + 1}`, { name: r.name, program: '인지·신체 프로그램', count: String(Math.max(6, logs.length + 6)), rate: `${Math.max(60, Math.min(100, 60 + logs.length * 4))}%` }))
    })
    out['m-5-7'] = rows
  }

  out['m-5-8'] = [
    R('dm-58-1', { date: d(-1), program: '인지미술', lead: '강사1', count: '5' }),
    R('dm-58-2', { date: d(-2), program: '음악활동', lead: '봉사1', count: '6' }),
    R('dm-58-3', { date: d(-3), program: '신체활동', lead: '직7', count: '7' }),
  ]

  out['m-5-9'] = [
    R('dm-59-1', { date: d(-45), group: 'A그룹', before: '—', after: '신규 배정' }),
    R('dm-59-2', { date: d(-20), group: 'B그룹', before: 'A그룹', after: 'B그룹(기능저하)' }),
  ]

  out['m-5-10'] = [
    R('dm-510-1', { date: d(0), name: '어1', program: '인지미술', time: '10:00' }),
    R('dm-510-2', { date: d(0), name: '어3', program: '인지미술', time: '10:00' }),
    R('dm-510-3', { date: d(1), name: '어5', program: '신체활동', time: '14:00' }),
  ]

  /* ── 7 본인부담금관리 ─────────────────────────────────────── */

  const chargeRows = [
    R('dm-71-1', { month, amount: '4020000', state: '청구 완료', author: '직2' }),
    R('dm-71-2', { month: '2026-10', amount: '4020000', state: '수납 완료', author: '직2' }),
    R('dm-71-3', { month: '2026-09', amount: '3920000', state: '수납 완료', author: '직2' }),
  ]
  out['m-7-1'] = chargeRows
  out['m-7-2'] = [
    R('dm-72-1', { month: '2026-10', amount: '4020000', date: d(-18), memo: '계좌 입금 확인' }),
    R('dm-72-2', { month: '2026-09', amount: '3920000', date: d(-48), memo: '계좌 입금 확인' }),
  ]
  out['m-7-2-1'] = [
    R('dm-721-1', { year: '2026', name: '어1', amount: '4820000', memo: '연말정산 의료비 자료(보호자 요청)' }),
    R('dm-721-2', { year: '2026', name: '어4', amount: '3960000', memo: '연말정산 의료비 자료' }),
  ]
  out['m-7-3'] = [
    R('dm-73-1', { month, unpaid: '438000', due: d(5), action: '1차 안내 문자 발송', state: '납부 예정' }),
    R('dm-73-2', { month: '2026-10', unpaid: '0', due: d(-10), action: '완납', state: '완료' }),
  ]
  out['m-7-4'] = [
    R('dm-74-1', { bank: '○○은행', account: '000-000-000001', start: '2026-02-01', state: '이체 중' }),
    R('dm-74-2', { bank: '△△은행', account: '000-000-000002', start: '2026-05-01', state: '이체 중' }),
  ]
  out['m-7-5'] = [
    R('dm-75-1', { date: d(-3), kind: '카드 간편결제', amount: '438000', state: '결제 완료' }),
    R('dm-75-2', { date: d(-33), kind: '계좌 간편결제', amount: '446000', state: '결제 완료' }),
  ]
  out['m-7-6'] = list.slice(0, 6).map((r, i) =>
    R(`dm-76-${i + 1}`, { month, name: r.name, amount: String(438000 + (i % 3) * 30000) }),
  )
  out['m-7-7'] = list.slice(0, 6).map((r, i) =>
    R(`dm-77-${i + 1}`, { date: d(-18), name: r.name, amount: String(402000 + (i % 2) * 30000) }),
  )
  out['m-7-8'] = list.slice(0, 6).map((r, i) =>
    R(`dm-78-${i + 1}`, { date: d(-18), name: r.name, amount: String(402000 + (i % 2) * 30000) }),
  )
  out['m-7-9'] = [
    R('dm-79-1', { date: d(-3), kind: '수납', amount: '438000', memo: '카드 간편결제' }),
    R('dm-79-2', { date: d(-33), kind: '수납', amount: '446000', memo: '계좌 입금' }),
    R('dm-79-3', { date: d(-45), kind: '환불', amount: '62000', memo: '외박 일수 정산 환불' }),
  ]

  /* ── 8 직원관리 ───────────────────────────────────────────── */

  out['m-8-6-1'] = [
    R('dm-861-1', { date: d(-30), staff: '직4', course: '요양보호사 보수교육(집합)', hours: '8', state: '이수 완료' }),
    R('dm-861-2', { date: d(-30), staff: '직5', course: '요양보호사 보수교육(집합)', hours: '8', state: '이수 완료' }),
    R('dm-861-3', { date: d(-14), staff: '직6', course: '요양보호사 보수교육(온라인)', hours: '4', state: '이수 완료' }),
  ]

  out['m-8-7'] = [
    R('dm-87-1', { date: d(-16), name: '봉사1', content: '노래·음악 프로그램 진행 보조', hours: '2' }),
    R('dm-87-2', { date: d(-9), name: '봉사2', content: '이미용(머리 손질) 봉사', hours: '3' }),
    R('dm-87-3', { date: d(-2), name: '봉사1', content: '말벗·산책 동행', hours: '2' }),
  ]

  out['m-8-10'] = s.staff.map((st, i) =>
    R(`dm-810-${i + 1}`, { staff: st.id, role: rolesTextOf(st), join: st.hireDate, state: '재직' }),
  )

  out['m-8-11'] = s.staff.map((st, i) =>
    R(`dm-811-${i + 1}`, { staff: st.id, count: String(180 + ((i * 37) % 120)), memo: '담당 업무 기록 건수(월)' }),
  )

  out['m-8-12'] = s.staff.map((st, i) =>
    R(`dm-812-${i + 1}`, { staff: st.id, year: '2026', total: '15', used: String(4 + (i % 6)), remain: String(15 - (4 + (i % 6))) }),
  )

  /* ── 9 기초설정 및 운영관리 ───────────────────────────────── */

  out['m-9-1-1'] = [
    R('dm-911-1', { kind: '공통코드', code: 'CD01', name: '정상', memo: '기본 상태 코드' }),
    R('dm-911-2', { kind: '공통코드', code: 'CD02', name: '외출중', memo: '외출·외박 시 자동 적용' }),
    R('dm-911-3', { kind: '평가척도', code: 'SC01', name: '낙상위험도(허헌식)', memo: '연 1회 사정' }),
    R('dm-911-4', { kind: '평가척도', code: 'SC02', name: '욕창위험도(Braden)', memo: '18점 이하 체위변경 대상' }),
  ]

  out['m-9-2'] = [
    R('dm-92-1', { room: '101호 1인실', beds: '1', use: '사용 중', memo: '어1' }),
    R('dm-92-2', { room: '201호 2인실', beds: '2', use: '사용 중', memo: '어2 · 어3' }),
    R('dm-92-3', { room: '202호 2인실', beds: '2', use: '사용 중', memo: '어4 · 어5' }),
    R('dm-92-4', { room: '301호 1인실', beds: '1', use: '여유', memo: '입소 대기 배정 가능' }),
  ]

  out['m-9-3'] = [
    R('dm-93-1', { kind: '장기요양', item: '시설급여 3~5등급(1일)', price: '82000', date: '2026-01-01' }),
    R('dm-93-2', { kind: '장기요양', item: '치매가산(1일)', price: '10000', date: '2026-01-01' }),
    R('dm-93-3', { kind: '비급여', item: '상급침실료(2인실)', price: '300000', date: '2026-01-01' }),
  ]

  out['m-9-4'] = [
    R('dm-94-1', { date: d(-8), kind: '이용연장', amount: '8200000', state: '완료' }),
    R('dm-94-2', { date: d(-1), kind: '월 이용료 결제', amount: '8200000', state: '완료' }),
  ]

  out['m-9-5'] = [
    R('dm-95-1', { kind: 'CCTV', item: '공용복도·식당', content: 'CCTV 8대 정상 작동 · 녹화 30일 보관', date: d(-5), author: '직2' }),
    R('dm-95-2', { kind: '차량', item: '기관 차량', content: '정기 점검 및 소독 실시', date: d(-12), author: '직2' }),
    R('dm-95-3', { kind: '비품', item: '휠체어·보행기', content: '비품 12종 안전 점검, 파손 없음', date: d(-18), author: '직1' }),
    R('dm-95-4', { kind: '특별침실', item: '301호', content: '감염병 의심자 격리 운영 기준 비치', date: d(-25), author: '직3' }),
  ]

  out['m-9-6'] = Array.from({ length: 11 }, (_, i) =>
    R(`dm-96-${i + 1}`, { year: '2026', month: `${i + 1}월`, amount: String(3880000 + (i % 3) * 60000), memo: i === 10 ? '11월분 청구' : '정상 수납' }),
  )

  /* ── 10 부가서비스 ────────────────────────────────────────── */

  out['m-10-1'] = [
    R('dm-101-1', { date: d(-2), kind: '안내', target: '보1', content: '12월 프로그램 일정 및 면회 안내', result: '발송 성공' }),
    R('dm-101-2', { date: d(-4), kind: '청구', target: '보4', content: '11월 본인부담금 납부 안내', result: '발송 성공' }),
    R('dm-101-3', { date: d(-6), kind: '생일', target: '보7', content: '어르신 생신 축하 안내', result: '발송 성공' }),
  ]

  out['m-10-2'] = [
    R('dm-102-1', { date: d(-2), target: '보1', period: '2026-10', result: '발송 완료' }),
    R('dm-102-2', { date: d(-2), target: '보4', period: '2026-10', result: '발송 완료' }),
  ]

  out['m-10-2-1'] = [
    R('dm-1021-1', { date: d(-20), target: '전체 보호자', kind: '수가 변경', result: '발송 완료' }),
    R('dm-1021-2', { date: d(-50), target: '전체 보호자', kind: '급여량 변경', result: '발송 완료' }),
  ]

  out['m-10-3'] = list.slice(0, 4).map((r, i) =>
    R(`dm-103-${i + 1}`, { date: `${d(-(i + 1))} ${10 + i}:2${i}`, name: r.name, guardian: guardianOf(s, r.id), menu: '2-1 요양급여제공 기록' }),
  )

  out['m-10-5'] = [
    R('dm-105-1', { item: '기관 소개', state: '사용', memo: '기관 정보·오시는 길' }),
    R('dm-105-2', { item: '프로그램 안내', state: '사용', memo: '월간 프로그램 게시' }),
    R('dm-105-3', { item: '보호자 게시판', state: '미사용', memo: '준비 중' }),
  ]

  out['m-10-6'] = list.slice(0, 5).map((r, i) =>
    R(`dm-106-${i + 1}`, { name: r.name, guardian: guardianOf(s, r.id), phone: phoneOf(s, r.id), state: i < 4 ? '초대 완료' : '초대 대기' }),
  )

  out['m-10-8'] = [
    R('dm-108-1', { tag: '야간-1', place: '101호·201호', memo: '야간 순회 체크 대상' }),
    R('dm-108-2', { tag: '야간-2', place: '202호·301호', memo: '야간 순회 체크 대상' }),
    R('dm-108-3', { tag: '화장실', place: '공용 화장실', memo: '2시간 간격 확인' }),
  ]

  out['m-10-9'] = [
    R('dm-109-1', { date: d(-2), kind: '문자', target: '보1', result: '성공 1건' }),
    R('dm-109-2', { date: d(-4), kind: '문자', target: '보4', result: '성공 1건' }),
    R('dm-109-3', { date: d(-9), kind: '이메일', target: '보7', result: '성공 1건' }),
  ]

  /* ── 11 직원 급여관리 ─────────────────────────────────────── */

  out['m-11-1'] = s.staff.map((st, i) => {
    const base = 2100000 + (i % 4) * 120000
    const allow = 150000 + (i % 3) * 30000
    const deduct = 180000 + (i % 3) * 12000
    return R(`dm-111-${i + 1}`, {
      staff: st.id,
      month: '2026-11',
      base,
      allow,
      deduct,
      net: base + allow - deduct,
    })
  })

  out['m-11-2'] = s.staff.map((st, i) =>
    R(`dm-112-${i + 1}`, { staff: st.id, year: '2026', accrued: String(1200000 + i * 90000), paid: '0', memo: '퇴직 시 정산 예정' }),
  )

  out['m-11-3'] = s.staff.map((st, i) =>
    R(`dm-113-${i + 1}`, { staff: st.id, start: st.hireDate, wage: String(2300000 + (i % 4) * 120000), kind: '월급제' }),
  )

  out['m-11-4'] = [
    R('dm-114-1', { kind: '수당', item: '직책수당', rate: '100,000원', memo: '시설장·팀장 적용' }),
    R('dm-114-2', { kind: '수당', item: '가족수당', rate: '20,000원/인', memo: '부양가족 기준' }),
    R('dm-114-3', { kind: '공제', item: '국민연금', rate: '4.5%', memo: '보수월액 기준' }),
    R('dm-114-4', { kind: '공제', item: '건강보험', rate: '3.545%', memo: '보수월액 기준' }),
  ]

  out['m-11-5'] = [10, 11].map((m, i) =>
    R(`dm-115-${i + 1}`, { year: '2026', month: `${m}월`, revenue: String(20200000 + i * 300000), labor: String(9200000 + i * 100000), rate: `${Math.round(((9200000 + i * 100000) / (20200000 + i * 300000)) * 1000) / 10}%` }),
  )

  out['m-11-6'] = s.staff.map((st, i) => {
    const total = 2250000 + (i % 4) * 120000
    return R(`dm-116-${i + 1}`, { month: '2026-11', staff: st.id, total: String(total), tax: String(Math.round(total * 0.012)) })
  })

  /* ── 12 재무회계 ──────────────────────────────────────────── */

  out['m-12-8'] = [
    R('dm-128-1', { account: '장기요양급여수입', date: d(-2), summary: '11월분 공단 급여비용 입금', debit: '0', credit: '15840000', balance: '15840000' }),
    R('dm-128-2', { account: '급식비', date: d(-1), summary: '12월 1주 식재료 구입', debit: '1280000', credit: '0', balance: '1280000' }),
    R('dm-128-3', { account: '관리운영비', date: d(-4), summary: '전기요금 납부', debit: '860000', credit: '0', balance: '860000' }),
  ]

  /* 수급자별로 여는 메뉴는 어르신 전원에게 샘플을 하나씩 둔다 —
   * 오른쪽 수급자 선택을 바꿔도 빈 표가 보이지 않게. */
  const residentKeys = new Set(NAV.flatMap((g) => g.items).filter((i) => i.resident).map((i) => i.key))
  /* 1-11 호전현황은 수급자별 표가 아니라 여러 어르신의 기록을 한 표에 모은 리포트다 — 복제하지 않는다 */
  const NO_EXPAND = new Set(['m-1-11'])
  for (const key of Object.keys(out)) {
    if (!residentKeys.has(key) || NO_EXPAND.has(key)) continue
    const base = out[key]
    const rows: MenuRecord[] = []
    list.forEach((r, ri) => {
      base.slice(0, 2).forEach((tpl, ti) => {
        const values = { ...tpl.values }
        if ('name' in values) values.name = r.name
        if ('weight' in values) values.weight = String(Math.round((r.weight + (ti === 0 ? 0 : -0.6)) * 10) / 10)
        if ('account' in values) values.account = `000-000-0000${String(ri + 1).padStart(2, '0')}`
        if ('amount' in values && key === 'm-7-1') values.amount = String(402000 + (ri % 3) * 30000)
        if ('amount' in values && key === 'm-7-2') values.amount = String(402000 + (ri % 2) * 30000)
        rows.push({ id: `${tpl.id}-${r.id}`, rid: r.id, values })
      })
    })
    out[key] = rows
  }

  return out
}

/**
 * 저장본에 빈 메뉴 샘플을 보탠다.
 *  · 기록이 하나라도 있는 메뉴는 손대지 않는다(사용자가 입력한 값 보호).
 *  · 이미 같은 id가 있으면 건너뛴다.
 */
export function mergeDemoRecords(records: AppState['records'], s: AppState): AppState['records'] {
  const demo = demoRecords(s)
  const out = { ...records }
  for (const [key, rows] of Object.entries(demo)) {
    if (out[key]?.length) continue
    out[key] = rows
  }
  return out
}
