import { useEffect, useMemo, useRef, useState } from 'react'
import { NAV, navOf, ALL_ITEMS, type NavGroup } from '../data/catalog'

/** 좌측 대분류 번호 — 내부 id 대신 표시 번호(라벨 앞 숫자)를 쓴다 */
const groupNo = (g: NavGroup) => g.label.split('.')[0]
import { useStore } from '../lib/store'
import { computeEvalStatus, summarize, activeEvalItems } from '../lib/evalStatus'
import { cn } from '../lib/cn'
import { Icon, Modal, Btn } from './ui'
import { access, hasRole, isCeoLogin, meOf, roleLabel } from '../lib/permissions'
import { activeOrgOf, orgCodeText, orgTypeShort } from '../lib/orgs'
import { featureOn, groupOn } from '../lib/service'
import { SupportPanel } from './Accounts'

/* ───────── 좌측 대분류·하위 메뉴 사이드바 (케어포 메뉴 번호 그대로) ───────── */
export function Sidebar({
  onNavigate,
  onClose,
  className,
}: {
  onNavigate?: () => void
  onClose?: () => void
  className?: string
}) {
  const { screen, go, state } = useStore()
  const isHome = screen === 'home'
  const current = isHome ? null : navOf(screen)
  const [openIds, setOpenIds] = useState<string[]>(current ? [current.group.id] : [])
  const [q, setQ] = useState('')
  const [heldOpen, setHeldOpen] = useState<string[]>([])
  const [helpOpen, setHelpOpen] = useState(false)
  const navRef = useRef<HTMLElement | null>(null)
  const org = activeOrgOf(state)
  const evalMenuOn = featureOn(state, 'evalPrep')
  const query = q.trim()

  /* 화면이 바뀌면 그 대분류는 항상 펼쳐 둔다 */
  const currentGroupId = current?.group.id
  useEffect(() => {
    if (!currentGroupId) return
    setOpenIds((prev) => (prev.includes(currentGroupId) ? prev : [...prev, currentGroupId]))
  }, [currentGroupId])

  /* 활성 항목이 사이드바 밖으로 나가 있으면 보이게 스크롤 */
  useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('[data-active="1"]')
    el?.scrollIntoView({ block: 'nearest' })
  }, [screen])

  /* 직책 권한: 열람 권한이 없는 메뉴는 목록에서 감춘다(지금 화면은 예외) */
  const allowed = (key: string) => screen === key || access(state, key).canView
  /* 2026-12-05 사용자 지시 — 7번 기초설정 및 운영관리는 관리자(대표·시설장)만 본다.
   *  일반 직원(요양보호사·간호조무사·조리원 등)은 5-5 「내 건강·근골격계 자가 문진」을 쓴다. */
  const manager = hasRole(meOf(state), '대표') || hasRole(meOf(state), '시설장') || isCeoLogin(state)
  const groups = useMemo(() => {
    /* 볼 수 있는 항목이 하나도 없는 대분류는 머리줄만 남기지 않고 통째로 감춘다
     *  — 직책 전용 메뉴가 '0개'로 비어 보이지 않게. */
    const base = NAV.map((g) => ({ ...g, items: g.items.filter((it) => !it.hidden && allowed(it.key)) }))
      .filter((g) => g.items.length > 0)
      .filter((g) => manager || g.id !== '7')
      /* 본사가 서비스 제어에서 끈 대분류는 회원사 화면에서 통째로 감춘다 */
      .filter((g) => groupOn(state, g.id))
    if (!query) return base
    return base
      .map((g) => ({ ...g, items: g.items.filter((it) => `${it.no} ${it.label} ${it.desc} ${g.full}`.includes(query)) }))
      .filter((g) => g.items.length > 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, state.permMatrix, state.session, screen])

  const searching = query.length > 0
  const toggle = (id: string) =>
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]))
  const toggleHeld = (id: string) =>
    setHeldOpen((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]))

  const select = (key: Parameters<typeof go>[0]) => {
    go(key)
    onNavigate?.()
  }

  const total = ALL_ITEMS.filter((i) => !i.hidden).length
  const prep = useMemo(() => summarize(computeEvalStatus(state), activeEvalItems(state)), [state])

  return (
    <aside className={cn('flex h-full w-[232px] shrink-0 flex-col border-r border-hq-800 bg-hq-800 text-hq-100', className)}>
      <div className="px-2 pb-1 pt-2">
        <div className="mb-1 flex items-center gap-1.5 px-1">
          <span className="text-[12px] font-extrabold tracking-tight text-white">케어온</span>
          <span className="rounded bg-brand-400 px-1 py-[1px] text-[9px] font-extrabold tracking-wide text-hq-900">CareOn</span>
          <span className="ml-auto max-w-[104px] truncate text-[9.5px] font-medium text-hq-300" title={org ? `${org.name} · ${orgTypeShort(org.type)} · ${orgCodeText(org.code)}` : undefined}>
            {org?.name ?? '아름다운요양원'}
          </span>
        </div>
        <button
          onClick={() => {
            go('home')
            onNavigate?.()
          }}
          title="일일 현황(홈)"
          className={cn(
            'flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[12px] font-bold transition',
            isHome
              ? 'border-brand-400 bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(47,203,116,0.25)]'
              : 'border-white/10 bg-white/[0.03] text-hq-100 hover:border-white/25 hover:bg-white/10 hover:text-white',
          )}
        >
          <Icon.monitor className={cn('h-4 w-4', isHome ? 'text-brand-300' : 'text-hq-400')} />
          일일 현황판
          {isHome ? <Icon.check className="ml-auto h-3.5 w-3.5 text-brand-300" /> : null}
        </button>

        {evalMenuOn ? (
        <button
          onClick={() => {
            go('evalPrep')
            onNavigate?.()
          }}
          title="평가 매뉴얼 — 기관 유형별 지표 기준·배점·증빙"
          className={cn(
            'mt-1.5 flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[12px] font-bold transition',
            screen === 'evalPrep'
              ? 'border-manual-300/70 bg-manual-700 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
              : 'border-white/10 bg-white/[0.03] text-hq-100 hover:border-white/25 hover:bg-white/10 hover:text-white',
          )}
        >
          <Icon.doc className={cn('h-4 w-4', screen === 'evalPrep' ? 'text-manual-100' : 'text-manual-300')} />
          평가 매뉴얼
          <span className="num ml-auto rounded bg-brand-400 px-1.5 py-[1px] text-[10.5px] font-extrabold text-hq-900">
            {prep.pct}%
          </span>
        </button>
        ) : null}
      </div>

      <div className="flex items-center justify-between px-3 pb-1 pt-1">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-hq-300">
          <Icon.grid className="h-3.5 w-3.5" />
          업무 메뉴
        </div>
        <div className="flex items-center gap-1">
          <span className="num rounded-md bg-white/10 px-1.5 py-[1px] text-[10px] font-bold text-hq-300">{total}</span>
          {onClose ? (
            <button
              onClick={onClose}
              className="grid h-6 w-6 place-items-center rounded-md text-hq-300 hover:bg-white/10 hover:text-white lg:hidden"
              title="메뉴 닫기"
            >
              <Icon.close className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="px-2.5 pb-2 pt-1">
        <div className="relative">
          <Icon.search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-hq-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="메뉴 검색 (1-1-4, 상담, 근무…)"
            className="w-full rounded-lg border border-white/15 bg-white/5 py-1 pl-7 pr-6 text-[11.5px] font-medium text-white placeholder:text-hq-300 focus:border-brand-400 focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-brand-400/30"
          />
          {q ? (
            <button
              onClick={() => setQ('')}
              className="absolute right-1.5 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded text-hq-300 hover:bg-white/10 hover:text-white"
              title="지우기"
            >
              <Icon.close className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      </div>

      <nav ref={navRef} className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {groups.map((g) => {
          const expanded = searching || openIds.includes(g.id)
          const isCurrent = g.id === currentGroupId
          /* 보류 · 보관 서식 — 당장 안 쓰는 항목은 맨 아래 접어 둔다(삭제 아님) */
          const rows = searching ? g.items : g.items.filter((it) => !it.held)
          const heldRows = searching ? [] : g.items.filter((it) => it.held)
          const heldOn = heldOpen.includes(g.id) || (!!current && g.items.some((it) => it.held && it.key === screen))

          const rowOf = (it: NavGroup['items'][number], i: number) => {
            const on = it.key === screen
            /* 3단 하부 메뉴(1-1-1 …)는 한 칸 밀고 세로 가이드선 + └ 로 상위 메뉴의 하부임을 눈으로 보이게 한다 */
            /* 상위 메뉴가 같은 묶음 안에 앞서 있을 때만 하부로 들여쓴다 */
            const parentNo = it.no.split('-').slice(0, -1).join('-')
            const sub =
              it.no.split('-').length >= 3 && rows.slice(0, i).some((x) => x.no === parentNo)
            const kids = g.items.filter((x) => x.no.startsWith(`${it.no}-`)).length
            const btn = (
              <button
                key={it.key}
                data-active={on ? '1' : undefined}
                onClick={() => select(it.key)}
                title={`${it.no} ${it.label} — ${it.desc}`}
                className={cn(
                  'relative flex w-full items-start gap-1.5 rounded-lg py-[4px] pr-1.5 text-left transition',
                  sub ? 'pl-1' : 'pl-2',
                  it.key === 'evalPrep'
                    ? on
                      ? 'bg-manual-700 font-bold text-white'
                      : 'font-semibold text-manual-200 hover:bg-white/10 hover:text-white'
                    : on
                      ? 'bg-white/10 font-bold text-white'
                      : cn('text-hq-200 hover:bg-white/10 hover:text-white', kids > 0 && 'font-bold text-hq-100', it.held && 'text-hq-400'),
                )}
              >
                {on ? (
                  <span
                    className={cn(
                      'absolute top-[6px] bottom-[6px] w-[3px] rounded-full',
                      sub ? '-left-[5px]' : '-left-[10px]',
                      it.key === 'evalPrep' ? 'bg-manual-300' : 'bg-brand-400',
                    )}
                  />
                ) : null}
                {sub ? <span className="mt-[2px] shrink-0 text-[10px] leading-none text-hq-500">└</span> : null}
                <span
                  className={cn(
                    'num shrink-0 font-bold',
                    sub ? 'w-[33px] pt-[1px] text-[9px]' : 'w-[29px] text-[10px]',
                    on ? (it.key === 'evalPrep' ? 'text-manual-100' : 'text-brand-300') : it.key === 'evalPrep' ? 'text-manual-300' : 'text-hq-300',
                  )}
                >
                  {it.no}
                </span>
                <span
                  className={cn(
                    'min-w-0 flex-1 whitespace-normal break-keep leading-[1.35]',
                    sub ? 'text-[10.5px]' : 'pt-[1px] text-[12px]',
                    on ? 'font-bold' : sub ? 'font-medium' : 'font-semibold',
                  )}
                >
                  {it.label}
                </span>
                {on ? <Icon.check className={cn('h-3 w-3 shrink-0', it.key === 'evalPrep' ? 'text-manual-100' : 'text-brand-300')} /> : null}
              </button>
            )
            return sub ? <div key={it.key} className="ml-3 border-l border-white/10 pl-[3px]">{btn}</div> : btn
          }

          return (
            <div key={g.id} className="mb-[3px]">
              <button
                onClick={() => (searching ? undefined : toggle(g.id))}
                className={cn(
                  'flex w-full items-center gap-2 rounded-xl px-2 py-[5px] text-left transition',
                  isCurrent && !expanded ? 'bg-white/10' : 'hover:bg-white/5',
                )}
                title={g.label}
              >
                <span
                  className={cn(
                    'num grid h-[20px] w-[20px] shrink-0 place-items-center rounded-[6px] text-[10.5px] font-extrabold',
                    isCurrent ? 'bg-brand-400 text-hq-900' : 'bg-white/10 text-hq-300',
                  )}
                >
                  {groupNo(g)}
                </span>
                <span
                  className={cn(
                    'min-w-0 flex-1 truncate text-[12px] font-bold',
                    isCurrent ? 'text-white' : 'text-hq-100',
                  )}
                >
                  {g.full}
                </span>
                <span className={cn('num text-[10px] font-bold', isCurrent ? 'text-brand-300' : 'text-hq-300')}>
                  {g.items.length}
                </span>
                {searching ? null : (
                  <Icon.chevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 transition-transform',
                      isCurrent ? 'text-brand-300' : 'text-hq-400',
                      expanded ? 'rotate-0' : '-rotate-90',
                    )}
                  />
                )}
              </button>

              {expanded ? (
                <div className="ml-[18px] mt-[1px] space-y-[1px] border-l border-white/10 pl-[9px]">
                  {rows.map((it, i) => rowOf(it, i))}

                  {heldRows.length ? (
                    <div className="mt-[3px] border-t border-dashed border-white/15 pt-[3px]">
                      <button
                        onClick={() => toggleHeld(g.id)}
                        title="지금은 쓰지 않는 서식 — 지우지 않고 여기에 모아 둡니다"
                        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-[4px] text-left text-[10.5px] font-bold text-hq-400 transition hover:bg-white/5 hover:text-hq-100"
                      >
                        <Icon.grid className="h-3 w-3" />
                        보류 · 보관 서식
                        <span className="num rounded bg-white/10 px-1 text-[9.5px] font-bold text-hq-200">{heldRows.length}</span>
                        <Icon.chevronDown className={cn('ml-auto h-3 w-3 transition-transform', heldOn ? 'rotate-0' : '-rotate-90')} />
                      </button>
                      {heldOn ? <div className="mt-[1px] space-y-[1px] opacity-90">{heldRows.map((it, i) => rowOf(it, i))}</div> : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        })}

        {!groups.length ? (
          <div className="px-3 py-8 text-center text-[12px] text-hq-400">일치하는 메뉴가 없습니다.</div>
        ) : null}
      </nav>

      <div className="shrink-0 border-t border-white/10 px-3 py-2.5">
        <button
          onClick={() => setHelpOpen(true)}
          className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[11.5px] font-bold text-hq-100 transition hover:border-brand-400/70 hover:bg-white/10 hover:text-white"
          title="고객지원 — 본사 원격 지원 동의·문의"
        >
          <Icon.bell className="h-3.5 w-3.5" /> 고객지원 · 본사 문의
        </button>
        <div className="text-center text-[10.5px] leading-relaxed text-hq-300">
          <span className="font-semibold text-hq-100">{org?.name ?? '아름다운요양원'} · 케어온 ERP</span>
          <br />
          {access(state, screen).roleText} 로그인{org ? ` · ${orgTypeShort(org.type)}` : ''}
        </div>
      </div>

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="고객지원 · 본사 문의"
        sub="운영사 케어온에 원격 지원을 요청하거나 문의를 남깁니다. 원격 지원은 이 기관이 허용한 경우에만 열립니다."
        size="lg"
        footer={<Btn onClick={() => setHelpOpen(false)}>닫기</Btn>}
      >
        <SupportPanel />
      </Modal>
    </aside>
  )
}
