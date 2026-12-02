import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { Badge, Btn, Card, Icon, Inp, Modal } from './ui'
import { Area } from './ui'
import { PrintPage } from './PrintDocs'
import { CELL_LABEL as CELL_NAMES, DocApproval, PrintApproval, findDocSign } from './DocSign'
import { docKeyOfScreen } from '../lib/permissions'
import { getSignTarget, signSlotFor } from '../lib/signSlot'
import { todayISO } from '../lib/date'
import { cn } from '../lib/cn'
import type { AppState, MenuRecord } from '../lib/types'
import { currentMonth, currentYear, monthLabelOf, tierDocNumber, tierDocsOf, type TierDocCtx, type TierDocSpec, type TierSeed } from '../data/tierDocs'

export type { TierSeed } from '../data/tierDocs'

/* ────────────────────────────────────────────────────────────
 * 행정·계획·회의·교육 문서의 3단 공문
 *   ① 계획 공문 → ② 결과보고서 → ③ 결과공문
 *  · 각 장은 문서번호·수신·참조·제목·본문을 갖추고, 결재란은 서식 원본처럼
 *    인쇄물 상단 우측(담당 | 원장/시설장)에 들어간다.
 *  · 저장은 records['tierdocs'] 한 줄(문서키별)로 남겨 화면을 오가도 유지된다.
 *  · 화면별 문서 목록은 `data/tierDocs.ts`에 있고, 화면에는
 *    `<TierDocsForScreen screen="키" />` 한 줄로 붙인다(월간 문서는 달을 골라 쓴다).
 * ──────────────────────────────────────────────────────────── */

export type TierKey = 'plan' | 'report' | 'result'

const TIERS: { k: TierKey; label: string; short: string }[] = [
  { k: 'plan', label: '① 계획 공문', short: '계획' },
  { k: 'report', label: '② 결과보고서', short: '결과보고' },
  { k: 'result', label: '③ 결과공문', short: '결과공문' },
]

const ROW_HEAD = ['구분', '일시', '대상', '실시 내용', '참석', '비고']

