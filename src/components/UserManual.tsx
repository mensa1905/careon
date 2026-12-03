import { useState } from 'react'
import { useStore } from '../lib/store'
import { Badge, Btn, Icon, Modal } from './ui'
import { cn } from '../lib/cn'
import type { ScreenKey } from '../lib/types'

/* ────────────────────────────────────────────────────────────
 * 인앱 사용 매뉴얼 — 케어포의 [매뉴얼] 자리
 *  · 상단 [사용 매뉴얼]을 누르면 탭형 설명서가 뜬다.
 *  · 처음 시작 · 기록 작성/서명 · 하루 마감/결재/공용 태블릿 · 개인편철 · 평가자 열람 · 직책별 권한 6장.
 *  · 각 장의 메뉴 번호를 누르면 그 화면으로 바로 간다(설명서와 화면이 같은 번호).
 * ──────────────────────────────────────────────────────────── */

type Tab = 'start' | 'record' | 'closing' | 'binder' | 'viewer' | 'perm'

const TABS: { k: Tab; label: string; hint: string }[] = [
  { k: 'start', label: '① 처음 시작', hint: '로그인 · 첫 화면' },
  { k: 'record', label: '② 기록 작성·서명', hint: '2-1 · 3-1 · 서명' },
  { k: 'closing', label: '③ 하루 마감·결재·태블릿', hint: '2-8 · 7-9 · PIN' },
  { k: 'binder', label: '③ 개인편철 1-1', hint: '입소 서류 6단계' },
  { k: 'viewer', label: '④ 평가자 열람모드', hint: '공단 제출 화면' },
  { k: 'perm', label: '⑤ 직책별 권한', hint: '5-4 권한표' },
]

export function UserManualButton() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('start')
  const { go } = useStore()

  const jump = (screen: ScreenKey) => {
    setOpen(false)
    go(screen)
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="사용 매뉴얼 — 처음 시작·기록·편철·평가자 열람·권한"
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 text-[12px] font-semibold text-ink-600 transition hover:border-brand-300 hover:bg-brand-50/60 hover:text-brand-800"
      >
        <Icon.doc className="h-3.5 w-3.5 text-brand-600" />
        <span className="hidden 2xl:inline">사용 매뉴얼</span>
        <span className="grid h-4 w-4 place-items-center rounded-full bg-brand-500 text-[9px] font-extrabold text-white">?</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="xl"
        title={
          <span className="flex items-center gap-2">
            케어온 사용 매뉴얼
            <Badge tone="gray">시제품 · 가상 데이터</Badge>
          </span>
        }
        sub="처음 시작부터 기록·서명·평가자 열람까지, 지금 화면에서 바로 눌러 볼 수 있게 정리했습니다."
        footer={
          <>
            <span className="mr-auto text-[11px] text-ink-400">메뉴 번호를 누르면 그 화면으로 이동합니다.</span>
            <Btn onClick={() => setOpen(false)}>닫기</Btn>
          </>
        }
      >
        <div className="grid gap-3 lg:grid-cols-[190px_minmax(0,1fr)]">
          <div className="flex gap-1 overflow-x-auto rounded-xl bg-ink-50 p-1 lg:flex-col lg:overflow-visible">
            {TABS.map((t) => (
              <button
                key={t.k}
                onClick={() => setTab(t.k)}
                className={cn(
                  'shrink-0 rounded-lg px-2.5 py-2 text-left transition',
                  tab === t.k ? 'bg-white shadow-sm ring-1 ring-brand-200' : 'hover:bg-white/70',
                )}
              >
                <span className={cn('block text-[12.5px] font-bold', tab === t.k ? 'text-brand-800' : 'text-ink-700')}>{t.label}</span>
                <span className="hidden text-[10.5px] text-ink-400 lg:block">{t.hint}</span>
              </button>
            ))}
          </div>

          <div className="min-h-[320px] max-h-[62vh] overflow-y-auto pr-1 text-[12.5px] leading-relaxed text-ink-700">
            {tab === 'start' ? <StartTab jump={jump} /> : null}
            {tab === 'record' ? <RecordTab jump={jump} /> : null}
            {tab === 'closing' ? <ClosingTab jump={jump} /> : null}
            {tab === 'binder' ? <BinderTab jump={jump} /> : null}
            {tab === 'viewer' ? <ViewerTab /> : null}
            {tab === 'perm' ? <PermTab jump={jump} /> : null}
          </div>
        </div>
      </Modal>
    </>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <span className="mt-[2px] grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-500 text-[10.5px] font-extrabold text-white">{n}</span>
      <div className="min-w-0">
        <div className="font-bold text-ink-900">{title}</div>
        <div className="text-ink-600">{children}</div>
      </div>
    </div>
  )
}

