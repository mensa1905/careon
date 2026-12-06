import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { Icon, Modal } from '../components/ui'
import { cn } from '../lib/cn'
import { fmtKo, todayISO } from '../lib/date'
import type { EvalFormDef, FormField } from '../data/evalForms'
import type { EvalFile } from '../lib/types'
import { downloadAttach, putAttach } from '../lib/fileStore'
import { defaultPeriod, initialValues, orgFormTitle, type FormCtx } from '../lib/evalForms'
import { CommitteeAttendPicker } from './CommitteeSign'
import { attendeesOf, attendeeLabel } from '../lib/committee'
import { EvalPhotoField, toPhotoFiles } from './EvalPhotos'
import { CheckTableGrid, CheckTableHead } from './EvalCheckGrid'

/* ────────────────────────────────────────────────────────────
 * 서류 쓰기 — 매뉴얼이 요구하는 칸을 「라벨–칸」 표로 세워 둔 양식지
 *  · 필수 칸 *, 앱 기록에서 자동으로 채운 칸은 '자동' 표시(고칠 수 있음)
 *  · 맨 위 파일 첨부는 계획 · 결과 · 보고서 3칸 고정(2026-12-05 사용자 지시)
 *  · 현장 사진이 요건인 서식(hasPhotos)은「증빙 사진」 칸을 따로 두고, 사진 칸(kind 'photo')은
 *    서식 표 안에서 바로 여러 장을 받는다 — 사진은 글자로 갈음하지 않는다(2026-12-05 지시).
 *  · 저장하면 서류함에 남고 평가 판정에 바로 반영된다.
 *  · 버튼은 [저장] 하나 — 임시저장·지난 기록은 위쪽 한 줄에 작게 둔다.
 * ──────────────────────────────────────────────────────────── */

export interface WriteTarget {
  form: EvalFormDef
  itemNo: number
  /** 이 지표에 붙은 서식들 (다른 서식으로 갈아타기 — 화면에는 세우지 않는다) */
  siblings: EvalFormDef[]
}

/* 첨부 3칸 — 계획 공문 · 결과 공문 · 본 문서(사업계획서·결과보고서·회의록) */
const SLOTS = [
  { key: 'plan', label: '계획', hint: '공문' },
  { key: 'result', label: '결과', hint: '공문' },
  { key: 'report', label: '보고서', hint: '본 문서' },
] as const
type Slot = (typeof SLOTS)[number]['key']
const slotOf = (f: EvalFile): Slot | 'photo' => f.slot ?? 'report'
/* 칸마다 다른 색 한 점 — 계획(그린) → 결과(블루) → 보고서(차분한 잉크). 케어온 톤 안에서만 쓴다 */
const SLOT_TONE: Record<Slot, { chip: string; hint: string }> = {
  plan: { chip: 'bg-brand-50 text-brand-700 ring-1 ring-brand-100', hint: 'bg-brand-50 text-brand-700' },
  result: { chip: 'bg-accent-50 text-accent-700 ring-1 ring-accent-100', hint: 'bg-accent-50 text-accent-700' },
  report: { chip: 'bg-ink-100 text-ink-700 ring-1 ring-ink-200', hint: 'bg-ink-100 text-ink-600' },
}

