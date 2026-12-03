import { useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { Badge, Btn, Card, CardHead, Icon, Inp, Sel } from './ui'
import { cn } from '../lib/cn'
import type { NurseFile } from '../lib/types'
import { MultiAttach, attachListOf } from './MultiAttach'

/* ────────────────────────────────────────────────────────────
 * 1-1-2 표준장기요양이용계획서·인정서 — 2026-12-02 두 칸으로 나눔
 *  ① 장기요양인정서      : 공단 발행 인정서 파일 + 인정번호·등급·인정기간
 *  ② 표준장기요양이용계획서 : 공단 발행 계획서 파일 + 급여종류·제공일정·핵심 내용
 *  · 파일은 브라우저 저장소(localStorage)에 넣으므로 이미지는 줄여서, PDF는 800KB까지만 받는다.
 * ──────────────────────────────────────────────────────────── */

const SERVICE_TYPES = ['시설급여(노인요양시설)', '시설급여(노인요양공동생활가정)', '단기보호', '방문요양', '방문목욕', '주·야간보호']

/** 이미지면 줄여서, PDF는 800KB까지만 — 첨부 공통 처리 */
async function readAttach(f: File): Promise<NurseFile | null> {
  const okType = /^(application\/pdf|image\/(png|jpe?g|webp))$/.test(f.type)
  if (!okType) return null
  const at = new Date().toISOString().slice(0, 16).replace('T', ' ')
  if (f.type === 'application/pdf') {
    if (f.size > 800 * 1024) return null
    const url = await new Promise<string>((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(String(fr.result))
      fr.onerror = rej
      fr.readAsDataURL(f)
    })
    return { name: f.name, type: f.type, size: f.size, dataUrl: url, at }
  }
  const bmp = await createImageBitmap(f)
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
  const url = c.toDataURL('image/jpeg', 0.75)
  return { name: f.name, type: 'image/jpeg', size: Math.round((url.length * 3) / 4), dataUrl: url, at }
}

function openPrint(f?: NurseFile) {
  if (!f?.dataUrl) return
  const w = window.open('', '_blank')
  if (!w) return
  w.document.write(
    f.type === 'application/pdf'
      ? `<iframe src="${f.dataUrl}" style="border:0;width:100%;height:100%"></iframe>`
      : `<img src="${f.dataUrl}" style="max-width:100%" onload="window.print()">`,
  )
  w.document.close()
}

/** 파일 한 칸 — 등록·미리보기·교체·삭제 */
function FileSlot({ file, onPick, onClear, emptyLabel }: { file?: NurseFile; onPick: (f: File) => void; onClear: () => void; emptyLabel: string }) {
  const ref = useRef<HTMLInputElement | null>(null)
  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onPick(f)
          e.target.value = ''
        }}
      />
      {file ? (
        <div className="grid gap-2 sm:grid-cols-[150px_minmax(0,1fr)]">
          <button onClick={() => openPrint(file)} title="눌러서 원본 크기로 열기 · 인쇄" className="overflow-hidden rounded-lg border border-ink-200 bg-ink-50 text-left hover:border-brand-300">
            {file.type === 'application/pdf' ? (
              <div className="flex h-[120px] flex-col items-center justify-center gap-1 text-ink-500">
                <Icon.doc className="h-7 w-7" />
                <span className="text-[10.5px] font-bold">PDF · 눌러서 열기</span>
              </div>
            ) : (
              <img src={file.dataUrl} alt={file.name} className="h-[120px] w-full object-contain" />
            )}
          </button>
          <div className="grid content-start gap-1">
            <div className="truncate text-[11.5px] font-bold text-ink-800">{file.name}</div>
            <div className="text-[10.5px] text-ink-400">
              {file.type === 'application/pdf' ? 'PDF' : '이미지'} · {Math.max(1, Math.round(file.size / 1024))}KB · {file.at}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              <Btn size="sm" onClick={() => ref.current?.click()}>
                <Icon.pen className="h-3.5 w-3.5" /> 교체
              </Btn>
              <Btn size="sm" onClick={() => openPrint(file)}>
                <Icon.print className="h-3.5 w-3.5" /> 열람·인쇄
              </Btn>
              <Btn size="sm" variant="soft" onClick={onClear}>
                <Icon.close className="h-3.5 w-3.5" /> 삭제
              </Btn>
            </div>
          </div>
        </div>
      ) : (
        <button onClick={() => ref.current?.click()} className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-ink-200 bg-ink-50/60 px-3 py-5 text-ink-500 hover:border-brand-300 hover:bg-brand-50/40">
          <Icon.plus className="h-5 w-5" />
          <span className="text-[11.5px] font-bold">{emptyLabel}</span>
          <span className="text-[10px]">PDF · JPG · PNG (PDF 800KB까지)</span>
        </button>
      )}
    </div>
  )
}