function TierDocsView({
  docKey,
  no,
  title,
  label,
  seed,
  resultRows,
  periodLabel,
  offset = 0,
  monthly = false,
  month,
  onMonth,
}: {
  docKey: string
  no: string
  title: string
  label?: string
  seed: TierSeed
  resultRows?: (string | number)[][]
  periodLabel?: string
  offset?: number
  monthly?: boolean
  month?: string
  onMonth?: (v: string) => void
}) {
  const { state, update, setFlash, screen } = useStore()
  const { printDoc } = useStore()
  /* 결재란 — 3단 공문은 장(계획·결과보고·결과공문)마다 따로 결재한다.
   *  ① 이 카드에서 [결재·서명]으로 서명한 기록(tier:문서키 | 장)
   *  ② 없으면 화면 위 결재란(1-4·6-2처럼 화면 자체에 결재가 있는 경우)의 서명을 그대로 쓴다.
   * 화면 위에 결재란을 띄우지 않고, 인쇄물 상단 우측에만 서명과 함께 찍는다. */
  const pageKey = docKeyOfScreen(screen)
  const slot = signSlotFor(screen)
  const tierSignKey = `tier:${docKey}`
  const signFor = (t: TierKey, cell: 'staff' | 'head') =>
    findDocSign(state, tierSignKey, t, cell) ??
    findDocSign(state, slot?.docKey ?? pageKey, slot?.scope ?? 'all', cell)
  const approvalFor = (t: TierKey) => (
    <PrintApproval staffSign={signFor(t, 'staff')} headSign={signFor(t, 'head')} />
  )
  const recId = `tier-${docKey}`
  const row = (state.records?.['tierdocs'] ?? []).find((x) => x.id === recId)
  const [tab, setTab] = useState<TierKey>('plan')
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<MenuRecord | null>(null)
  /** 결재 창을 연 장 — 창을 연 뒤 아래 탭을 바꿔도 서명 대상이 흔들리지 않는다 */
  const [signTier, setSignTier] = useState<TierKey | null>(null)

  /* PC의 QR(#doc/…)로 휴대폰에서 들어오면 그 장의 결재 창을 바로 연다 */
  useEffect(() => {
    const t = getSignTarget()
    if (!t || t.screen !== screen || t.docKey !== tierSignKey) return
    if (t.scope !== 'plan' && t.scope !== 'report' && t.scope !== 'result') return
    setTab(t.scope)
    setSignTier(t.scope)
  }, [screen, tierSignKey])

  const year = currentYear()
  const monthKey = month ?? currentMonth()
  const ctx: TierDocCtx = { year, month: monthKey, monthLabel: monthLabelOf(monthKey) }
  const nums = {
    planNo: tierDocNumber(no, offset, ctx, monthly, 1),
    reportNo: tierDocNumber(no, offset, ctx, monthly, 2),
    resultNo: tierDocNumber(no, offset, ctx, monthly, 3),
  }
  const base = useMemo(
    () => ({
      ...nums,
      recipient: seed.recipient,
      planTitle: seed.planTitle,
      planBody: seed.planBody,
      reportTitle: seed.reportTitle,
      reportBody: seed.reportBody,
      resultTitle: seed.resultTitle,
      resultBody: seed.resultBody,
      ...(row?.values ?? {}),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [row, seed, no, year, monthKey],
  )
  const doc: Record<string, string> = draft ? { ...base, ...draft.values } : { ...base }
  const editing = !!draft

  const begin = () => setDraft({ id: recId, values: { ...base } })
  const save = () => {
    if (!draft) return
    update((d) => {
      d.records = d.records ?? {}
      const list = d.records['tierdocs'] ?? []
      const i = list.findIndex((x) => x.id === recId)
      if (i >= 0) list[i] = draft
      else list.unshift(draft)
      d.records['tierdocs'] = list
    })
    setDraft(null)
    setFlash(`${title} 3단 공문을 저장했습니다.`)
  }
  const set = (k: string, v: string) => setDraft((x) => (x ? { ...x, values: { ...x.values, [k]: v } } : x))

  const head = (t: TierKey): { noKey: string; titleKey: string; bodyKey: string; label: string; sub: string } => {
    const map = {
      plan: { noKey: 'planNo', titleKey: 'planTitle', bodyKey: 'planBody', label: '계획 공문', sub: `${periodLabel ?? ''} 계획` },
      report: { noKey: 'reportNo', titleKey: 'reportTitle', bodyKey: 'reportBody', label: '결과보고서', sub: `${periodLabel ?? ''} 실시 결과` },
      result: { noKey: 'resultNo', titleKey: 'resultTitle', bodyKey: 'resultBody', label: '결과공문', sub: `${periodLabel ?? ''} 결과 보고` },
    }[t]
    return map
  }

  const rowsForPrint = (t: TierKey) => (t === 'report' ? resultRows : undefined)

  const printTier = (t: TierKey) => {
    const h = head(t)
    const rows = rowsForPrint(t)
    printDoc(
      <PrintPage title={doc[h.titleKey] || h.label} sub={`${state.orgInfo.name} · 문서번호 ${doc[h.noKey]}`} seal={['org']} approval="top" approvalNode={approvalFor(t)}>
        <table className="w-full border-collapse text-[9.5px]">
          <tbody>
            <tr>
              <th className="w-[54px] border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">수신</th>
              <td className="border border-neutral-500 px-1.5 py-1">{doc.recipient || '—'}</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">참조</th>
              <td className="border border-neutral-500 px-1.5 py-1">시설장</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">제목</th>
              <td className="border border-neutral-500 px-1.5 py-1 font-semibold">{doc[h.titleKey] || h.label}</td>
            </tr>
            <tr>
              <th className="border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">시행</th>
              <td className="border border-neutral-500 px-1.5 py-1">{doc[h.noKey]} · {todayISO().replace(/-/g, '.')} · {state.orgInfo.name}</td>
            </tr>
          </tbody>
        </table>
        <div className="mt-3 whitespace-pre-wrap border-t border-neutral-400 pt-2 text-[9.5px] leading-[1.75]">{doc[h.bodyKey] || '—'}</div>
        {rows?.length ? (
          <table className="mt-2 w-full border-collapse text-[8.5px]">
            <thead>
              <tr className="bg-neutral-100">
                {rows[0].map((_, i) => (
                  <th key={i} className="border border-neutral-500 px-1 py-0.5 text-left">
                    {ROW_HEAD[i] ?? ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className="border border-neutral-500 px-1 py-0.5">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <div className="mt-8 text-center text-[10px]">
          <div className="font-bold">{state.orgInfo.name}장</div>
        </div>
      </PrintPage>,
    )
  }

  const printAll = () => {
    /* 세 장을 한 번의 인쇄로 — print-layer에 PrintPage 세 개를 세로로 쌓는다 */
    printDoc(
      <>
        {TIERS.map((t) => {
          const h = head(t.k)
          const rows = rowsForPrint(t.k)
          return (
            <PrintPage key={t.k} title={doc[h.titleKey] || h.label} sub={`${state.orgInfo.name} · 문서번호 ${doc[h.noKey]}`} seal={['org']} approval="top" approvalNode={approvalFor(t.k)}>
              <table className="w-full border-collapse text-[9.5px]">
                <tbody>
                  <tr>
                    <th className="w-[54px] border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">수신</th>
                    <td className="border border-neutral-500 px-1.5 py-1">{doc.recipient || '—'}</td>
                  </tr>
                  <tr>
                    <th className="border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">제목</th>
                    <td className="border border-neutral-500 px-1.5 py-1 font-semibold">{doc[h.titleKey] || h.label}</td>
                  </tr>
                  <tr>
                    <th className="border border-neutral-500 bg-neutral-100 px-1.5 py-1 text-left">시행</th>
                    <td className="border border-neutral-500 px-1.5 py-1">{doc[h.noKey]} · {todayISO().replace(/-/g, '.')}</td>
                  </tr>
                </tbody>
              </table>
              <div className="mt-3 whitespace-pre-wrap border-t border-neutral-400 pt-2 text-[9.5px] leading-[1.75]">{doc[h.bodyKey] || '—'}</div>
              {rows?.length ? (
                <table className="mt-2 w-full border-collapse text-[8.5px]">
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((c, j) => (
                          <td key={j} className="border border-neutral-500 px-1 py-0.5">
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              <div className="mt-8 text-center text-[10px] font-bold">{state.orgInfo.name}장</div>
            </PrintPage>
          )
        })}
      </>,
    )
  }

  const h = head(tab)
  return (
    <Card className="mb-3">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-2.5">
        <span className="text-[13px] font-bold text-ink-900">{label ?? '3단 공문'}</span>
        {label ? (
          <span className="rounded bg-ink-100 px-1.5 py-[1px] text-[10px] font-bold text-ink-500">3단 공문</span>
        ) : null}
        <span className="hidden text-[11px] text-ink-400 sm:inline">계획 공문 → 결과보고서 → 결과공문 · 결재란은 인쇄물 상단 우측</span>
        {monthly && onMonth ? (
          <label className="flex items-center gap-1">
            <span className="text-[11px] font-bold text-ink-500">귀속 월</span>
            <Inp type="month" value={month ?? currentMonth()} onChange={onMonth} className="h-7 w-[130px] py-0 text-[11.5px]" />
          </label>
        ) : null}
        <span className="ml-auto flex items-center gap-1.5">
          <Btn size="sm" onClick={printAll}>
            <Icon.print className="h-3.5 w-3.5" /> 3장 일괄 출력
          </Btn>
          {editing ? (
            <>
              <Btn size="sm" onClick={() => setDraft(null)}>
                취소
              </Btn>
              <Btn size="sm" variant="primary" onClick={save}>
                저장
              </Btn>
            </>
          ) : (
            <Btn size="sm" onClick={begin}>
              <Icon.pen className="h-3.5 w-3.5" /> 작성·수정
            </Btn>
          )}
          <Btn size="sm" variant="soft" onClick={() => setOpen((v) => !v)}>
            {open ? '접기' : '펼치기'}
          </Btn>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1 px-3 pt-2">
        {TIERS.map((t) => (
          <button key={t.k} onClick={() => setTab(t.k)} className={cn('tab', tab === t.k && 'tab-active')}>
            {t.label}
            {signFor(t.k, 'staff') || signFor(t.k, 'head') ? <span className="ml-1 text-brand-600">✓</span> : null}
          </button>
        ))}
        <Badge tone="gray" className="ml-1">
          {doc[h.noKey]}
        </Badge>
        <span className="ml-auto flex items-center gap-1.5">
          <Btn size="sm" variant="soft" onClick={() => setSignTier(tab)} title="이 장(계획·결과보고·결과공문)의 담당자·원장/시설장 결재">
            <Icon.pen className="h-3.5 w-3.5" /> 결재·서명
            <span
              className={cn(
                'num rounded px-1 text-[10px] font-extrabold',
                signFor(tab, 'staff') || signFor(tab, 'head') ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-500',
              )}
            >
              {(signFor(tab, 'staff') ? 1 : 0) + (signFor(tab, 'head') ? 1 : 0)}/2
            </span>
          </Btn>
        </span>
      </div>
      <div className="p-3">
        <div className={cn('grid gap-2', !open && 'sm:grid-cols-2')}>
          <label className="grid gap-1">
            <span className="text-[11px] font-bold text-ink-500">문서번호</span>
            <Inp value={doc[h.noKey]} onChange={(v) => editing && set(h.noKey, v)} disabled={!editing} />
          </label>
          <label className="grid gap-1">
            <span className="text-[11px] font-bold text-ink-500">수신</span>
            <Inp value={doc.recipient} onChange={(v) => editing && set('recipient', v)} disabled={!editing} />
          </label>
          <label className="grid gap-1 sm:col-span-2">
            <span className="text-[11px] font-bold text-ink-500">제목</span>
            <Inp value={doc[h.titleKey]} onChange={(v) => editing && set(h.titleKey, v)} disabled={!editing} />
          </label>
          <label className="grid gap-1 sm:col-span-2">
            <span className="text-[11px] font-bold text-ink-500">본문</span>
            {editing ? (
              <Area value={doc[h.bodyKey]} onChange={(v) => set(h.bodyKey, v)} rows={open ? 12 : 5} />
            ) : (
              <div className={cn('whitespace-pre-wrap rounded-lg border border-ink-200 bg-ink-50/40 px-3 py-2 text-[12px] leading-relaxed text-ink-700', !open && 'max-h-[120px] overflow-y-auto')}>
                {doc[h.bodyKey]}
              </div>
            )}
          </label>
        </div>
        {tab === 'report' && resultRows?.length ? (
          <div className="mt-2 overflow-x-auto rounded-lg border border-ink-200">
            <table className="w-full min-w-[520px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-ink-50 text-ink-500">
                  {ROW_HEAD.map((x) => (
                    <th key={x} className="border-b border-ink-200 px-2 py-1 text-left font-semibold">
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resultRows.map((r, i) => (
                  <tr key={i} className="border-b border-ink-100 last:border-0">
                    {r.map((c, j) => (
                      <td key={j} className="px-2 py-1 text-ink-700">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[11px] leading-relaxed text-ink-400">
            결재란은 웹 화면에 띄우지 않고, 출력물 상단 우측(담당 | 원장/시설장)에 서명과 함께 인쇄됩니다.
            {signFor(tab, 'staff') || signFor(tab, 'head') ? (
              <b className="ml-1 text-ink-600">
                {[signFor(tab, 'staff') && `${CELL_NAMES.staff} ${signFor(tab, 'staff')!.name}`, signFor(tab, 'head') && `${CELL_NAMES.head} ${signFor(tab, 'head')!.name}`]
                  .filter(Boolean)
                  .join(' · ')}
              </b>
            ) : null}
          </span>
          <Btn size="sm" onClick={() => printTier(tab)}>
            <Icon.print className="h-3.5 w-3.5" /> 이 장 출력
          </Btn>
        </div>
      </div>

      {/* 이 장의 결재 — 서명하면 위 [이 장 출력]·[3장 일괄 출력]의 결재란에 바로 들어간다 */}
      <Modal
        open={signTier !== null}
        onClose={() => setSignTier(null)}
        size="sm"
        title={`${doc[head(signTier ?? tab).noKey]} ${head(signTier ?? tab).label} 결재`}
        sub={`${title} · ${doc[head(signTier ?? tab).noKey]} — 서명하면 이 장을 출력할 때 상단 우측 결재란에 서명과 성명이 그대로 인쇄됩니다.`}
      >
        {signTier ? (
          <div className="flex justify-center py-2">
            <DocApproval
              docKey={tierSignKey}
              docNo={doc[head(signTier).noKey]}
              docTitle={`${title} ${head(signTier).label}`}
              scope={signTier}
              permDocKey={pageKey}
              registerSlot={false}
            />
          </div>
        ) : null}
        <p className="mt-2 text-[11.5px] leading-relaxed text-ink-500">
          등록된 서명이 있으면 [서명하기]를 누르는 순간 로그인한 본인 서명으로 바로 날인됩니다. 인쇄물의 결재란(담당자 |
          원장/시설장)에 서명 이미지·성명·서명일이 함께 찍힙니다.
        </p>
      </Modal>
    </Card>
  )
}

/** 한 문서를 직접 넘겨 쓰는 기존 방식(페이지에서 seed를 계산해 넣을 때) */
export function TierDocsCard({
  docKey,
  no,
  title,
  seed,
  resultRows,
  periodLabel,
}: {
  docKey: string
  no: string
  title: string
  seed: TierSeed
  /** 결과보고서에 자동으로 붙는 실시 실적 표 */
  resultRows?: (string | number)[][]
  periodLabel?: string
}) {
  return <TierDocsView docKey={docKey} no={no} title={title} seed={seed} resultRows={resultRows} periodLabel={periodLabel} />
}

/** 화면 키로 3단 공문 묶음을 붙인다 — 화면마다 필요한 문서는 data/tierDocs.ts에 정의 */
export function TierDocsForScreen({ screen, headings = true }: { screen: string; headings?: boolean }) {
  const { state } = useStore()
  const defs = tierDocsOf(screen)
  const [months, setMonths] = useState<Record<string, string>>({})
  if (!defs.length) return null
  return (
    <>
      {headings && defs.length > 1 ? (
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-500">
          <Icon.doc className="h-3.5 w-3.5 text-brand-600" />
          <b className="text-ink-700">3단 공문 {defs.length}종</b>
          <span className="text-[11px]">계획 공문 → 결과보고서 → 결과공문</span>
        </div>
      ) : null}
      {defs.map((d) => (
        <SpecCard key={d.key} spec={d} state={state} month={months[d.key] ?? currentMonth()} onMonth={(v) => setMonths((x) => ({ ...x, [d.key]: v }))} />
      ))}
    </>
  )
}

function SpecCard({
  spec,
  state,
  month,
  onMonth,
}: {
  spec: TierDocSpec
  state: AppState
  month: string
  onMonth: (v: string) => void
}) {
  const ctx: TierDocCtx = { year: currentYear(), month, monthLabel: monthLabelOf(month) }
  const built = spec.build(state, ctx)
  const docKey = spec.monthly ? `${spec.key}-${month}` : spec.key
  return (
    <TierDocsView
      docKey={docKey}
      no={spec.no}
      title={spec.label}
      label={spec.label}
      seed={built.seed}
      resultRows={built.rows}
      periodLabel={spec.monthly ? ctx.monthLabel : `${ctx.year}년`}
      offset={spec.offset ?? 0}
      monthly={spec.monthly}
      month={spec.monthly ? month : undefined}
      onMonth={spec.monthly ? onMonth : undefined}
    />
  )
}