export function EvalFormWriteModal({
  open,
  target,
  onClose,
  onIssue,
}: {
  open: boolean
  target: WriteTarget | null
  onClose: () => void
  /** 저장한 서류를 공단 양식으로 출력 */
  onIssue: (form: EvalFormDef, values: Record<string, string>, period: string, rid?: string) => void
}) {
  const { state, update, setFlash } = useStore()
  const [rid, setRid] = useState<string | undefined>(undefined)
  const [period, setPeriod] = useState('')
  const [values, setValues] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const [docId, setDocId] = useState<string | null>(null)

  const form = target?.form
  const residents = state.residents.filter((r) => r.status !== '퇴소')

  useEffect(() => {
    if (!open || !form) return
    const p = defaultPeriod(form)
    const r = form.target === '어르신별' ? residents[0]?.id : undefined
    const ctx: FormCtx = { state, form, period: p, rid: r }
    /* 이전에 쓴 같은 서류가 있으면 그 값을 그대로 불러온다 */
    const prev = [...(state.evalFormDocs ?? [])]
      .filter((d) => d.formNo === form.no && (form.target !== '어르신별' || d.rid === r))
      .sort((a, b) => b.at.localeCompare(a.at))[0]
    setRid(r)
    setPeriod(p)
    const next = initialValues(ctx, prev?.values)
    /* 운영위원회 회의록 — 분기를 비워 두지 않는다(지금 달로 채운다) */
    if (form.no === 8 && !next.quarter) {
      const m = Number(p.slice(5, 7)) || Number(todayISO().slice(5, 7)) || 12
      next.quarter = `${Math.floor((m - 1) / 3) + 1}분기`
    }
    setValues(next)
    setDocId(prev?.id ?? null)
    setTried(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, form?.no])

  const ctx: FormCtx | null = form ? { state, form, period, rid } : null

  /* 공단서식 8 — 고른 참석 위원을 '출석위원' 칸에 실명·직책으로 적어 둔다(비어 있을 때만) */
  useEffect(() => {
    if (!open || form?.no !== 8) return
    const names = attendeesOf(state, period).map(attendeeLabel).join(', ')
    setValues((p) => (p.attendees ? p : { ...p, attendees: names }))
  }, [open, form?.no, period, state.committeeAttend, state.committee]) // eslint-disable-line react-hooks/exhaustive-deps

  /* 전 분기 건의사항 — 4분기를 열면 3분기 회의록의 '건의사항' 원문을 그대로 참조한다 */
  const prevQuarter = useMemo(() => {
    if (form?.no !== 8) return null
    const q = Number((values.quarter ?? '').replace('분기', ''))
    if (!q) return null
    const year = Number(period.slice(0, 4)) || Number(todayISO().slice(0, 4))
    const prevQ = q === 1 ? 4 : q - 1
    const prevYear = q === 1 ? year - 1 : year
    const hit = [...(state.evalFormDocs ?? [])]
      .filter((d) => d.formNo === 8 && d.id !== docId)
      .filter((d) => (d.values?.quarter ?? '') === `${prevQ}분기`)
      .filter((d) => Number(String(d.values?.date ?? d.period).slice(0, 4)) === prevYear)
      .sort((a, b) => b.at.localeCompare(a.at))[0]
    return { label: `${prevYear}년 ${prevQ}분기`, request: (hit?.values?.request ?? '').trim(), at: hit?.at ?? '' }
  }, [form?.no, values.quarter, period, state.evalFormDocs, docId])

  /* 파일 첨부 — 칸마다 따로. 내용은 IndexedDB(careon_files)에 두고 목록에는 참조만 남긴다. */
  const itemNo = target?.itemNo ?? 0
  const attach = state.evalAttach?.[String(itemNo)] ?? []
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const [busy, setBusy] = useState<Slot | null>(null)
  /* 파일을 끌어다 놓는 동안 그 칸을 표시한다 */
  const [drag, setDrag] = useState<Slot | null>(null)

  /* 증빙 사진 — 이 서식(formNo)의 사진만. field가 있으면 그 칸의 사진, 없으면 서식 전체 사진 */
  const photosOf = (field?: string) =>
    attach.filter((f) => f.slot === 'photo' && (f.formNo ?? form?.no) === form?.no && (f.field ?? '') === (field ?? ''))

  const addPhotos = async (list: FileList | null, field?: string) => {
    if (!form || !list?.length) return
    const { rows, skipped } = await toPhotoFiles(list, form.no, field)
    if (rows.length) {
      update((d) => {
        d.evalAttach = d.evalAttach ?? {}
        d.evalAttach[String(itemNo)] = [...(d.evalAttach[String(itemNo)] ?? []), ...rows]
      })
    }
    setFlash(
      rows.length
        ? `증빙 사진 ${rows.length}장을 붙였습니다 — 저장하면 출력물에 사진 격자로 함께 인쇄됩니다.${skipped ? ` (${skipped}장은 사진 파일이 아니어서 제외)` : ''}`
        : '사진 파일(JPG·PNG·WEBP)만 붙일 수 있습니다.',
    )
  }

  /* ‘지금 저장된 이 서류’ — 상태를 통째로 새로 만든 뒤(update)에도 같은 파일을 찾도록
   *  참조가 아니라 이름·날짜·내용 참조·칸으로 가린다(빼기가 먹지 않던 원인) */
  const sameFile = (a: EvalFile, b: EvalFile) =>
    a.name === b.name && a.date === b.date && (a.ref ?? '') === (b.ref ?? '') && (a.field ?? '') === (b.field ?? '')

  const removePhoto = (file: EvalFile) => {
    update((d) => {
      d.evalAttach = { ...(d.evalAttach ?? {}), [String(itemNo)]: (d.evalAttach?.[String(itemNo)] ?? []).filter((f) => !sameFile(f, file)) }
    })
    setFlash('사진을 뺐습니다.')
  }

  const addPicked = async (list: FileList | null, slot: Slot) => {
    if (!target || !list?.length) return
    /* 입력값을 비우기 전에 목록을 먼저 복사한다 */
    const picked = Array.from(list).slice(0, 20)
    setBusy(slot)
    const rows: EvalFile[] = []
    let tooBig = 0
    for (const f of picked) {
      if (f.size > 20 * 1024 * 1024) {
        tooBig++
        continue
      }
      let ref: string | undefined
      try {
        const dataUrl = await new Promise<string>((res, rej) => {
          const fr = new FileReader()
          fr.onload = () => res(String(fr.result))
          fr.onerror = () => rej(fr.error)
          fr.readAsDataURL(f)
        })
        const saved = await putAttach({ name: f.name, type: f.type || 'application/octet-stream', size: f.size, dataUrl, at: todayISO() })
        ref = saved.dataUrl?.startsWith('idb:') ? saved.dataUrl : undefined
      } catch {
        /* 읽지 못한 파일도 이름·형식·크기는 목록에 남긴다 */
      }
      rows.push({ name: f.name, date: todayISO(), size: f.size, type: f.type, ref, slot })
    }
    setBusy(null)
    if (!rows.length) {
      setFlash('20MB가 넘는 파일은 첨부할 수 없습니다 — 파일을 나눠 올려 주세요.')
      return
    }
    update((d) => {
      d.evalAttach = d.evalAttach ?? {}
      const next = [...(d.evalAttach[String(itemNo)] ?? []), ...rows]
      d.evalAttach[String(itemNo)] = next
      if (next[0]) d.evalFiles[String(itemNo)] = { name: next[0].name, date: next[0].date }
    })
    setFlash(`${SLOTS.find((s) => s.key === slot)?.label} 칸에 파일 ${rows.length}건을 첨부했습니다.${tooBig ? ` (${tooBig}건은 20MB를 넘어 제외)` : ''}`)
  }

  const removeAttach = (file: EvalFile) => {
    update((d) => {
      const next = (d.evalAttach?.[String(itemNo)] ?? []).filter((f) => !sameFile(f, file))
      d.evalAttach = { ...(d.evalAttach ?? {}), [String(itemNo)]: next }
      if (next[0]) d.evalFiles[String(itemNo)] = { name: next[0].name, date: next[0].date }
      else delete d.evalFiles[String(itemNo)]
    })
    setFlash('첨부에서 뺐습니다.')
  }

  const downloadOne = async (f: EvalFile) => {
    const done = await downloadAttach({ name: f.name, type: f.type ?? '', size: f.size ?? 0, dataUrl: f.ref ?? '', at: f.date })
    if (!done) setFlash('이 첨부는 예전에 이름만 남긴 기록이라 내려받을 파일 내용이 없습니다.')
  }

  const switchResident = (id: string) => {
    if (!form) return
    const c: FormCtx = { state, form, period, rid: id }
    const prev = [...(state.evalFormDocs ?? [])]
      .filter((d) => d.formNo === form.no && d.rid === id)
      .sort((a, b) => b.at.localeCompare(a.at))[0]
    setRid(id)
    setValues(initialValues(c, prev?.values))
    setDocId(prev?.id ?? null)
  }

  const missing = form ? form.fields.filter((f) => f.required && !values[f.key]?.trim()) : []

  const save = (status: '임시저장' | '승인요청') => {
    if (!form || !target) return
    setTried(true)
    if (status === '승인요청' && missing.length) {
      setFlash(`필수 칸 ${missing.length}개를 채워 주세요 — ${missing.map((m) => m.label).slice(0, 2).join(', ')}`)
      return
    }
    const author = state.staff.find((s) => s.id === state.settings.author)?.name ?? state.settings.author
    const at = fmtKo(todayISO()) + ' ' + new Date().toTimeString().slice(0, 5)
    const id = docId ?? `efd${Date.now()}`
    update((d) => {
      d.evalFormDocs = d.evalFormDocs ?? []
      const prev = d.evalFormDocs.find((x) => x.id === id)
      const row = {
        id,
        formNo: form.no,
        itemNo: target.itemNo,
        title: orgFormTitle(form, state),
        status,
        period,
        rid,
        values,
        author,
        at,
        rev: (prev?.rev ?? 0) + 1,
      }
      d.evalFormDocs = prev ? d.evalFormDocs.map((x) => (x.id === id ? row : x)) : [row, ...d.evalFormDocs]
      /* 서류를 남기면 이 지표의 첫 하위 점검을 '확인'으로 올린다 — 판정에 바로 반영 */
      d.evalSubChecks = d.evalSubChecks ?? {}
      const k = `${target.itemNo}:0`
      if (!d.evalSubChecks[k]) d.evalSubChecks[k] = { mark: '확인', at, by: author }
    })
    setDocId(id)
    setFlash(status === '임시저장' ? '임시저장했습니다. 서류함에서 이어 쓸 수 있어요.' : '저장했습니다. 서류함에 보관되고 평가 판정에 바로 반영됩니다.')
    if (status === '승인요청') onClose()
  }

  const loadPrev = () => {
    if (!form) return
    const prev = [...(state.evalFormDocs ?? [])]
      .filter((d) => d.formNo === form.no && (form.target !== '어르신별' || d.rid === rid))
      .sort((a, b) => b.at.localeCompare(a.at))[0]
    if (!prev) {
      setFlash('이 서식으로 남긴 이전 기록이 없습니다.')
      return
    }
    setValues({ ...prev.values })
    setPeriod(prev.period)
    setDocId(prev.id)
    setFlash(`${prev.at}에 쓴 기록을 불러왔습니다.`)
  }

  return (
    <Modal
      open={open && !!form}
      onClose={onClose}
      title={form ? `${orgFormTitle(form, state)} ${docId ? '수정' : '작성'}` : '서류 작성'}
      sub={form ? `${form.self ? '자체 서식' : `공단서식 ${form.no}`} · ${target?.itemNo}번 지표 · ${fmtKo(todayISO())} ${docId ? '수정' : '작성'}` : undefined}
      size="xl"
      footer={
        <>
          <span className="mr-auto hidden text-[11.5px] text-ink-400 sm:block">
            <b className="text-danger-600">*</b> 는 필수 칸입니다. [저장]을 누르면 서류함에 보관되고 판정에 반영됩니다.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-ink-300 bg-white px-4 text-[13px] font-bold text-ink-700 hover:bg-ink-50"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={() => save('승인요청')}
            title="이 서류를 저장하고 평가 판정에 반영합니다"
            className="inline-flex h-9 min-w-[92px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-[13px] font-bold text-white shadow-sm transition hover:bg-emerald-800"
          >
            <Icon.save className="h-4 w-4" /> 저장
          </button>
        </>
      }
    >
      {form ? (
        <div className="space-y-3">
          {/* 작성일 · 기간 · 지난 기록 — 한 줄 */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            {/* 901 운영규정·902 사업계획서 — 폼 안의 작성일·연도 칸을 없앴으므로 머리의 작성일도 세우지 않는다(2026-12-06 지시) */}
            {form.no === 901 || form.no === 902 ? null : (
              <span className="text-[11.5px] font-bold text-ink-700">작성일 {fmtKo(todayISO())}</span>
            )}
            {form.period !== 'none' ? (
              <label className="flex items-center gap-1.5 text-[11.5px] text-ink-600">
                <span className="font-semibold">기간</span>
                <input
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  type={form.period === 'year' ? 'number' : form.period === 'month' ? 'month' : 'text'}
                  className="h-7 rounded-md border border-ink-200 bg-white px-2 text-[11.5px]"
                />
              </label>
            ) : null}
            <button
              type="button"
              onClick={loadPrev}
              className="flex items-center gap-1 rounded-md px-1.5 py-[3px] text-[11.5px] font-semibold text-ink-500 hover:text-ink-800"
            >
              <Icon.history className="h-3.5 w-3.5" /> 지난 기록 불러오기
            </button>
            <button
              type="button"
              onClick={() => save('임시저장')}
              className="rounded-md px-1.5 py-[3px] text-[11px] font-semibold text-ink-400 underline-offset-2 hover:text-ink-700 hover:underline"
            >
              임시저장
            </button>
            {docId ? <span className="rounded bg-brand-50 px-1.5 py-[2px] text-[10.5px] font-bold text-brand-700">서류함에 있음</span> : null}
          </div>

          {/* 관련 문서 첨부 — 계획 · 결과 · 보고서 3칸 (2026-12-06 전면 개편)
              · 빈 칸: 점선 드롭 상자 하나 — 누르거나 파일을 끌어다 놓으면 올라간다
              · 파일이 붙은 칸: 형식 배지 · 파일명 · 용량 · 내려받기 · 빼기 + 「파일 추가」
              · 내용은 IndexedDB(careon_files)에 두고 목록에는 참조만 남긴다(20MB · 전 확장자) */}
          <div className="overflow-hidden rounded-2xl border border-ink-200 bg-white" data-attach-box="eval" data-attach-slots="3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-ink-100 bg-ink-50/60 px-3.5 py-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-ink-500 ring-1 ring-ink-200">
                <Icon.doc className="h-3.5 w-3.5" />
              </span>
              <span className="text-[12.5px] font-bold text-ink-900">관련 문서 첨부</span>
              <span className="hidden items-center gap-1 text-[10.5px] font-semibold sm:flex">
                <span className="rounded bg-brand-50 px-1 py-[1px] text-brand-700">계획</span>
                <Icon.chevron className="h-2.5 w-2.5 text-ink-300" />
                <span className="rounded bg-accent-50 px-1 py-[1px] text-accent-700">결과</span>
                <Icon.chevron className="h-2.5 w-2.5 text-ink-300" />
                <span className="rounded bg-ink-100 px-1 py-[1px] text-ink-600">보고서</span>
                <span className="ml-0.5 font-medium text-ink-400">순서대로 올리면 평가 자료가 한눈에 정리됩니다</span>
              </span>
              <span
                className="num ml-auto shrink-0 rounded-full bg-white px-2 py-[1px] text-[10.5px] font-bold text-ink-500 ring-1 ring-ink-200"
                data-attach-total
              >
                총 {attach.filter((f) => slotOf(f) !== 'photo').length}건
              </span>
            </div>

            <div className="grid gap-2 p-2.5 sm:grid-cols-3 sm:gap-2.5">
              {SLOTS.map((s, si) => {
                const files = attach.filter((f) => slotOf(f) === s.key)
                const tone = SLOT_TONE[s.key]
                const emptyCard = files.length === 0
                const pick = () => fileRefs.current[s.key]?.click()
                return (
                  <div
                    key={s.key}
                    data-attach-slot={s.key}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDrag(s.key)
                    }}
                    onDragLeave={() => setDrag((d) => (d === s.key ? null : d))}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDrag(null)
                      void addPicked(e.dataTransfer.files, s.key)
                    }}
                    className={cn(
                      'flex min-w-0 flex-col overflow-hidden rounded-xl border transition',
                      drag === s.key
                        ? 'border-brand-400 bg-brand-50/50 ring-2 ring-brand-100'
                        : emptyCard
                          ? 'border-dashed border-ink-200 bg-ink-50/40'
                          : 'border-ink-200 bg-white shadow-card',
                    )}
                  >
                    <div className="flex items-center gap-1.5 px-2.5 pt-2">
                      <span className={cn('num grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md text-[10px] font-bold', tone.chip)}>
                        {si + 1}
                      </span>
                      <span className="truncate text-[12px] font-bold text-ink-900">{s.label}</span>
                      <span className={cn('shrink-0 rounded px-1 py-[1px] text-[9px] font-bold', tone.hint)}>{s.hint}</span>
                      <span className="num ml-auto shrink-0 text-[10.5px] font-bold text-ink-500" data-attach-count={s.key}>
                        {files.length}건
                      </span>
                    </div>

                    {emptyCard ? (
                      <button
                        type="button"
                        onClick={pick}
                        disabled={busy !== null}
                        title={`${s.label} 칸에 파일을 올립니다 — 한글·엑셀·PDF·사진 모두`}
                        className="mx-2 mb-2 mt-1.5 flex min-h-[72px] flex-1 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-ink-300 bg-white/80 px-2 py-2 transition hover:border-brand-400 hover:bg-white disabled:opacity-60"
                      >
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-ink-50 text-ink-400">
                          <Icon.plus className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-[11.5px] font-bold text-ink-700">{busy === s.key ? '올리는 중…' : '파일 첨부'}</span>
                        <span className="text-[9.5px] font-medium text-ink-400">한글·엑셀·PDF·사진 · 20MB까지</span>
                      </button>
                    ) : (
                      <div className="flex min-w-0 flex-1 flex-col">
                        <ul className="mt-1.5 space-y-1 px-2">
                          {files.map((f) => (
                            <li
                              key={`${f.name}-${f.date}-${f.ref ?? ''}`}
                              className="flex min-w-0 items-center gap-1.5 rounded-lg border border-ink-100 bg-ink-50/70 px-1.5 py-1"
                            >
                              <span className="num grid h-5 w-9 shrink-0 place-items-center rounded bg-white text-[8.5px] font-bold text-ink-600 ring-1 ring-ink-200">
                                {fileKindOf(f)}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[11px] font-semibold text-ink-800" title={f.name}>
                                  {f.name}
                                </span>
                                <span className="num block text-[9px] font-medium text-ink-400">{fileSizeOf(f.size ?? 0)}</span>
                              </span>
                              {f.ref ? (
                                <button
                                  type="button"
                                  onClick={() => void downloadOne(f)}
                                  title="내려받기"
                                  aria-label={`${f.name} 내려받기`}
                                  className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink-400 hover:bg-white hover:text-ink-800"
                                >
                                  <Icon.download className="h-3 w-3" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => removeAttach(f)}
                                title="빼기"
                                aria-label={`${f.name} 빼기`}
                                className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink-400 hover:bg-white hover:text-danger-600"
                              >
                                <Icon.close className="h-2.5 w-2.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          onClick={pick}
                          disabled={busy !== null}
                          className="mx-2 mb-2 mt-1.5 flex items-center justify-center gap-1 rounded-lg border border-ink-200 bg-white py-1 text-[10.5px] font-bold text-ink-500 transition hover:border-brand-300 hover:text-brand-700 disabled:opacity-60"
                        >
                          <Icon.plus className="h-3 w-3" /> {busy === s.key ? '올리는 중…' : '파일 추가'}
                        </button>
                      </div>
                    )}

                    <input
                      ref={(el) => {
                        fileRefs.current[s.key] = el
                      }}
                      type="file"
                      multiple
                      className="hidden"
                      data-attach-input={s.key}
                      onChange={(e) => {
                        void addPicked(e.target.files, s.key)
                        e.target.value = ''
                      }}
                    />
                  </div>
                )
              })}
            </div>
          </div>

          {form.no === 8 ? <CommitteeAttendPicker period={period} /> : null}

          {/* 증빙 사진 — 훈련·조치·교육·프로그램처럼 사진이 요건인 서식(2026-12-05 지시) */}
          {form.hasPhotos ? (
            <EvalPhotoField
              files={photosOf()}
              hint={form.photoHint ?? '현장에서 찍은 사진을 여러 장 — 출력물에 격자로 함께 인쇄됩니다'}
              onAdd={(l) => void addPhotos(l)}
              onRemove={removePhoto}
            />
          ) : null}

          {/* 운영위원회 — 전 분기 건의사항을 그대로 읽어 와 참조로 보여 준다 */}
          {form.no === 8 && prevQuarter ? (
            <div className="rounded-xl border border-brand-200 bg-brand-50/50 px-3 py-2" data-prev-quarter={prevQuarter.label}>
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                <span className="rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-brand-700 ring-1 ring-brand-200">{prevQuarter.label} 건의사항</span>
                <span className="text-[10.5px] text-ink-500">
                  {prevQuarter.at ? `${prevQuarter.at} 회의록에서 자동으로 불러왔습니다` : '지난 회의록에서 자동으로 불러옵니다'}
                </span>
              </div>
              <div className="mt-1 whitespace-pre-wrap break-keep text-[12px] font-semibold leading-relaxed text-ink-800">
                {prevQuarter.request || '전 분기 회의록에 적힌 건의사항이 없습니다 — 이번 분기 건의사항을 적어 주세요.'}
              </div>
              <div className="mt-1 text-[10.5px] text-ink-500">아래 <b>전 분기 건의사항에 대한 조치</b> 칸에 이 건의사항을 어떻게 처리했는지 적습니다.</div>
            </div>
          ) : null}

          {form.target === '어르신별' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11.5px] font-bold text-ink-600">어르신</span>
              {residents.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => switchResident(r.id)}
                  className={cn(
                    'rounded-lg border px-2 py-[3px] text-[11.5px] font-semibold transition',
                    rid === r.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink-200 bg-white text-ink-600 hover:border-brand-300',
                  )}
                >
                  {r.name}
                </button>
              ))}
            </div>
          ) : null}

          {/* 라벨–칸 표 */}
          <div className="overflow-hidden rounded-xl border border-ink-200">
            <table className="w-full table-fixed border-collapse">
              <colgroup>
                <col className="w-[132px]" />
                <col />
              </colgroup>
              <tbody>
                {form.fields.map((f, i) => (
                  <tr
                    key={f.key}
                    className={cn('border-t border-ink-100', i === 0 && 'border-t-0', form.no === 8 && f.key === 'prevAction' && 'bg-brand-50/30')}
                    data-field-row={f.key}
                  >
                    <th className="border-r border-ink-100 bg-ink-50/70 px-2.5 py-2 text-left align-top">
                      <span className="text-[11.5px] font-bold text-ink-700">
                        {f.kind === 'check' && /^[①-⑳]/.test(f.label) ? f.label.slice(0, 1) : f.label}
                        {f.required ? <span className="ml-0.5 text-danger-600">*</span> : null}
                      </span>
                      {f.auto ? (
                        <span className="mt-0.5 block text-[9.5px] font-bold text-brand-600" title="앱 기록에서 자동으로 채웠습니다">
                          자동
                        </span>
                      ) : null}
                      {f.hint && !(f.kind === 'check' && /^[①-⑳]/.test(f.label)) ? (
                        <span className="mt-0.5 block break-keep text-[9.5px] font-medium leading-snug text-ink-400">{f.hint}</span>
                      ) : null}
                    </th>
                    <td className="px-2 py-1.5 align-top">
                      <FieldBox
                        field={f}
                        value={values[f.key] ?? ''}
                        onChange={(v) => setValues((p) => ({ ...p, [f.key]: v }))}
                        invalid={tried && !!f.required && !(values[f.key] ?? '').trim()}
                        placeholder={f.key === 'prevAction' && prevQuarter?.request ? prevQuarter.request : f.placeholder}
                        photos={f.kind === 'photo' ? photosOf(f.key) : undefined}
                        onAddPhotos={f.kind === 'photo' ? (l) => void addPhotos(l, f.key) : undefined}
                        onRemovePhoto={f.kind === 'photo' ? removePhoto : undefined}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 원본 양식지의 점검표 — 줄마다 [양호]·[불량]을 눌러 고른다(2026-12-05) */}
          {form.checkTables?.length ? (
            <div className="space-y-1.5">
              <CheckTableHead tables={form.checkTables} values={values} />
              <CheckTableGrid
                tables={form.checkTables}
                values={values}
                onChange={(k, v) => setValues((p) => ({ ...p, [k]: v }))}
                onMemo={(k, v) => setValues((p) => ({ ...p, [k]: v }))}
              />
            </div>
          ) : null}

          {form.attachmentBoard ? (
            <div className="rounded-lg border border-ink-200 bg-ink-50/70 px-3 py-2 text-[11.5px] leading-relaxed text-ink-700">
              <b className="text-ink-900">첨부가 본체인 서식입니다.</b> {form.boardHint ?? '원본 서류를 위 세 칸(계획·결과·보고서)에 올리면 됩니다.'}
            </div>
          ) : null}

          {missing.length && tried ? (
            <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-[11.5px] font-semibold text-danger-700">
              필수 칸 {missing.length}개가 비어 있습니다 — {missing.map((m) => m.label).join(', ')}
            </div>
          ) : null}

          {/* 인쇄하는 서식만 — 쓴 내용을 양식지로 확인한다 */}
          {!form.noPrint ? (
            <div>
              <button
                type="button"
                onClick={() => ctx && onIssue(form, values, period, rid)}
                title="이 내용으로 공단서식 양식을 미리 보고 인쇄합니다"
                className="text-[11.5px] font-semibold text-ink-500 underline-offset-2 hover:text-hq-800 hover:underline"
              >
                공단 양식으로 보기
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  )
}

/* 첨부 줄의 형식 배지 — 확장자 기준(HWP·HWPX·XLSX·PDF·JPG…) */
function fileKindOf(f: EvalFile): string {
  const ext = f.name.includes('.') ? (f.name.split('.').pop() ?? '') : ''
  if (ext && ext.length <= 5) return ext.toUpperCase()
  if (f.type?.startsWith('image/')) return (f.type.split('/')[1] ?? 'IMG').toUpperCase().slice(0, 5)
  return '파일'
}

function fileSizeOf(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)}MB`
  return `${Math.max(1, Math.round(n / 1024))}KB`
}

function FieldBox({
  field,
  value,
  onChange,
  invalid,
  placeholder,
  photos,
  onAddPhotos,
  onRemovePhoto,
}: {
  field: FormField
  value: string
  onChange: (v: string) => void
  invalid?: boolean
  placeholder?: string
  /** 사진 칸(kind 'photo')의 지금 사진과 추가·배기 */
  photos?: EvalFile[]
  onAddPhotos?: (list: FileList | null) => void
  onRemovePhoto?: (f: EvalFile) => void
}) {
  const base = cn(
    'w-full rounded-md border bg-white px-2 py-1.5 text-[12px] text-ink-800 placeholder:text-ink-300 focus:outline-none focus:ring-2',
    invalid ? 'border-danger-400 focus:ring-danger-100' : 'border-ink-200 focus:border-brand-400 focus:ring-brand-100',
  )
  const ph = placeholder ?? field.placeholder
  const control =
    field.kind === 'photo' ? (
      <EvalPhotoField
        compact
        label="사진"
        hint={field.hint}
        files={photos ?? []}
        onAdd={(l) => onAddPhotos?.(l)}
        onRemove={onRemovePhoto}
      />
    ) : field.kind === 'check' ? (
      <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
        <button
          type="button"
          onClick={() => onChange(value ? '' : '확인')}
          aria-pressed={!!value}
          title={value ? '확인됨 — 다시 누르면 해제' : '한 번 누르면 확인으로 표시됩니다'}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-bold transition',
            value
              ? 'border-brand-700 bg-brand-600 text-white shadow-sm'
              : 'border-ink-300 bg-white text-ink-700 hover:border-brand-400 hover:bg-brand-50/40',
          )}
        >
          <span
            className={cn(
              'grid h-[17px] w-[17px] shrink-0 place-items-center rounded-[4px] border text-[11px] font-bold leading-none',
              value ? 'border-white/80 bg-white text-brand-700' : 'border-ink-400 bg-white text-transparent',
            )}
          >
            ✓
          </span>
          확인
        </button>
        {/^[①-⑳]/.test(field.label) ? (
          <span className="min-w-0 w-full break-keep pt-0.5 text-[11.5px] font-semibold leading-snug text-ink-800 sm:w-auto sm:flex-1">
            {field.label.slice(1).trim()}
            {field.hint ? <span className="mt-0.5 block text-[10px] font-medium text-ink-400">{field.hint}</span> : null}
          </span>
        ) : null}
      </div>
    ) : field.kind === 'radio' ? (
      <div className="flex flex-wrap gap-1.5">
        {(field.options ?? []).map((o) => {
          const on = value === o
          return (
            <button
              key={o}
              type="button"
              onClick={() => onChange(on ? '' : o)}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition',
                on ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink-200 bg-white text-ink-600 hover:border-brand-300',
              )}
            >
              <span className={cn('grid h-3.5 w-3.5 place-items-center rounded-full border', on ? 'border-white' : 'border-ink-300')}>
                {on ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
              </span>
              {o}
            </button>
          )
        })}
      </div>
    ) : field.kind === 'multi' ? (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={ph}
        rows={2}
        className={cn(base, 'min-h-[52px] resize-y leading-relaxed')}
      />
    ) : (
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        type={field.kind === 'date' ? 'date' : field.kind === 'time' ? 'time' : 'text'}
        placeholder={ph}
        className={base}
      />
    )

  return (
    <div>
      {control}
      {field.quick?.length ? (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <span className="text-[10px] text-ink-400">빠른 입력</span>
          {field.quick.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onChange(q)}
              className="rounded-md border border-ink-200 bg-white px-1.5 py-[1px] text-[10.5px] font-semibold text-ink-600 transition hover:border-brand-300 hover:text-brand-700"
            >
              {q}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
