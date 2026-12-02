import { useEffect, useMemo, useRef, useState } from 'react'

/** 편집 중인 값을 로컬에 두고, 저장 시 상위 상태로 반영한다. */
export function useDraft<T>(source: T) {
  const [draft, setDraft] = useState<T>(source)
  const keyRef = useRef('')
  const key = useMemo(() => JSON.stringify(source), [source])

  useEffect(() => {
    if (keyRef.current !== key) {
      keyRef.current = key
      setDraft(source)
    }
  }, [key, source])

  const dirty = useMemo(() => JSON.stringify(draft) !== key, [draft, key])

  const patch = (p: Partial<T>) => setDraft((d) => ({ ...d, ...p }))
  const reset = () => setDraft(source)
  return { draft, setDraft, patch, dirty, reset }
}