function Jump({ to, label, jump }: { to: ScreenKey; label: string; jump: (s: ScreenKey) => void }) {
  return (
    <button onClick={() => jump(to)} className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-brand-200 bg-brand-50 px-1.5 py-[1px] text-[11.5px] font-bold text-brand-800 hover:bg-brand-100">
      {label} <Icon.chevron className="h-2.5 w-2.5" />
    </button>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <div className="mt-2 rounded-lg border border-warn-200 bg-warn-50 px-2.5 py-2 text-[11.5px] leading-relaxed text-warn-800">{children}</div>
}

function ClosingTab({ jump }: { jump: (s: ScreenKey) => void }) {
  return (
    <div className="space-y-3">
      <h4 className="text-[14px] font-extrabold text-ink-900">하루 마감 · 전자결재 · 공용 태블릿</h4>
      <Step n={1} title="하루 마감 (2-8)">
        <Jump to="closing" label="2-8 하루 마감" jump={jump} />에서 어르신별 오늘 필수 기록(2-1 요양 · 3-1 간호 · 활력 · 2-6 체위 · 3-2 투약 · 2-2 식이 ·
        2-4 배설 · 2-3 구강)을 확인합니다. 빈칸이 없으면 <b>[확인하고 마감]</b>, 빈칸 없는 어르신은 <b>[빈칸 없는 N명 모두 마감]</b>으로 한 번에 닫습니다.
      </Step>
      <Step n={2} title="빈칸이 있을 때">
        빨간 <b>빠짐</b> 줄에서 <b>[담당자에게 요청]</b>(받을 직원 + 메모), <b>[대리 입력(사유)]</b>, <b>[사유 남기고 마감]</b>(예: 외박) 가운데 하나를 고릅니다.
        요청을 받은 직원은 로그인하면 화면 맨 위 <b>빠진 기록 요청 N건</b> 띠를 보고, 누르면 그 어르신 기록으로 바로 갑니다.
      </Step>
      <Step n={3} title="한 달 마감표">
        <b>[한 달]</b> 탭은 어르신 × 날짜 표입니다. <b>✓</b> 마감 · 빨간 숫자 = 그날 빈칸 수 · <b>✉</b> 요청함 · <b>·</b> 미마감. 칸을 누르면 그날 하루 마감으로 갑니다.
        마감을 풀어야 하면 [마감 해제]에 사유를 적습니다 — 사유는 <b>[변경 이력]</b>에 남습니다.
      </Step>
      <Step n={4} title="전자결재 (7-9)">
        <Jump to="approval" label="7-9 전자결재" jump={jump} />는 <b>작성 → 검토 → 승인/반려</b> 순서입니다. 홈 <b>내 업무</b>에 내가 검토·승인할 서류와 반려된 서류가 뜹니다.
        검토가 끝나야 승인할 수 있고, 반려할 때는 사유를 적어 작성자에게 돌려보냅니다. 결재선(검토·승인 직책)은 [결재선] 탭에서 정합니다.
      </Step>
      <Step n={5} title="공용 태블릿 PIN">
        헤더 <b>공용 태블릿</b> → <b>모드 켜기</b> → 잠금 화면에서 <b>이름 → 4~6자리 PIN</b>. 5분 동안 조작이 없으면 저절로 잠깁니다.
        시연 기본 PIN은 <b>1234</b>(조리원1은 PIN 없음)이고, 내 PIN은 같은 창에서 만들고 바꿉니다.
      </Step>
      <Note>활력징후 입력칸의 흐린 숫자는 지난번 측정값(직전 값)입니다. 정상범위를 벗어나면 저장 전부터 <b>정상범위 밖 — 확인 필요</b> 배지가 붙습니다.</Note>
    </div>
  )
}

function StartTab({ jump }: { jump: (s: ScreenKey) => void }) {
  return (
    <div className="space-y-3">
      <h4 className="text-[14px] font-extrabold text-ink-900">처음 시작 — 휴대폰 번호로 들어오기</h4>
      <Step n={1} title="로그인">
        대표(원장)가 <Jump to="staff" label="5-1 직원 정보관리" jump={jump} />에 직원을 등록하면, 직원은 <b>5-1에 등록된 휴대폰 번호</b>와 기본 비밀번호로
        로그인합니다. 아이디·비밀번호 로그인도 함께 됩니다.
      </Step>
      <Step n={2} title="첫 화면 = 일일현황판">
        <Jump to="home" label="홈" jump={jump} />에서 오늘 입소 인원·근무자·식단·프로그램·누락 기록·인수인계를 한 장으로 봅니다. 오른쪽 위
        <b> 사용 매뉴얼</b>은 언제든 이 창을 엽니다.
      </Step>
      <Step n={3} title="기관 정보와 직인">
        대표는 <Jump to="m-9-1" label="7-1 시설정보설정" jump={jump} />에서 기관명·대표자·시설장·주소·직인을 등록합니다. 직인은 계약서·회의록·공문 출력에
        자동으로 날인됩니다.
      </Step>
      <Step n={4} title="직원과 근무표">
        <Jump to="staff" label="5-1 직원 정보관리" jump={jump} />에 서명을 등록하고, <Jump to="shift" label="5-2 근무일정표" jump={jump} />에 월 근무를 편성하면 2-1 작성자 후보와
        5-3 출퇴근·8 급여 계산에 그대로 이어집니다. 5.직원관리 메뉴는 <b>5-1 직원 정보 · 5-2 근무일정표 · 5-3 출퇴근 및 근무관리 · 5-4 직책별 권한 설정</b> 네 가지입니다
        (회의록·교육일지·연간관리현황 등은 평가 매뉴얼의 지표에서 바로 엽니다).
      </Step>
      <Note>이 시제품은 브라우저에 저장됩니다 — 기록·입력값은 localStorage, 사진·PDF 같은 첨부는 IndexedDB(careon_files)에 보관하고 화면에는 가벼운 참조만 남깁니다. 실제 개인정보·실제 서류는 넣지 말고, 화면의 가상 자료(어1~어9)로 먼저 익혀 주세요.</Note>
    </div>
  )
}

function RecordTab({ jump }: { jump: (s: ScreenKey) => void }) {
  return (
    <div className="space-y-3">
      <h4 className="text-[14px] font-extrabold text-ink-900">기록 작성과 서명 — 조회 ↔ 수정 두 모드</h4>
      <Step n={1} title="조회 모드에서 바로 찍기">
        문서 화면은 처음에 <b>조회 모드</b>입니다. 표·칸 안의 버튼을 한 번 누르면 수정 모드로 바뀌며 그 값이 찍히고, 아래 <b>[저장]</b>을 누르면
        반영됩니다. 글자를 칠 때도 자동으로 수정 모드가 됩니다.
      </Step>
      <Step n={2} title="요양보호사 — 2-1~2-7 요양급여 기록">
        <Jump to="care" label="2-1 요양급여제공 기록" jump={jump} />에서 월~일 주간 표의 요일 칸 버튼을 눌러 제공 여부를 찍습니다. 위쪽 <b>수급자 상태</b> 카드는
        모바일에서 접혀 있고 <b>[상세 펼치기]</b>로 엽니다. 3-1 간호기록의 혈압·체온·투약은 <b>[건강·간호 자동 연계]</b>로 같은 주에 채워집니다.<br />
        요양기록지 뒷면의 기록지는 <Jump to="care-diet" label="2-2 식이형태 및 섭취량" jump={jump} /> ·
        <Jump to="care-oral" label="2-3 구강관리" jump={jump} /> ·
        <Jump to="care-excretion" label="2-4 배설관찰기록" jump={jump} /> ·
        <Jump to="care-bath" label="2-5 목욕기록" jump={jump} /> ·
        <Jump to="care-position" label="2-6 체위변경기록" jump={jump} />(15일·16일 두 장) ·
        <Jump to="care-night" label="2-7 야간 순찰 기록" jump={jump} /> 화면에서 원본 양식 그대로 적습니다. 2-6·2-7과 <Jump to="kitchen-daily" label="4-1 조리실 일일 위생점검" jump={jump} />은
        모바일에서 <b>하루씩 골라 큰 버튼으로 찍는</b> 화면으로 바뀌어 가로 스크롤 없이 입력합니다.
      </Step>
      <Step n={3} title="간호조무사 — 3-1 간호일지 · 3-2 투약 · 3-3 의료서비스">
        <Jump to="nurse" label="3-1 간호급여제공기록" jump={jump} />에서 주간 간호·활력·배설·호흡·통증, 체중·구강·응급을 적고 담당자·확인자(시설장) 서명까지 한 번에 인쇄합니다.
        투약은 <Jump to="nurse-med" label="3-2 투약기록" jump={jump} />에서 상세 투약정보(시간대별 개수·처방과)를 한 번 등록하면 1일~말일 개수가 자동으로 채워지고, 투약시간은 그날 실제 시각을 적습니다.
        계약의사·병의원 진료는 <Jump to="nurse-clinic" label="3-3 의료서비스제공기록" jump={jump} />에 날짜·진료구분·병원·사유로 남깁니다.
        욕창 고위험 관찰은 <Jump to="nurse-pressure" label="3-4" jump={jump} />, 유치도뇨관은 <Jump to="nurse-foley" label="3-5" jump={jump} />,
        욕창 발생 뒤의 관리·처치는 <Jump to="nurse-wound" label="3-6 욕창발생 관리 및 처치 기록" jump={jump} />에서 부위·사진·깊이·배액·냄새·처치를 남깁니다.
      </Step>
      <Step n={4} title="서명 — 직원은 자동, 보호자는 링크">
        직원 서명은 <Jump to="staff" label="5-1" jump={jump} />에 등록한 서명이 결재란에 자동으로 들어갑니다. 보호자 서명은
        <Jump to="sign" label="10-12 전자서명" jump={jump} />에서 <b>[서명 요청]</b>을 보내고, 보호자가 휴대폰 링크에서 서명하면 문서에 기입됩니다.
      </Step>
      <Step n={5} title="월 단위·기간 출력">
        각 문서의 <b>[월간 기록지]</b>·<b>[기간 출력]</b>으로 한 달 또는 시작일~종료일을 골라 출력합니다. 상단 <b>기간 출력</b>은 여러 기록을 한 번에
        모아 인쇄합니다.
      </Step>
      <Note>3-7 감염병 건강진단·3-8 진단서·혈액검사 결과서 등 의료서류는 입소일 이전(당일 포함)까지 받아 두면 정상이고, 입소일 이후로 들어가면 빨간 경고가 뜹니다. 3-9-1~4 간호통합사정(낙상·욕창·인지·간호사정)과 1-1-4 욕구사정은 기본값이 입소일입니다.</Note>
    </div>
  )
}

function BinderTab({ jump }: { jump: (s: ScreenKey) => void }) {
  return (
    <div className="space-y-3">
      <h4 className="text-[14px] font-extrabold text-ink-900">개인편철 — 어르신 한 분 = 서류철 한 권</h4>
      <p>
        <Jump to="binder" label="1-1 수급자 개인 편철" jump={jump} />의 6단계 순서가 곧 입소 서류 순서입니다. 단계를 누르면 본문·작성·전자서명이 한 화면에서
        이어집니다.
      </p>
      <div className="overflow-hidden rounded-xl border border-ink-200">
        {[
          ['1-1-1', '입소 계약서', '일일 수가·본인부담률·보호자 동의란 — 6 본인부담금 청구의 기준'],
          ['1-1-2', '표준장기요양이용계획서·인정서', '공단 인정서 파일 + 표준 이용계획 요약'],
          ['1-1-3', '각종 서약서 및 동의서', '개인정보·초상권·응급이송·CCTV·수급자 제재 설명서 + 제재 기록 · 상호협력 동의서'],
          ['1-1-4', '종합적 욕구사정', '낙상·욕창·인지 + 11영역 욕구사정(작성일 기본=입소일)'],
          ['1-1-5', '급여제공계획 및 변경내역', '필요영역별 계획·변경 이력·보호자 동의'],
          ['1-1-6', '급여제공 결과평가', '반기 결과평가와 계획 반영 확인'],
        ].map(([no, name, desc]) => (
          <div key={no} className="flex gap-2 border-b border-ink-100 px-2.5 py-1.5 last:border-0">
            <span className="num w-[46px] shrink-0 text-[11px] font-bold text-brand-700">{no}</span>
            <span className="min-w-0">
              <b className="text-[12px] text-ink-800">{name}</b>
              <span className="block text-[11px] text-ink-500">{desc}</span>
            </span>
          </div>
        ))}
      </div>
      <Note>편철을 다 채운 뒤 <b>[편철 일괄 출력]</b>을 누르면 표지·목차와 6단계 서류가 한 번에 인쇄됩니다. 실제 서류 파일은 회원사가 직접 올리는 구조입니다.</Note>
    </div>
  )
}

function ViewerTab() {
  return (
    <div className="space-y-3">
      <h4 className="text-[14px] font-extrabold text-ink-900">평가자 열람모드 — 공단 평가 담당자에게 보여 주는 화면</h4>
      <Step n={1} title="켜기">
        대표(원장)가 평가 매뉴얼의 <b>[평가자 열람모드]</b>로 켭니다. 켜 두면 로그아웃과 무관하게 정해진 시각까지 유지되고, 업무 메뉴·계정 전환·수정·삭제·
        내부 메모는 보이지 않습니다.
      </Step>
      <Step n={2} title="보이는 것">
        평가 대상 기간(2026-01-01 ~ 2027-12-31)의 <b>확정 자료</b>만 지표별로 보입니다. 지표를 누르면 근거 서류가 열리고, <b>[기간 일괄 보기]</b>로
        시작일~종료일 전체 서류를 한 번에 출력할 수 있습니다.
      </Step>
      <Step n={3} title="끄기">
        종료는 <b>대표(원장) 비밀번호</b>로만 됩니다. 평가자가 보는 동안에는 화면 주소·뒤로가기로 빠져나가지 못하게 고정됩니다.
      </Step>
      <Note>열람모드는 제출용이므로 시제품 안내 문구·가상 표시가 일반 화면과 다르게 나옵니다. 실제 평가 제출 전에는 실서버 전환과 권한 잠금(RLS)이 필요합니다.</Note>
    </div>
  )
}

function PermTab({ jump }: { jump: (s: ScreenKey) => void }) {
  return (
    <div className="space-y-3">
      <h4 className="text-[14px] font-extrabold text-ink-900">직책별 권한 — 최소 권한이 원칙</h4>
      <p>
        <Jump to="perms" label="5-4 직책별 권한 설정" jump={jump} />은 <b>대표(원장)</b>만 엽니다. 문서 × 직책 표에서 조회·작성·본인수정·타인수정을
        따로 켜고 끕니다.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          ['대표(원장)', '전체 조회·작성·수정·권한 설정·평가자 열람모드'],
          ['시설장', '대부분 조회, 자기 문서 작성·수정. 권한 설정은 불가'],
          ['사회복지사', '수급자·기초평가·상담·급여제공계획·결과평가'],
          ['간호조무사', '간호일지·투약·욕창·활력, 2-1 건강·간호 자동 연계'],
          ['요양보호사', '2-1 요양급여 기록·식사·상담·프로그램 기록'],
          ['조리원', '식단·조리실 관리일지·식사 기록'],
        ].map(([role, desc]) => (
          <div key={role} className="rounded-lg border border-ink-200 bg-white px-2.5 py-2">
            <b className="text-[12px] text-ink-800">{role}</b>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-500">{desc}</span>
          </div>
        ))}
      </div>
      <Note>권한이 없으면 화면에 «접근 권한이 없습니다»가 뜨고, 버튼은 잠깁니다. 직원이 퇴사하면 5-1에서 <b>계정 잠금</b>을 켜 즉시 차단합니다.</Note>
    </div>
  )
}
