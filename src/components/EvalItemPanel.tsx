import { useState } from 'react'
import { useStore } from '../lib/store'
import { Icon } from '../components/ui'
import { cn } from '../lib/cn'
import { fmtKo, todayISO } from '../lib/date'
import type { EvalPrepItem } from '../data/evalPrep'
import type { ManualItem } from '../data/evalManual'
import type { EvalFormDef } from '../data/evalForms'
import { formOf, primaryFormOf, selfFormOf } from '../data/evalForms'
import type { EvalStatus } from '../lib/evalStatus'
import { nextSubState, subChecksOf, subKey } from '../lib/evalForms'
import { resolveKickList, type KickState } from '../lib/evalKicks'
import { type EvalKick } from '../data/evalKicks'
import { menuText } from '../data/catalog'

/* ────────────────────────────────────────────────────────────
 * 지표 행을 눌렀을 때 그 줄 아래에서 열리는 패널 — 실버케어투데이와 같은 7부품
 *  ① 상태 요약  ② 미완료 어르신 칩  ③ 하위 점검(클릭·클릭·클릭)
 *  ④ 평가자가 확인하는 것(매뉴얼 원문)  ⑤ 서류 줄  ⑥ 실행 버튼  ⑦ 보관함 슬롯
 * ──────────────────────────────────────────────────────────── */

const SUB_STYLE: Record<string, string> = {
  확인: 'border-brand-300 bg-brand-50 text-brand-700',
  '해당 없음': 'border-ink-200 bg-ink-100 text-ink-500',
  미확인: 'border-ink-200 bg-white text-ink-500',
}

const KICK_STYLE: Record<KickState, string> = {
  불인정: 'border-danger-300 bg-danger-50 text-danger-700',
  위험: 'border-danger-200 bg-danger-50 text-danger-600',
  주의: 'border-warn-200 bg-warn-50 text-warn-700',
  미확인: 'border-ink-200 bg-ink-50 text-ink-500',
  통과: 'border-brand-200 bg-brand-50 text-brand-700',
}
const KICK_LABEL: Record<KickState, string> = { 불인정: '불인정', 위험: '감점 위험', 주의: '주의', 미확인: '미확인', 통과: '통과' }