export function CertFilePanel({ rid }: { rid: string }) {
  const { state, update, setFlash } = useStore()
  const r = state.residents.find((x) => x.id === rid)
  const rec = state.certDocs?.[rid] ?? {}
  const planFile = state.planDocs?.[rid]
  const [serviceType, setServiceType] = useState(rec.serviceType ?? '')
  const [summary, setSummary] = useState(rec.summary ?? '')
  const [num, setNum] = useState(r?.certNo ?? '')
  const [grade, setGrade] = useState(r?.grade ?? '')
  const [from, setFrom] = useState(r?.certFrom ?? '')
  const [to, setTo] = useState(r?.certTo ?? '')
  if (!r) return null

  /** ① 인정서 정보 — 인적 인정 정보는 residents 에, 파일은 certDocs 에 */
  const saveCert = () => {
    update((d) => {
      const res = d.residents.find((x) => x.id === rid)
      if (res) {
        res.certNo = num
        res.grade = grade
        res.certFrom = from
        res.certTo = to
      }
      d.certDocs = d.certDocs ?? {}
      d.certDocs[rid] = { ...(d.certDocs[rid] ?? {}), serviceType, summary }
    })
    setFlash('① 장기요양인정서 정보를 저장했습니다.')
  }

  /** ② 표준이용계획서 정보 */
  const savePlan = () => {
    update((d) => {
      d.certDocs = d.certDocs ?? {}
      d.certDocs[rid] = { ...(d.certDocs[rid] ?? {}), serviceType, summary }
    })
    setFlash('② 표준장기요양이용계획서 내용을 저장했습니다.')
  }

  const certKey = `cert|${rid}|cert`
  const planKey = `cert|${rid}|plan`
  /* 사진·파일 여러 장 — attachLists 우선, 예전 한 건짜리 저장값(certDocs·planDocs)도 첫 장으로 읽는다 */
  const certFile: NurseFile | undefined = rec.dataUrl
    ? { name: rec.name ?? '인정서', type: rec.type ?? 'image/jpeg', size: rec.size ?? 0, dataUrl: rec.dataUrl, at: rec.at ?? '' }
    : undefined
  const certList = attachListOf(state, certKey)
  const planList = attachListOf(state, planKey)
  const certFiles = certList.length ? certList : certFile ? [certFile] : []
  const planFiles = planList.length ? planList : planFile ? [planFile] : []

  const putFiles = (target: 'cert' | 'plan', next: NurseFile[]) => {
    const first = next[0]
    update((d) => {
      d.attachLists = d.attachLists ?? {}
      d.attachLists[target === 'cert' ? certKey : planKey] = next
      if (target === 'cert') {
        d.certDocs = d.certDocs ?? {}
        d.certDocs[rid] = first
          ? { ...(d.certDocs[rid] ?? {}), name: first.name, type: first.type, size: first.size, dataUrl: first.dataUrl, at: first.at }
          : { ...(d.certDocs[rid] ?? {}), name: undefined, type: undefined, size: undefined, dataUrl: undefined, at: undefined }
      } else if (first) {
        d.planDocs = d.planDocs ?? {}
        d.planDocs[rid] = first
      } else if (d.planDocs) {
        delete d.planDocs[rid]
      }
    })
    setFlash(`${next.length}장 첨부 상태로 저장했습니다.`)
  }

  return (
    <div className="mt-3 grid gap-3 xl:grid-cols-2">
      {/* ① 장기요양인정서 */}
      <Card>
        <CardHead
          title="① 장기요양인정서"
          sub="공단이 발행한 인정서 — 파일을 그대로 올려 두고 인정 정보를 입력합니다."
          icon={<Icon.doc />}
          right={<Badge tone={certFiles.length ? 'brand' : 'warn'}>{certFiles.length ? `${certFiles.length}장 등록됨` : '파일 없음'}</Badge>}
        />
        <div className="border-b border-ink-100 p-3">
          <MultiAttach storeKey={certKey} files={certFiles} onChange={(next) => putFiles('cert', next)} emptyLabel="① 인정서 파일 올리기" hint="사진 여러 장 · PDF 800KB까지 — 계속 추가할 수 있습니다" />
        </div>
        <div className="grid gap-2 p-3 sm:grid-cols-2">
          <label className="grid gap-[3px]">
            <span className="text-[10.5px] font-bold text-ink-500">인정번호</span>
            <Inp value={num} onChange={setNum} placeholder="0000-00000" />
          </label>
          <label className="grid gap-[3px]">
            <span className="text-[10.5px] font-bold text-ink-500">장기요양등급</span>
            <Sel value={grade} onChange={setGrade} options={['1등급', '2등급', '3등급', '4등급', '5등급', '인지지원등급'].map((g) => ({ value: g, label: g }))} />
          </label>
          <label className="grid gap-[3px]">
            <span className="text-[10.5px] font-bold text-ink-500">인정기간 시작</span>
            <Inp type="date" value={from} onChange={setFrom} />
          </label>
          <label className="grid gap-[3px]">
            <span className="text-[10.5px] font-bold text-ink-500">인정기간 종료</span>
            <Inp type="date" value={to} onChange={setTo} />
          </label>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Btn variant="primary" onClick={saveCert}>
              <Icon.save className="h-4 w-4" /> ① 인정서 저장
            </Btn>
            <span className="text-[10.5px] text-ink-400">저장하면 1-1-2 본문·일괄 출력 1-1-2 장에 반영됩니다.</span>
          </div>
        </div>
      </Card>

      {/* ② 표준장기요양이용계획서 */}
      <Card>
        <CardHead
          title="② 표준장기요양이용계획서"
          sub="공단이 발행한 표준이용계획서 — 인정서와 따로 파일을 두고 급여종류·제공일정을 적습니다."
          icon={<Icon.doc />}
          right={<Badge tone={planFiles.length ? 'brand' : 'warn'}>{planFiles.length ? `${planFiles.length}장 등록됨` : '파일 없음'}</Badge>}
        />
        <div className="border-b border-ink-100 p-3">
          <MultiAttach storeKey={planKey} files={planFiles} onChange={(next) => putFiles('plan', next)} emptyLabel="② 표준이용계획서 파일 올리기" hint="사진 여러 장 · PDF 800KB까지 — 계속 추가할 수 있습니다" />
        </div>
        <div className="grid gap-2 p-3">
          <label className="grid gap-[3px]">
            <span className="text-[10.5px] font-bold text-ink-500">급여종류</span>
            <Sel value={serviceType} onChange={setServiceType} options={[{ value: '', label: '선택' }, ...SERVICE_TYPES.map((s) => ({ value: s, label: s }))]} />
          </label>
          <label className="grid gap-[3px]">
            <span className="text-[10.5px] font-bold text-ink-500">표준이용계획 핵심 내용(제공일정·횟수 포함)</span>
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={3}
              placeholder="예) 주 5일 시설급여, 신체활동 지원 주 3회, 인지활동 프로그램 주 2회, 목욕 주 1회"
              className={cn('field min-h-[66px] resize-y text-[12px]')}
            />
          </label>
          <div className="flex items-center gap-2">
            <Btn variant="primary" onClick={savePlan}>
              <Icon.save className="h-4 w-4" /> ② 이용계획서 저장
            </Btn>
            <span className="text-[10.5px] text-ink-400">파일은 인정서와 별도로 보관됩니다.</span>
          </div>
        </div>
      </Card>
    </div>
  )
}
