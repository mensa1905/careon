import type { EvalFormDef } from '../data/evalForms'
import type { FormCtx } from '../lib/evalForms'
import { orgFormTitle } from '../lib/evalForms'
import { fmtKo, todayISO } from '../lib/date'

/* ────────────────────────────────────────────────────────────
 * 공단서식 양식지 — 화면 미리보기와 인쇄가 같은 종이를 쓴다.
 *  · 라벨–칸 표(머리) + 본문 표 + 붙임 문구 + 하단 서식 표기
 *  · 값이 비어 있으면 종이에 빈칸으로 나온다(그대로 손으로 적어 쓸 수 있게).
 * ──────────────────────────────────────────────────────────── */

export function EvalFormPaper({
  form,
  values,
  ctx,
  issued = false,
}: {
  form: EvalFormDef
  values: Record<string, string>
  ctx: FormCtx
  issued?: boolean
}) {
  const resident = ctx.rid ? ctx.state.residents.find((r) => r.id === ctx.rid) : undefined
  const rows = form.tables ?? []
  const head = form.note

  return (
    <div className="print-page bg-white px-6 py-5 text-[11px] leading-[1.55] text-black" style={{ width: 794 }}>
      <div className="flex items-start justify-between text-[9px] text-neutral-600">
        <span>{form.self ? '자체 서식' : `공단서식 ${form.no}`}</span>
        <span>{ctx.state.orgInfo?.name ?? '아름다운요양원'}</span>
      </div>

      <h1 className="mt-2 border-y-2 border-black py-2 text-center text-[16px] font-bold leading-snug">{orgFormTitle(form, ctx.state)}</h1>

      {resident ? (
        <table className="mt-2 w-full border-collapse text-[10px]">
          <tbody>
            <tr>
              <th className="w-[86px] border border-neutral-400 bg-neutral-100 px-1 py-[3px] font-semibold">수급자명</th>
              <td className="border border-neutral-400 px-1.5 py-[3px]">{resident.name}</td>
              <th className="w-[86px] border border-neutral-400 bg-neutral-100 px-1 py-[3px] font-semibold">생년월일</th>
              <td className="border border-neutral-400 px-1.5 py-[3px]">{resident.birth}</td>
              <th className="w-[74px] border border-neutral-400 bg-neutral-100 px-1 py-[3px] font-semibold">등급</th>
              <td className="border border-neutral-400 px-1.5 py-[3px]">{resident.grade}</td>
            </tr>
            <tr>
              <th className="border border-neutral-400 bg-neutral-100 px-1 py-[3px] font-semibold">인정번호</th>
              <td className="border border-neutral-400 px-1.5 py-[3px]">{resident.certNo}</td>
              <th className="border border-neutral-400 bg-neutral-100 px-1 py-[3px] font-semibold">침실</th>
              <td className="border border-neutral-400 px-1.5 py-[3px]">{resident.room}</td>
              <th className="border border-neutral-400 bg-neutral-100 px-1 py-[3px] font-semibold">입소일</th>
              <td className="border border-neutral-400 px-1.5 py-[3px]">{fmtKo(resident.admitDate)}</td>
            </tr>
          </tbody>
        </table>
      ) : null}

      <table className="mt-2 w-full table-fixed border-collapse text-[10.5px]">
        <colgroup>
          <col style={{ width: 118 }} />
          <col />
        </colgroup>
        <tbody>
          {form.fields.map((f) => (
            <tr key={f.key}>
              <th className="border border-neutral-400 bg-neutral-100 px-1.5 py-[3px] text-left align-top font-semibold">
                {f.label}
                {f.required ? <span className="ml-0.5 text-red-600">*</span> : null}
              </th>
              <td className="whitespace-pre-wrap border border-neutral-400 px-1.5 py-[4px] align-top">
                <div className="min-h-[20px]">
                {f.kind === 'radio' && !values[f.key] ? (
                  <span className="text-neutral-500">{(f.options ?? []).map((o) => `□ ${o}`).join('   ')}</span>
                ) : f.kind === 'radio' ? (
                  <span>
                    {(f.options ?? [])
                      .map((o) => (o === values[f.key] ? `☑ ${o}` : `□ ${o}`))
                      .join('   ')}
                  </span>
                ) : f.kind === 'check' ? (
                  <span>{values[f.key] ? `☑ ${values[f.key]}` : '□'}</span>
                ) : (
                  values[f.key] || <span className="text-neutral-400"> </span>
                )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {rows.map((t, ti) => {
        const labelRows = t.rowLabels ?? []
        const rowCount =
          typeof t.rows === 'number'
            ? t.rows
            : t.rows === 'residents'
              ? Math.max(4, ctx.state.residents.filter((r) => r.status !== '퇴소').length)
              : t.rows === 'staff'
                ? Math.max(4, ctx.state.staff.length)
                : 4
        return (
          <div key={ti} className="mt-3">
            {t.title ? <div className="mb-1 text-[10px] font-semibold">{t.title}</div> : null}
            <table className="w-full table-fixed border-collapse text-[9.5px]">
              <thead>
                <tr>
                  {t.cols.map((c) => (
                    <th key={c} className="border border-neutral-500 bg-neutral-100 px-1 py-[3px] text-center font-semibold">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: labelRows.length || rowCount }).map((_, ri) => {
                  const res = t.rows === 'residents' ? ctx.state.residents.filter((r) => r.status !== '퇴소')[ri] : undefined
                  const stf = t.rows === 'staff' ? ctx.state.staff[ri] : undefined
                  return (
                    <tr key={ri}>
                      {t.cols.map((c, ci) => (
                        <td key={c} className="border border-neutral-400 px-1 py-[6px] align-top">
                          {ci === 0
                            ? res?.name ?? stf?.name ?? labelRows[ri] ?? ''
                            : res || stf
                              ? ''
                              : ci === t.cols.length - 1
                                ? ''
                                : ''}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {t.cellHint ? <div className="mt-0.5 text-[8.5px] text-neutral-500">※ 칸 표시: {t.cellHint}</div> : null}
          </div>
        )
      })}

      {head ? <div className="mt-3 border-t border-neutral-400 pt-1 text-[9.5px] text-neutral-700">{head}</div> : null}

      <div className="mt-4 flex items-end justify-between text-[9px] text-neutral-500">
        <span>
          {form.no}. {orgFormTitle(form, ctx.state)} · {ctx.state.orgInfo?.name ?? '아름다운요양원'} · 출력 {fmtKo(todayISO())} ·{' '}
          {issued ? '발급본' : '미리보기 · 발급본 아님'}
        </span>
        <span>1/1</span>
      </div>
    </div>
  )
}
