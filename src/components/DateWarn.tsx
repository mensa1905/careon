import { Icon } from './ui'
import { dateVsAdmit, type DateCheck } from '../lib/admitCheck'

/** 입소일 역전 경고 — 저장 전에도, 조회 화면에서도 바로 보이게 */
export function DateWarn({
  date,
  admit,
  label = '작성일',
  mustBefore,
  orderDate,
  orderLabel = '욕구사정',
}: {
  date?: string
  admit?: string
  label?: string
  mustBefore?: boolean
  orderDate?: string
  orderLabel?: string
}) {
  const c: DateCheck = dateVsAdmit(date ?? '', admit ?? '', { mustBefore, label })
  const orderBad = c.level !== 'warn' && !!date && !!orderDate && date > orderDate
  if (c.level !== 'warn' && !orderBad) return null
  return (
    <div className="flex items-start gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-2 py-1.5 text-[11px] font-semibold leading-relaxed text-danger-700">
      <Icon.alert className="mt-[1px] h-3.5 w-3.5 shrink-0" />
      <span>
        {c.level === 'warn'
          ? c.message
          : `${label} ${date}이(가) ${orderLabel}(${orderDate})보다 늦습니다. ${orderLabel} 이전에 완료해야 합니다.`}
      </span>
    </div>
  )
}

/** 인쇄물에 붙는 한 줄 경고 */
export function PrintDateWarn({ date, admit, label = '작성일', mustBefore }: { date?: string; admit?: string; label?: string; mustBefore?: boolean }) {
  const c = dateVsAdmit(date ?? '', admit ?? '', { mustBefore, label })
  if (c.level !== 'warn') return null
  return <div className="mt-1 border border-danger-400 px-1.5 py-0.5 text-[8.5px] font-bold text-danger-700">⚠ {c.message}</div>
}
