import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { Btn, Icon, Modal } from '../components/ui'
import { cn } from '../lib/cn'
import { fmtKo, todayISO } from '../lib/date'
import type { EvalFormDef, FormField } from '../data/evalForms'
import type { EvalFile } from '../lib/types'
import { downloadAttach, putAttach } from '../lib/fileStore'
import { kicksOf, type EvalKick } from '../data/evalKicks'
import { resolveKick } from '../lib/evalKicks'
import { autoFields, defaultPeriod, initialValues, orgFormTitle, type FormCtx } from '../lib/evalForms'
import { CommitteeAttendPicker } from './CommitteeSign'
import { attendeesOf } from '../lib/committee'

/* ────────────────────────────────────────────────────────────
 * 서류 쓰기 — 매뉴얼이 요구하는 칸을 「라벨–칸」 표로 세워 둔 양식지
 *  · 필수 칸 *, 앱 기록에서 자동으로 채운 칸은 '자동' 표시(고칠 수 있음)
 *  · 아래쪽에서 다른 서류로 갈아탈 수 있다 (실버케어 '그 밖에 쓸 서류 9'와 같은 자리)
 *  · 저장하면 서류함에 남고, 그 서류에서 [공단 양식으로] 출력으로 이어진다.
 * ──────────────────────────────────────────────────────────── */

export interface WriteTarget {
  form: EvalFormDef
  itemNo: number
  /** 이 지표에 붙은 서식들 — 아래 '그 밖에 쓸 서류' */
  siblings: EvalFormDef[]
}