export function EvalItemPanel({
  item,
  st,
  manual,
  onWrite,
  onIssue,
  onJump,
  onLedger,
  onKickGo,
}: {
  item: EvalPrepItem
  st: EvalStatus
  manual: ManualItem
  onWrite: (form: EvalFormDef) => void
  onIssue: (form: EvalFormDef) => void
  onJump: (rid?: string) => void
  onLedger: () => void
  /** 킥의 동선 — 서식 쓰기 또는 연결 화면으로 이동 */
  onKickGo: (kick: EvalKick) => void
}) {
  const { state, update, setFlash } = useStore()
  const [openManual, setOpenManual] = useState(false)
  const [adding, setAdding] = useState(false)
  const [fname, setFname] = useState('')
  const [fdate, setFdate] = useState(todayISO())

  const sub = subChecksOf(state, manual)
  const kicks = resolveKickList(state, todayISO(), item.no)
  const kickBlocked = kicks.filter((x) => x.state === '위험' || x.state === '불인정').length
  const kickOpen = kicks.filter((x) => x.state === '미확인').length
  const files = state.evalAttach?.[String(item.no)] ?? (state.evalFiles[String(item.no)] ? [state.evalFiles[String(item.no)]] : [])
  const per = st.per
  const missing = per ? state.residents.filter((r) => r.status !== '퇴소' && per[r.id] === false) : []

  const toggle = (idx: number) => {
    const cur = sub.list[idx]?.state ?? '미확인'
    const next = nextSubState(cur)
    const by = state.staff.find((s) => s.id === state.settings.author)?.name ?? state.settings.author
    update((d) => {
      d.evalSubChecks = d.evalSubChecks ?? {}
      const k = subKey(item.no, idx)
      if (next === '미확인') delete d.evalSubChecks[k]
      else d.evalSubChecks[k] = { mark: next, at: fmtKo(todayISO()), by }
    })
    if (next !== '미확인') setFlash(`${manual.subs[idx].m} ${next === '확인' ? '확인으로 표시했습니다' : '해당 없음으로 표시했습니다'} — 아래 '평가자가 확인하는 것'과 같은 항목입니다.`)
  }

  const toggleKick = (kick: EvalKick) => {
    const by = state.staff.find((s) => s.id === state.settings.author)?.name ?? state.settings.author
    const at = fmtKo(todayISO())
    update((d) => {
      d.evalKicks = d.evalKicks ?? {}
      const cur = d.evalKicks[kick.id]?.state
      if (!cur) d.evalKicks[kick.id] = { state: '확인', at, by }
      else if (cur === '확인') d.evalKicks[kick.id] = { state: '위험', at, by }
      else delete d.evalKicks[kick.id]
    })
  }

  const addFile = () => {
    const name = fname.trim()
    if (!name) return
    update((d) => {
      d.evalAttach = d.evalAttach ?? {}
      const list = d.evalAttach[String(item.no)] ?? []
      d.evalAttach[String(item.no)] = [{ name, date: fdate }, ...list]
      d.evalFiles[String(item.no)] = { name, date: fdate }
    })
    setFname('')
    setAdding(false)
    setFlash('보관함에 올렸습니다. 이 지표의 증빙으로 함께 묶입니다.')
  }

  const removeFile = (name: string) => {
    update((d) => {
      const list = (d.evalAttach?.[String(item.no)] ?? []).filter((f) => f.name !== name)
      d.evalAttach = { ...(d.evalAttach ?? {}), [String(item.no)]: list }
      const first = list[0]
      if (first) d.evalFiles[String(item.no)] = first
      else delete d.evalFiles[String(item.no)]
    })
  }

  const primary = primaryFormOf(item.no, manual.forms)
  const otherForms = manual.forms.map((n) => n).filter((n) => n !== primary?.form.no)
  const own = selfFormOf(item.no)
  const ledgerLabel = manual.ledger.replace(/\(.*?\)/g, '').trim()

  return (
    <div className="border-t border-ink-200 bg-ink-50/70 px-3 py-3 sm:px-4">
      {/* ① 상태 요약 */}
      <div className="flex flex-wrap items-start gap-x-2 gap-y-1 text-[12px]">
        <Icon.alert className="mt-[3px] h-3.5 w-3.5 shrink-0 text-ink-400" />
        <span className="min-w-0 flex-1 break-keep font-semibold text-ink-700">{st.note}</span>
        <span className="rounded-md bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-ink-500 ring-1 ring-ink-200">
          하위 점검 {sub.done + sub.na}/{sub.total}
        </span>
        {st.due && st.verdict !== '충족' ? (
          <span className="num rounded-md bg-warn-50 px-1.5 py-[1px] text-[10.5px] font-bold text-warn-700 ring-1 ring-warn-200">
            다음 기한 {fmtKo(st.due)}
          </span>
        ) : null}
      </div>

      {/* ①-1 감점 방지 킥 — 필수 요소가 빠지면 충족으로 올리지 않는다 */}
      {kicks.length ? (
        <div className="mt-2 rounded-lg border border-ink-200 bg-white/80 px-2 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Icon.alert className="h-3.5 w-3.5 text-warn-600" />
            <span className="text-[11.5px] font-extrabold text-ink-800">감점 방지 킥</span>
            {kickBlocked ? (
              <span className="rounded bg-danger-50 px-1.5 py-[1px] text-[10px] font-bold text-danger-700 ring-1 ring-danger-200">충족 차단 {kickBlocked}</span>
            ) : null}
            {kickOpen ? <span className="rounded bg-ink-100 px-1.5 py-[1px] text-[10px] font-bold text-ink-500">미확인 {kickOpen}</span> : null}
            <span className="ml-auto text-[10px] text-ink-400">킥 = 평가위원이 실제로 지적하는 감점 함정</span>
          </div>
          <div className="mt-1 space-y-1">
            {kicks.map(({ kick, state: ks, reason }) => (
              <div
                key={kick.id}
                className={cn(
                  'flex items-start gap-1.5 rounded-md border px-1.5 py-1',
                  ks === '불인정' || ks === '위험' ? 'border-danger-200 bg-danger-50/40' : ks === '주의' ? 'border-warn-200 bg-warn-50/40' : 'border-ink-100 bg-white',
                )}
              >
                <button
                  type="button"
                  onClick={() => (kick.kind === 'auto' ? onKickGo(kick) : toggleKick(kick))}
                  title={kick.kind === 'auto' ? '자동 판정 — 기록을 고치면 다시 계산합니다. 눌러서 해당 칸으로 이동' : kick.basis ?? kick.reason}
                  className={cn('mt-[1px] shrink-0 rounded border px-1.5 py-[1px] text-[9.5px] font-bold', KICK_STYLE[ks])}
                >
                  {KICK_LABEL[ks]}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-semibold text-ink-800">
                    {kick.label}
                    <span className="ml-1 text-[9.5px] font-bold text-ink-400">{kick.kind === 'auto' ? '자동 판정' : kick.kind === 'field' ? '직접 확인' : '서식 칸'}</span>
                  </div>
                  {reason ? <div className="break-keep text-[10.5px] font-medium text-danger-700">{reason}</div> : null}
                  {!reason && ks === '미확인' ? <div className="text-[10px] text-ink-400">눌러서 확인하면 이 지표의 킥 체크로 남습니다.</div> : null}
                </div>
                <button
                  type="button"
                  onClick={() => onKickGo(kick)}
                  className="shrink-0 rounded border border-ink-200 bg-white px-1.5 py-[1px] text-[10px] font-bold text-ink-600 hover:border-brand-300 hover:text-brand-700"
                >
                  칸으로 <Icon.chevron className="inline h-2.5 w-2.5" />
                </button>
                <span className={cn('shrink-0 rounded px-1 py-[1px] text-[9px] font-bold', kick.severity === '불인정' ? 'bg-danger-100 text-danger-700' : kick.severity === '감점' ? 'bg-warn-100 text-warn-700' : 'bg-ink-100 text-ink-500')}>
                  {kick.severity}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* ② 미완료 어르신 칩 */}
      {per ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {missing.length ? (
            <>
              <span className="text-[11px] font-bold text-danger-600">미완료 {missing.length}명</span>
              {missing.slice(0, 8).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onJump(r.id)}
                  title={`${r.name} · ${item.title} 기록 화면으로 이동`}
                  className="rounded-lg border border-danger-200 bg-danger-50 px-2 py-[2px] text-[11px] font-bold text-danger-700 transition hover:bg-danger-100"
                >
                  {r.name} · {item.title} <Icon.chevron className="inline h-3 w-3 align-[-1px]" />
                </button>
              ))}
              {missing.length > 8 ? (
                <button onClick={() => onJump()} className="rounded-lg border border-ink-200 bg-white px-2 py-[2px] text-[11px] font-bold text-ink-500">
                  외 {missing.length - 8}명 →
                </button>
              ) : null}
            </>
          ) : (
            <span className="text-[11px] font-semibold text-brand-700">대상 어르신 모두 완료</span>
          )}
        </div>
      ) : null}

      {/* ③ 하위 점검 — 하나씩 눌러 확인 */}
      <div className="mt-2.5 space-y-1">
        {sub.list.map((s, i) => (
          <button
            key={i}
            type="button"
            onClick={() => toggle(i)}
            title="누르면 미확인 → 확인 → 해당 없음 순서로 바뀝니다"
            className={cn(
              'flex w-full items-start gap-2 rounded-lg border px-2 py-1 text-left transition hover:border-brand-300 hover:bg-white',
              s.state === '확인' ? 'border-brand-200 bg-white' : 'border-ink-100 bg-white/70',
            )}
          >
            <span className="num mt-[1px] shrink-0 text-[11px] font-bold text-ink-400">{s.m}</span>
            <span
              className={cn(
                'min-w-0 flex-1 break-keep text-[11.5px] leading-relaxed',
                s.state === '확인' ? 'text-ink-800' : 'text-ink-600',
              )}
            >
              {s.t}
            </span>
            <span className={cn('shrink-0 rounded-md border px-1.5 py-[1px] text-[10px] font-bold', SUB_STYLE[s.state])}>
              {s.state === '확인' ? '✓ 확인' : s.state}
            </span>
          </button>
        ))}
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10.5px] text-ink-400">
          <span>항목을 누르면 확인 → 해당 없음 → 미확인으로 바뀝니다.</span>
          {sub.all ? (
            <span className={kickBlocked ? 'font-bold text-danger-600' : 'font-bold text-brand-700'}>
              {kickBlocked
                ? `모두 확인했지만 감점 방지 킥 ${kickBlocked}건이 남아 충족이 아닙니다.`
                : '모두 확인 — 이 지표를 충족으로 올렸습니다.'}
            </span>
          ) : (
            <span>
              {sub.total - sub.done - sub.na}개 남으면 이 지표는 <b className="text-ink-600">자체 확인 완료</b>로 바뀝니다.
            </span>
          )}
        </div>
      </div>

      {/* ④ 평가자가 확인하는 것 — 매뉴얼 원문 */}
      <div className="mt-2.5">
        <button
          type="button"
          onClick={() => setOpenManual((v) => !v)}
          className="inline-flex items-center gap-1 text-[11.5px] font-bold text-ink-700 hover:text-brand-700"
        >
          <Icon.chevronDown className={cn('h-3.5 w-3.5 text-ink-400 transition', openManual && 'rotate-180')} />
          평가자가 확인하는 것
        </button>
        {openManual ? (
          <div className="mt-1 rounded-lg border border-ink-200 bg-white px-2.5 py-2 text-[11.5px] leading-relaxed text-ink-700">
            {manual.lead ? <b className="text-ink-900">{manual.lead} </b> : null}
            {manual.subs.map((s) => (
              <span key={s.m}>
                <b className="text-brand-700">{s.m}</b> {s.t}{' '}
              </span>
            ))}
          </div>
        ) : (
          <div className="mt-0.5 line-clamp-1 break-keep text-[11.5px] text-ink-500">
            {manual.lead ? `${manual.lead} ` : ''}
            {manual.subs[0]?.m} {manual.subs[0]?.t}
          </div>
        )}
      </div>

      {/* ⑤ 서류 줄 */}
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px]">
        <span className="font-bold text-ink-500">서류:</span>
        <span className="text-ink-700">{manual.docs}</span>
        {manual.ambiguous ? (
          <span className="rounded bg-manual-100 px-1.5 py-[1px] text-[10px] font-bold text-manual-700" title={manual.ambiguous}>
            해석 주의
          </span>
        ) : null}
        <span className="text-ink-300">·</span>
        <span className="text-ink-500">{manual.ledger}</span>
      </div>

      {/* ⑥ 실행 버튼 */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {primary ? (
          <button
            type="button"
            onClick={() => onWrite(primary.form)}
            className="inline-flex items-center gap-1 rounded-lg border border-ink-300 bg-white px-2.5 py-1 text-[11.5px] font-bold text-ink-800 shadow-sm transition hover:border-brand-400 hover:text-brand-700"
          >
            <Icon.doc className="h-3.5 w-3.5 text-ink-400" />
            {primary.form.title} 쓰기 <Icon.chevron className="h-3 w-3" />
          </button>
        ) : null}
        {primary ? (
          <button
            type="button"
            onClick={() => onIssue(primary.form)}
            className="rounded-lg border border-ink-200 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink-600 transition hover:border-brand-300 hover:text-brand-700"
          >
            {primary.form.self ? `${primary.form.title} 양식 출력` : `공단서식 ${primary.form.no} 양식 출력`}
          </button>
        ) : null}
        {otherForms.map((n) => {
          const fo = formOf(n)
          return fo ? (
            <button
              key={n}
              type="button"
              onClick={() => onIssue(fo)}
              className="rounded-lg border border-ink-200 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink-600 transition hover:border-brand-300 hover:text-brand-700"
            >
              {fo.self ? `${fo.title} 양식 출력` : `공단서식 ${n} ${shortTitle(fo.title)} 양식 출력`}
            </button>
          ) : null
        })}
        {own && own.no !== primary?.form.no ? (
          <button
            type="button"
            onClick={() => onWrite(own)}
            className="rounded-lg border border-ink-200 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink-600 transition hover:border-brand-300 hover:text-brand-700"
          >
            {own.title} 쓰기 →
          </button>
        ) : null}
        <button
          type="button"
          onClick={onLedger}
          className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink-600 transition hover:border-brand-300 hover:text-brand-700"
          title={item.menuKey ? `${menuText(item.menuKey, item.menu)} 화면으로 이동` : '서류함으로 이동'}
        >
          <Icon.history className="h-3.5 w-3.5 text-ink-400" />
          {ledgerLabel || '서류함'} <span className="text-ink-400">(서류함 › 서류철)</span>
        </button>
      </div>

      {/* ⑦ 보관함 슬롯 */}
      <div className="mt-2 rounded-lg border border-dashed border-ink-200 bg-white/70 px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-bold text-ink-400">보관함</span>
          {files.slice(0, 3).map((f) => (
            <span key={f.name} className="inline-flex items-center gap-1 rounded border border-ink-200 bg-white px-1.5 py-[1px] text-[10.5px] text-ink-600">
              <Icon.doc className="h-3 w-3 text-ink-400" />
              <span className="max-w-[180px] truncate">{f.name}</span>
              <span className="num text-ink-400">{fmtKo(f.date)}</span>
              <button onClick={() => removeFile(f.name)} title="보관함에서 빼기" className="text-ink-300 hover:text-danger-500">
                ×
              </button>
            </span>
          ))}
          {files.length > 3 ? <span className="text-[10.5px] text-ink-400">외 {files.length - 3}곳은 보관함에서</span> : null}
          {adding ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <input
                value={fname}
                onChange={(e) => setFname(e.target.value)}
                placeholder="파일명 (예: 2026 운영규정.hwp)"
                className="h-7 w-[210px] rounded border border-ink-200 px-1.5 text-[11px]"
                autoFocus
              />
              <input value={fdate} onChange={(e) => setFdate(e.target.value)} type="date" className="h-7 rounded border border-ink-200 px-1 text-[11px]" />
              <button onClick={addFile} className="rounded bg-brand-600 px-2 py-[3px] text-[11px] font-bold text-white">
                올리기
              </button>
              <button onClick={() => setAdding(false)} className="text-[11px] text-ink-400">
                취소
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="inline-flex items-center gap-1 rounded border border-ink-300 bg-white px-2 py-[2px] text-[10.5px] font-bold text-ink-600 hover:border-brand-400 hover:text-brand-700"
            >
              <Icon.plus className="h-3 w-3" /> {item.docs.includes('자체') || item.basis === 'doc' ? '증빙 파일' : '관련 서류'} 올리기 →
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* 서식 이름이 길면 버튼에서 줄인다 */
const shortTitle = (t: string) => (t.length > 14 ? `${t.slice(0, 13)}…` : t)
