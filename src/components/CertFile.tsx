import { useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { Badge, Btn, Card, CardHead, Icon, Inp, Sel } from './ui'
import { cn } from '../lib/cn'

/* ────────────────────────────────────────────────────────────
 * 1-1-2 표준장기요양이용계획서·인정서 — 공단이 발행한 서류라서
 *  · PDF·스캔 이미지(JPG/PNG)를 그대로 올려 두고 화면에서 열람·인쇄한다.
 *  · 인정번호·등급·인정기간·급여종류·표준이용계획 핵심 내용은 여기서 직접 입력·수정한다.
 *  · 파일은 브라우저 저장소(localStorage)에 넣으므로 이미지는 줄여서, PDF는 800KB까지만 받는다.
 * ──────────────────────────────────────────────────────────── */

const SERVICE_TYPES = ['시설급여(노인요양시설)', '시설급여(노인요양공동생활가정)', '단기보호', '방문요양', '방문목욕', '주·야간보호']

export function CertFilePanel({ rid }: { rid: string }) {
  const { state, update, setFlash } = useStore()
  const r = state.residents.find((x) => x.id === rid)
  const rec = state.certDocs?.[rid] ?? {}
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [serviceType, setServiceType] = useState(rec.serviceType ?? '')
  const [summary, setSummary] = useState(rec.summary ?? '')
  const [num, setNum] = useState(r?.certNo ?? '')
  const [grade, setGrade] = useState(r?.grade ?? '')
  const [from, setFrom] = useState(r?.certFrom ?? '')
  const [to, setTo] = useState(r?.certTo ?? '')
  if (!r) return null

  const save = () => {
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
    setFlash('인정서 정보를 저장했습니다 — 1-1-2 본문과 인쇄물에 바로 반영됩니다.')
  }

  /** 이미지면 줄여서, PDF는 800KB까지만 저장한다 */
  const put = (name: string, type: string, size: number, dataUrl: string) =>
    update((d) => {
      d.certDocs = d.certDocs ?? {}
      d.certDocs[rid] = { ...(d.certDocs[rid] ?? {}), name, type, size, dataUrl, at: new Date().toISOString().slice(0, 16).replace('T', ' ') }
    })

  const onFile = async (f: File) => {
    const okType = /^(application\/pdf|image\/(png|jpe?g|webp))$/.test(f.type)
    if (!okType) {
      setFlash('PDF 또는 이미지(JPG·PNG) 파일만 올릴 수 있습니다.')
      return
    }
    if (f.type === 'application/pdf') {
      if (f.size > 800 * 1024) {
        setFlash(`PDF는 800KB까지 저장됩니다(지금 ${Math.round(f.size / 1024)}KB) — 압축하거나 1페이지로 잘라 올려 주세요.`)
        return
      }
      const url = await new Promise<string>((res, rej) => {
        const fr = new FileReader()
        fr.onload = () => res(String(fr.result))
        fr.onerror = rej
        fr.readAsDataURL(f)
      })
      put(f.name, f.type, f.size, url)
      setFlash(`${f.name} 을(를) 인정서 파일로 저장했습니다.`)
      return
    }
    /* 이미지 — 긴 변 1400px, JPEG 0.75로 줄여 저장한다 */
    const bmp = await createImageBitmap(f)
    const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale)
    c.height = Math.round(bmp.height * scale)
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
    const url = c.toDataURL('image/jpeg', 0.75)
    put(f.name, 'image/jpeg', Math.round((url.length * 3) / 4), url)
    setFlash(`${f.name} 을(를) 인정서 스캔본으로 저장했습니다.`)
  }

  const remove = () => {
    update((d) => {
      const cur = d.certDocs?.[rid]
      if (!cur) return
      d.certDocs = { ...d.certDocs, [rid]: { serviceType: cur.serviceType, summary: cur.summary } }
    })
    setFlash('인정서 파일을 지웠습니다(입력한 정보는 남겨 둡니다).')
  }

  const printFile = () => {
    if (!rec.dataUrl) return
    const w = window.open('', '_blank')
    if (!w) {
      setFlash('팝업이 막혀 인쇄 창을 열지 못했습니다 — 브라우저의 팝업 허용을 켜 주세요.')
      return
    }
    w.document.write(
      rec.type === 'application/pdf'
        ? `<iframe src="${rec.dataUrl}" style="border:0;width:100%;height:100%"></iframe>`
        : `<img src="${rec.dataUrl}" style="max-width:100%" onload="window.print()">`,
    )
    w.document.close()
  }

  return (
    <Card className="mt-3">
      <CardHead
        title="공단 발행 인정서·표준이용계획서"
        sub="공단에서 받은 서류(PDF·스캔)를 그대로 올려 두고 열람·인쇄하며, 인정 정보는 아래에서 직접 고칩니다."
        icon={<Icon.doc />}
        right={<Badge tone={rec.dataUrl ? 'brand' : 'warn'}>{rec.dataUrl ? '파일 등록됨' : '파일 없음'}</Badge>}
      />

      {/* 파일 등록·미리보기 */}
      <div className="border-b border-ink-100 p-3">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void onFile(f)
            e.target.value = ''
          }}
        />
        {rec.dataUrl ? (
          <div className="grid gap-2 sm:grid-cols-[220px_minmax(0,1fr)]">
            <button
              onClick={printFile}
              title="눌러서 원본 크기로 열기 · 인쇄"
              className="overflow-hidden rounded-lg border border-ink-200 bg-ink-50 text-left hover:border-brand-300"
            >
              {rec.type === 'application/pdf' ? (
                <div className="flex h-[150px] flex-col items-center justify-center gap-1 text-ink-500">
                  <Icon.doc className="h-8 w-8" />
                  <span className="text-[11px] font-bold">PDF · 눌러서 열기</span>
                </div>
              ) : (
                <img src={rec.dataUrl} alt="인정서 스캔본" className="h-[150px] w-full object-contain" />
              )}
            </button>
            <div className="grid gap-1.5">
              <div className="text-[12px] font-bold text-ink-800">{rec.name}</div>
              <div className="text-[11px] text-ink-400">
                {rec.type === 'application/pdf' ? 'PDF' : '이미지'} · {Math.max(1, Math.round((rec.size ?? 0) / 1024))}KB · {rec.at}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Btn size="sm" onClick={() => inputRef.current?.click()}>
                  <Icon.pen className="h-3.5 w-3.5" /> 파일 교체
                </Btn>
                <Btn size="sm" onClick={printFile}>
                  <Icon.print className="h-3.5 w-3.5" /> 열람·인쇄
                </Btn>
                <Btn size="sm" variant="soft" onClick={remove}>
                  <Icon.close className="h-3.5 w-3.5" /> 삭제
                </Btn>
              </div>
            </div>
          </div>
        ) : (
          <button
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-ink-200 bg-ink-50/60 px-3 py-6 text-ink-500 hover:border-brand-300 hover:bg-brand-50/40"
          >
            <Icon.plus className="h-5 w-5" />
            <span className="text-[12px] font-bold">공단 인정서·표준이용계획서 파일 올리기</span>
            <span className="text-[10.5px]">PDF · JPG · PNG (PDF 800KB까지, 이미지는 자동으로 줄여 저장)</span>
          </button>
        )}
      </div>

      {/* 인정 정보 입력 */}
      <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-4">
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
        <label className="grid gap-[3px] sm:col-span-2">
          <span className="text-[10.5px] font-bold text-ink-500">급여종류</span>
          <Sel value={serviceType} onChange={setServiceType} options={[{ value: '', label: '선택' }, ...SERVICE_TYPES.map((s) => ({ value: s, label: s }))]} />
        </label>
        <label className="grid gap-[3px] sm:col-span-2">
          <span className="text-[10.5px] font-bold text-ink-500">표준이용계획 핵심 내용</span>
          <textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            rows={2}
            placeholder="예) 주 5일 통원, 신체활동 지원 주 3회, 인지활동 프로그램 주 2회"
            className={cn('field min-h-[54px] resize-y text-[12px]')}
          />
        </label>
        <div className="flex items-end sm:col-span-2 xl:col-span-4">
          <Btn variant="primary" onClick={save}>
            <Icon.save className="h-4 w-4" /> 인정서 정보 저장
          </Btn>
          <span className="ml-2 text-[10.5px] text-ink-400">저장하면 1-1-2 본문·일괄 출력 1-1-2 장에 그대로 반영됩니다.</span>
        </div>
      </div>
    </Card>
  )
}
