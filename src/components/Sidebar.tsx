import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { NAV, navOf, ALL_ITEMS, SECTION_LABEL, type NavGroup } from '../data/catalog'

/** 좌측 대분류 번호 — 내부 id 대신 표시 번호(라벨 앞 숫자)를 쓴다 */
const groupNo = (g: NavGroup) => g.label.split('.')[0]
import { useStore } from '../lib/store'
import { computeEvalStatus, summarize, activeEvalItems } from '../lib/evalStatus'
import { cn } from '../lib/cn'
import { Icon, Modal, Btn } from './ui'
import { access, roleLabel } from '../lib/permissions'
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
  const groups = useMemo(() => {
    /* 볼 수 있는 항목이 하나도 없는 대분류는 머리줄만 남기지 않고 통째로 감춘다
     *  — 직책 전용 메뉴가 '0개'로 비어 보이지 않게. */
    const base = NAV.map((g) => ({ ...g, items: g.items.filter((it) => !it.hidden && allowed(it.key)) }))
      .filter((g) => g.items.length > 0)
      /* 본사가 서비스 제어에서 끈 대분류는 회원사 화면에서 통째로 감춘다 */
      .filter((g) => groupOn(state, g.id))
    if (!query) return base
    return base
      .map((g) => ({ ...g, items: g.items.filter((it) => `${it.no} ${it.label} ${it.desc} ${g.full}`.includes(query)) }))
      .filter((g) => g.items.length > 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, state.permMatrix, state.session, screen])

  const hiddenCount = useMemo(
    () => NAV.reduce((n, g) => n + g.items.filter((it) => !it.hidden && !allowed(it.key)).length, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.permMatrix, state.session, screen, state.activeOrg, state.hq?.service],
  )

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
    <aside className={cn('flex h-full w-[276px] shrink-0 flex-col border-r border-ink-200 bg-white', className)}>
      <div className="px-2.5 pb-1 pt-2.5">
        <div className="mb-1.5 flex items-center gap-1.5 px-1.5">
          <span className="text-[12.5px] font-extrabold tracking-tight text-ink-900">케어온</span>
          <span className="rounded bg-brand-50 px-1 py-[1px] text-[9px] font-extrabold tracking-wide text-brand-700">CareOn</span>
          <span className="ml-auto max-w-[104px] truncate text-[9.5px] font-medium text-ink-400" title={org ? `${org.name} · ${orgTypeShort(org.type)} · ${orgCodeText(org.code)}` : undefined}>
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
            'flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[12.5px] font-bold transition',
            isHome
              ? 'border-brand-300 bg-brand-50 text-brand-700 shadow-[inset_0_0_0_1px_rgba(3,199,90,0.12)]'
              : 'border-ink-200 bg-white text-ink-700 hover:border-brand-200 hover:bg-ink-50',
          )}
        >
          <Icon.monitor className={cn('h-4 w-4', isHome ? 'text-brand-600' : 'text-ink-400')} />
          일일 현황판
          {isHome ? <Icon.check className="ml-auto h-3.5 w-3.5 text-brand-600" /> : null}
        </button>

        {evalMenuOn ? (
        <button
          onClick={() => {
            go('evalPrep')
            onNavigate?.()
          }}
          title="평가 매뉴얼 — 기관 유형별 지표 기준·배점·증빙"
          className={cn(
            'mt-1.5 flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[12.5px] font-bold transition',
            screen === 'evalPrep'
              ? 'border-manual-800 bg-manual-800 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
              : 'border-manual-200 bg-manual-50 text-manual-800 hover:border-manual-400 hover:bg-manual-100',
          )}
        >
          <Icon.doc className={cn('h-4 w-4', screen === 'evalPrep' ? 'text-manual-100' : 'text-manual-600')} />
          평가 매뉴얼
          <span
            className={cn(
              'num ml-auto rounded px-1.5 py-[1px] text-[10.5px] font-extrabold',
              screen === 'evalPrep' ? 'bg-manual-100 text-manual-900' : 'bg-manual-100 text-manual-800',
            )}
          >
            {prep.pct}%
          </span>
        </button>
        ) : null}
      </div>

      <div className="flex items-center justify-between px-3.5 pb-1.5 pt-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-400">
          <Icon.grid className="h-3.5 w-3.5" />
          업무 메뉴
        </div>
        <div className="flex items-center gap-1">
          <span className="num rounded-md bg-ink-100 px-1.5 py-[1px] text-[10px] font-bold text-ink-500">{total}</span>
          {onClose ? (
            <button
              onClick={onClose}
              className="grid h-6 w-6 place-items-center rounded-md text-ink-400 hover:bg-ink-50 hover:text-ink-700 lg:hidden"
              title="메뉴 닫기"
            >
              <Icon.close className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="px-2.5 pb-2 pt-1">
        <div className="relative">
          <Icon.search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="메뉴 검색 (1-3, 상담, 근무…)"
            className="w-full rounded-lg border border-ink-200 bg-ink-50/60 py-1.5 pl-8 pr-7 text-[12px] font-medium placeholder:text-ink-400 focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          {q ? (
            <button
              onClick={() => setQ('')}
              className="absolute right-1.5 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded text-ink-400 hover:bg-ink-100 hover:text-ink-700"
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
          const showStages = g.stages !== false && !searching

          const rowOf = (it: NavGroup['items'][number], i: number) => {
            const on = it.key === screen
            const head = showStages && it.section && it.section !== rows[i - 1]?.section ? it.section : null
            /* 3단 하부 메뉴(1-1-1 …)는 한 칸 밀고 세로 가이드선 + └ 로 상위 메뉴의 하부임을 눈으로 보이게 한다 */
            /* 3단 번호라도 같은 묶음 안에 상위 메뉴가 앞서 있을 때만 하부로 들여쓴다
             * (2-1-4처럼 상위 2-1이 뒤 단계에 있는 항목은 들여쓰지 않는다) */
            const parentNo = it.no.split('-').slice(0, -1).join('-')
            const sub =
              it.no.split('-').length >= 3 &&
              rows.slice(0, i).some((x) => x.no === parentNo && (!showStages || x.section === it.section))
            const kids = g.items.filter((x) => x.no.startsWith(`${it.no}-`)).length
            const btn = (
              <button
                data-active={on ? '1' : undefined}
                onClick={() => select(it.key)}
                title={`${it.no} ${it.label} — ${it.desc}`}
                className={cn(
                  'relative flex w-full items-start gap-1.5 rounded-lg py-[5.5px] pr-1.5 text-left transition',
                  sub ? 'pl-1' : 'pl-2',
                  it.key === 'evalPrep'
                    ? on
                      ? 'bg-manual-700 font-bold text-white'
                      : 'bg-manual-50 font-semibold text-manual-800 hover:bg-manual-100'
                    : on
                      ? 'bg-brand-50 font-bold text-brand-700'
                      : cn('text-ink-600 hover:bg-ink-50 hover:text-ink-900', kids > 0 && 'font-bold text-ink-800', it.held && 'text-ink-500'),
                )}
              >
                {on ? (
                  <span
                    className={cn(
                      'absolute top-[6px] bottom-[6px] w-[3px] rounded-full',
                      sub ? '-left-[5px]' : '-left-[10px]',
                      it.key === 'evalPrep' ? 'bg-manual-600' : 'bg-brand-500',
                    )}
                  />
                ) : null}
                {sub ? <span className="mt-[2px] shrink-0 text-[10px] leading-none text-ink-300">└</span> : null}
                <span
                  className={cn(
                    'num shrink-0 font-bold',
                    sub ? 'w-[35px] pt-[1px] text-[9.5px]' : 'w-[31px] text-[10.5px]',
                    on ? (it.key === 'evalPrep' ? 'text-manual-100' : 'text-brand-600') : it.key === 'evalPrep' ? 'text-manual-500' : 'text-ink-400',
                  )}
                >
                  {it.no}
                </span>
                <span
                  className={cn(
                    'min-w-0 flex-1 whitespace-normal break-keep leading-[1.35]',
                    sub ? 'text-[11px]' : 'pt-[1px] text-[12.5px]',
                    on ? 'font-bold' : sub ? 'font-medium' : 'font-semibold',
                  )}
                >
                  {it.label}
                </span>
                {on ? <Icon.check className={cn('h-3 w-3 shrink-0', it.key === 'evalPrep' ? 'text-manual-100' : 'text-brand-600')} /> : null}
              </button>
            )
            return (
              <Fragment key={it.key}>
                {head ? (
                  <div className={cn('flex items-center gap-1.5 pb-[1px] pr-1', i === 0 ? 'pt-1' : 'pt-2')}>
                    <span className="text-[9.5px] font-extrabold tracking-tight text-ink-400">{SECTION_LABEL[head]}</span>
                    <span className="h-px min-w-0 flex-1 bg-ink-100" />
                  </div>
                ) : null}
                {sub ? <div className="ml-3 border-l border-ink-200 pl-[3px]">{btn}</div> : btn}
              </Fragment>
            )
          }

          return (
            <div key={g.id} className="mb-[3px]">
              <button
                onClick={() => (searching ? undefined : toggle(g.id))}
                className={cn(
                  'flex w-full items-center gap-2 rounded-xl px-2 py-[7px] text-left transition',
                  isCurrent && !expanded ? 'bg-brand-50' : 'hover:bg-ink-50',
                )}
                title={g.label}
              >
                <span
                  className={cn(
                    'num grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] text-[11px] font-extrabold',
                    isCurrent ? 'bg-brand-500 text-white' : 'bg-ink-100 text-ink-500',
                  )}
                >
                  {groupNo(g)}
                </span>
                <span
                  className={cn(
                    'min-w-0 flex-1 truncate text-[12.5px] font-bold',
                    isCurrent ? 'text-brand-800' : 'text-ink-800',
                  )}
                >
                  {g.full}
                </span>
                <span className={cn('num text-[10px] font-bold', isCurrent ? 'text-brand-500' : 'text-ink-300')}>
                  {g.items.length}
                </span>
                {searching ? null : (
                  <Icon.chevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 transition-transform',
                      isCurrent ? 'text-brand-500' : 'text-ink-400',
                      expanded ? 'rotate-0' : '-rotate-90',
                    )}
                  />
                )}
              </button>

              {expanded ? (
                <div className="ml-[18px] mt-[1px] space-y-[1px] border-l border-ink-100 pl-[9px]">
                  {rows.map((it, i) => rowOf(it, i))}

                  {heldRows.length ? (
                    <div className="mt-[3px] border-t border-dashed border-ink-200 pt-[3px]">
                      <button
                        onClick={() => toggleHeld(g.id)}
                        title="지금은 쓰지 않는 서식 — 지우지 않고 여기에 모아 둡니다"
                        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-[4px] text-left text-[10.5px] font-bold text-ink-400 transition hover:bg-ink-50 hover:text-ink-600"
                      >
                        <Icon.grid className="h-3 w-3" />
                        보류 · 보관 서식
                        <span className="num rounded bg-ink-100 px-1 text-[9.5px] font-bold text-ink-500">{heldRows.length}</span>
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
          <div className="px-3 py-8 text-center text-[12px] text-ink-400">일치하는 메뉴가 없습니다.</div>
        ) : null}
      </nav>

      <div className="shrink-0 border-t border-ink-100 px-3 py-2.5">
        <button
          onClick={() => setHelpOpen(true)}
          className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-[11.5px] font-bold text-ink-600 transition hover:border-brand-300 hover:text-brand-700"
          title="고객지원 — 본사 원격 지원 동의·문의"
        >
          <Icon.bell className="h-3.5 w-3.5" /> 고객지원 · 본사 문의
        </button>
        <div className="text-[10.5px] leading-relaxed text-ink-400">
          케어포·실버케어존 1~12 대분류 · {total}개 화면
          <br />
          {access(state, screen).roleText} 로그인 · 열람 권한 없는 메뉴 {hiddenCount}개 숨김
          <br />
          {org ? `${orgTypeShort(org.type)} · ${orgCodeText(org.code)}` : '시제품'} — 가상 데이터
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