export function EvalFormWriteModal({
  open,
  target,
  onClose,
  onPick,
  onIssue,
}: {
  open: boolean
  target: WriteTarget | null
  onClose: () => void
  /** 다른 서식으로 갈아타기 */
  onPick: (form: EvalFormDef) => void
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
    setValues(initialValues(ctx, prev?.values))
    setDocId(prev?.id ?? null)
    setTried(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, form?.no])

  const ctx: FormCtx | null = form ? { state, form, period, rid } : null
  const auto = useMemo(() => (form ? autoFields(form) : []), [form])

  /* 공단서식 8 — 고른 참석 위원을 '출석위원' 칸에 그대로 적어 둔다(비어 있을 때만) */
  useEffect(() => {
    if (!open || form?.no !== 8) return
    const names = attendeesOf(state, period)
      .map((m) => `${m.name}(${m.role})`)
      .join(', ')
    setValues((p) => (p.attendees ? p : { ...p, attendees: names }))
  }, [open, form?.no, period, state.committeeAttend, state.committee]) // eslint-disable-line react-hooks/exhaustive-deps

  /* 파일 첨부 — 모달 맨 위에서 바로. 한글·엑셀·PDF·사진 등 어떤 형식이든 여러 건을
     한 번에 올린다. 내용(바이너리)은 IndexedDB(careon_files)에 두고, 지표 보관함
     (evalAttach)에는 파일명·형식·크기·등록일과 `idb:` 참조만 남긴다. */
  const itemNo = target?.itemNo ?? 0
  const attach = state.evalAttach?.[String(itemNo)] ?? []
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [busy, setBusy] = useState(false)

  const addPicked = async (list: FileList | null) => {
    if (!target || !list?.length) return
    /* 입력값을 비우기 전에 목록을 먼저 복사한다 */
    const picked = Array.from(list).slice(0, 20)
    setBusy(true)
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
      rows.push({ name: f.name, date: todayISO(), size: f.size, type: f.type, ref })
    }
    setBusy(false)
    if (!rows.length) {
      setFlash('20MB가 넘는 파일은 첨부할 수 없습니다 — 파일을 나눠 올려 주세요.')
      return
    }
    update((d) => {
      d.evalAttach = d.evalAttach ?? {}
      const next = [...rows, ...(d.evalAttach[String(itemNo)] ?? [])]
      d.evalAttach[String(itemNo)] = next
      if (next[0]) d.evalFiles[String(itemNo)] = { name: next[0].name, date: next[0].date }
    })
    setFlash(`파일 ${rows.length}건을 첨부했습니다.${tooBig ? ` (${tooBig}건은 20MB를 넘어 제외)` : ''}`)
  }

  const removeAttach = (idx: number) => {
    update((d) => {
      const next = (d.evalAttach?.[String(itemNo)] ?? []).filter((_, i) => i !== idx)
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
          {target ? <KickChecklist itemNo={target.itemNo} /> : null}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-200 bg-ink-50/60 px-3 py-2">
            <span className="text-[11.5px] font-bold text-ink-700">작성일 {fmtKo(todayISO())} · 오늘</span>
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
              className="flex items-center gap-1 rounded-md border border-ink-200 bg-white px-2 py-[3px] text-[11.5px] font-semibold text-ink-600 hover:bg-ink-50"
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
            <span className="ml-auto text-[10.5px] text-ink-400">
              자동으로 채운 칸 {auto.length}개 · 손으로 쓰는 칸 {form.fields.length - auto.length}개
            </span>
          </div>

          {/* 파일 첨부 — 작성일 줄 바로 아래. 입력 칸을 다 내려가지 않아도 바로 보이고 바로 올린다 */}
          <div className="overflow-hidden rounded-xl border border-amber-200 bg-amber-50/50" data-attach-box="eval">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2">
              <Icon.doc className="h-4 w-4 shrink-0 text-amber-600" />
              <span className="text-[12.5px] font-extrabold text-ink-800">파일 첨부</span>
              <span className="rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-ink-600 ring-1 ring-ink-200" data-attach-count>
                {attach.length}건
              </span>
              <span className="hidden text-[10.5px] text-ink-500 sm:inline">사진·PDF·한글·엑셀 등 어떤 파일이든 여러 건을 한 번에</span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                title="한글·엑셀·PDF·사진 등 어떤 파일이든 여러 건을 한 번에 첨부합니다"
                className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-[12px] font-bold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-60"
              >
                <Icon.plus className="h-3.5 w-3.5" /> {busy ? '올리는 중…' : '파일 첨부'}
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                className="hidden"
                data-attach-input="eval"
                onChange={(e) => {
                  void addPicked(e.target.files)
                  e.target.value = ''
                }}
              />
            </div>
            {attach.length ? (
              <ul className="max-h-44 divide-y divide-amber-100 overflow-y-auto border-t border-amber-100 bg-white">
                {attach.map((f, i) => (
                  <li key={`${f.name}-${f.date}-${i}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 text-[11.5px]">
                    <span className="num shrink-0 rounded bg-amber-50 px-1.5 py-[1px] text-[9.5px] font-extrabold text-amber-700 ring-1 ring-amber-200">
                      {fileKindOf(f)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink-800" title={f.name}>
                      {f.name}
                    </span>
                    {f.size ? <span className="num text-[10.5px] text-ink-400">{fileSizeOf(f.size)}</span> : null}
                    <span className="num text-[10.5px] text-ink-400">{fmtKo(f.date)}</span>
                    {f.ref ? (
                      <button
                        type="button"
                        onClick={() => void downloadOne(f)}
                        title="이 첨부 내려받기"
                        aria-label={`${f.name} 내려받기`}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded text-ink-400 hover:bg-ink-100 hover:text-ink-700"
                      >
                        <Icon.download className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => removeAttach(i)}
                      title="이 첨부 빼기"
                      className="shrink-0 rounded px-1 py-[1px] text-[11px] font-bold text-ink-400 hover:bg-danger-50 hover:text-danger-600"
                    >
                      빼기
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="border-t border-amber-100 bg-white px-3 py-2 text-[11px] text-ink-500">
                아직 첨부한 파일이 없습니다 — 사진·PDF·한글·엑셀 등 어떤 파일이든 여러 건을 한 번에 올릴 수 있습니다.
              </div>
            )}
          </div>

          {form.no === 8 ? <CommitteeAttendPicker period={period} /> : null}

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
                  <tr key={f.key} className={cn('border-t border-ink-100', i === 0 && 'border-t-0')}>
                    <th className="border-r border-ink-100 bg-ink-50/70 px-2.5 py-2 text-left align-top">
                      <span className="text-[11.5px] font-bold text-ink-700">
                        {f.label}
                        {f.required ? <span className="ml-0.5 text-danger-600">*</span> : null}
                      </span>
                      {f.auto ? (
                        <span className="mt-0.5 block text-[9.5px] font-bold text-brand-600" title="앱 기록에서 자동으로 채웠습니다">
                          자동
                        </span>
                      ) : null}
                    </th>
                    <td className="px-2 py-1.5 align-top">
                      <FieldBox
                        field={f}
                        value={values[f.key] ?? ''}
                        onChange={(v) => setValues((p) => ({ ...p, [f.key]: v }))}
                        invalid={tried && !!f.required && !(values[f.key] ?? '').trim()}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {missing.length && tried ? (
            <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-[11.5px] font-semibold text-danger-700">
              필수 칸 {missing.length}개가 비어 있습니다 — {missing.map((m) => m.label).join(', ')}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => ctx && onIssue(form, values, period, rid)}
              title="이 내용으로 공단서식 양식을 미리 보고 인쇄합니다"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-hq-800 px-3.5 text-[12.5px] font-bold text-white shadow-sm transition hover:bg-hq-900"
            >
              <Icon.print className="h-4 w-4" /> 출력
            </button>
            <span className="text-[10.5px] text-ink-400">쓴 내용은 그대로 양식지에 채워집니다.</span>
          </div>

          {target?.siblings?.length ? (
            <div className="rounded-xl border border-ink-200">
              <div className="border-b border-ink-100 bg-ink-50/60 px-3 py-1.5 text-[11.5px] font-bold text-ink-700">
                그 밖에 쓸 서류 {target.siblings.length}
              </div>
              <div className="grid gap-1 p-2 sm:grid-cols-2">
                {target.siblings.map((s) => (
                  <button
                    key={s.no}
                    type="button"
                    onClick={() => onPick(s)}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] transition',
                      s.no === form.no ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-ink-100 text-ink-600 hover:bg-ink-50',
                    )}
                  >
                    <span className="num shrink-0 rounded bg-white px-1 text-[10px] font-bold text-ink-500 ring-1 ring-ink-200">
                      {s.self ? '자체' : `공단 ${s.no}`}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{s.title}</span>
                    <Icon.chevron className="h-3.5 w-3.5 shrink-0 text-ink-300" />
                  </button>
                ))}
              </div>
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
}: {
  field: FormField
  value: string
  onChange: (v: string) => void
  invalid?: boolean
}) {
  const base = cn(
    'w-full rounded-md border bg-white px-2 py-1.5 text-[12px] text-ink-800 placeholder:text-ink-300 focus:outline-none focus:ring-2',
    invalid ? 'border-danger-400 focus:ring-danger-100' : 'border-ink-200 focus:border-brand-400 focus:ring-brand-100',
  )
  if (field.kind === 'check') {
    const on = !!value
    return (
      <button
        type="button"
        onClick={() => onChange(on ? '' : '확인')}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold transition',
          on ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink-200 bg-white text-ink-600 hover:border-brand-300',
        )}
      >
        <span className={cn('grid h-4 w-4 place-items-center rounded border text-[10px]', on ? 'border-white bg-white text-brand-700' : 'border-ink-300')}>
          {on ? '✓' : ''}
        </span>
        {on ? '확인' : '눌러서 확인'}
      </button>
    )
  }
  if (field.kind === 'radio') {
    return (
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
    )
  }
  if (field.kind === 'multi') {
    return (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.placeholder}
        rows={2}
        className={cn(base, 'min-h-[52px] resize-y leading-relaxed')}
      />
    )
  }
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      type={field.kind === 'date' ? 'date' : field.kind === 'time' ? 'time' : 'text'}
      placeholder={field.placeholder}
      className={base}
    />
  )
}

/* ────────────────────────────────────────────────────────────
 * 원장님이 자주 놓치는 감점 포인트(Q&A 킥) — 작성 모달 안의 클릭 체크
 *  · 누를 때마다 확인 ↔ 해제 두 단계만 돈다(2026-12-05 단순화).
 *  · '보강 필요'는 따로 작은 글씨 버튼으로만 남긴다 — 기본 클릭에 느낌표가 섞이지 않게.
 * ──────────────────────────────────────────────────────────── */
function KickChecklist({ itemNo }: { itemNo: number }) {
  const { state, update, setFlash } = useStore()
  const list = kicksOf(itemNo)
  if (!list.length) return null
  const markOf = (id: string) => state.evalKicks?.[id]?.state
  const done = list.filter((k) => (k.kind === 'auto' ? resolveKick(state, todayISO(), k).state === '통과' : markOf(k.id) === '확인')).length

  const toggle = (k: EvalKick) => {
    const by = state.staff.find((s) => s.id === state.settings.author)?.name ?? state.settings.author
    const at = fmtKo(todayISO())
    update((d) => {
      d.evalKicks = d.evalKicks ?? {}
      if (d.evalKicks[k.id]?.state === '확인') delete d.evalKicks[k.id]
      else d.evalKicks[k.id] = { state: '확인', at, by }
    })
  }

  const markRisk = (k: EvalKick) => {
    const by = state.staff.find((s) => s.id === state.settings.author)?.name ?? state.settings.author
    const at = fmtKo(todayISO())
    update((d) => {
      d.evalKicks = d.evalKicks ?? {}
      if (d.evalKicks[k.id]?.state === '위험') delete d.evalKicks[k.id]
      else d.evalKicks[k.id] = { state: '위험', at, by }
    })
  }

  return (
    <div className="rounded-xl border border-warn-200 bg-warn-50/70 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Icon.alert className="h-4 w-4 text-warn-600" />
        <span className="text-[12px] font-extrabold text-warn-800">원장님이 자주 놓치는 감점 포인트 (Q&amp;A 킥)</span>
        <span className="rounded bg-white px-1.5 py-[1px] text-[10.5px] font-bold text-warn-700 ring-1 ring-warn-200">
          확인 {done}/{list.length}
        </span>
        <span className="ml-auto text-[10.5px] text-warn-700/80">자동 항목은 기록을 고치면 다시 계산 · 직접 확인 항목은 눌러서 확인</span>
      </div>
      <div className="mt-1.5 space-y-1">
        {list.map((k) => {
          const live = resolveKick(state, todayISO(), k)
          const auto = k.kind === 'auto'
          const st = auto ? (live.state === '통과' ? '확인' : live.state === '미확인' ? '' : live.state) : markOf(k.id) ?? ''
          const line = live.reason || (k.probe === 'manual' ? '눌러서 확인하면 이 지표의 킥 체크로 남습니다.' : k.label)
          const bad = st === '위험' || st === '불인정'
          return (
            <button
              key={k.id}
              type="button"
              onClick={() => {
                if (auto) {
                  setFlash('자동 판정 항목입니다 — 기록·서식 칸을 고치면 다시 계산됩니다.')
                  return
                }
                toggle(k)
              }}
              title={k.basis ?? k.reason}
              className={cn(
                'flex w-full items-start gap-2 rounded-lg border bg-white px-2 py-1 text-left transition',
                st === '확인' ? 'border-brand-300' : bad ? 'border-danger-300' : 'border-ink-200 hover:border-warn-300',
                auto && 'cursor-default',
              )}
            >
              <span
                className={cn(
                  'mt-[1px] grid h-4 w-4 shrink-0 place-items-center rounded border text-[10px] font-bold',
                  st === '확인' ? 'border-brand-600 bg-brand-600 text-white' : bad ? 'border-danger-500 bg-danger-500 text-white' : 'border-ink-300 text-transparent',
                )}
              >
                {st === '확인' ? '✓' : bad ? '!' : '·'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] font-semibold text-ink-800">{k.label}</span>
                <span className={cn('block truncate text-[10px]', live.reason ? 'font-medium text-danger-600' : 'text-ink-500')}>{line}</span>
              </span>
              {!auto ? (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation()
                    markRisk(k)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.stopPropagation()
                      markRisk(k)
                    }
                  }}
                  className={cn('shrink-0 rounded px-1 text-[9.5px] font-bold underline-offset-2 hover:underline', st === '위험' ? 'text-danger-600' : 'text-ink-400')}
                  title="아직 보강이 필요할 때만 남기는 작은 표시"
                >
                  {st === '위험' ? '보강 표시 해제' : '보강'}
                </span>
              ) : null}
              <span
                className={cn(
                  'shrink-0 rounded px-1.5 py-[1px] text-[9.5px] font-bold',
                  k.severity === '불인정' ? 'bg-danger-50 text-danger-700' : k.severity === '감점' ? 'bg-warn-50 text-warn-700' : 'bg-ink-100 text-ink-500',
                )}
              >
                {k.severity}{auto ? ' · 자동' : ''}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
