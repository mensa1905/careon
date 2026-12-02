import { useEffect, useRef } from 'react'
import type { ScreenKey } from './types'

/* ────────────────────────────────────────────────────────────
 * 브라우저 히스토리 연동 — 화면 이동·모달/미리보기·모바일 서랍을
 * history에 쌓아, Android 뒤로가기가 '앱 닫기' 대신 '한 단계 되돌리기'
 * (열린 창 닫기 → 직전 메뉴 → … → 일일 현황판)가 되게 한다.
 *
 * 원칙
 *  · 항목마다 고유 eid를 넣어 history.state에 기록한다 → 새로고침·앞뒤 이동에도 안전.
 *  · popstate에서는 절대 pushState를 다시 하지 않는다(플래그 없이 '적용만' 수행).
 *  · 모달을 화면에서 직접 닫으면 그 항목만 history.back()으로 걷어내고,
 *    걷어내지 못한 항목은 지나갈 때 한 번 더 건너뛴다(죽은 항목 skip).
 *  · URL hash는 건드리지 않는다(보호자 전자서명 #sign/... 보존).
 * ──────────────────────────────────────────────────────────── */

interface NavState {
  __ac: 1
  eid: string
  sc?: ScreenKey
  ov?: string
}

let ready = false
let seq = 0
/** 우리가 만든 히스토리 항목(eid)의 순서 */
let chain: string[] = []
/** 현재 위치 — chain의 인덱스 (-1이면 우리 항목 밖) */
let idx = -1
let getScreen: () => ScreenKey = () => 'home'
let applyScreen: (k: ScreenKey) => void = () => {}
/** 열려 있는 창(모달·서랍) — eid → 닫기 함수 (열린 순서 유지) */
const overlays = new Map<string, () => void>()
/** 같은 항목을 두 번 건너뛰지 않도록 하는 잠금 */
let skipping = false

const newEid = () => `ac${++seq}`

function stateOf(): NavState | null {
  const s = window.history.state as NavState | null
  return s && s.__ac === 1 ? s : null
}

function url(): string {
  return location.pathname + location.search + location.hash
}

function indexOf(eid: string | undefined): number {
  if (!eid) return -1
  return chain.indexOf(eid)
}

/** 열린 창 가운데 이 위치보다 위에서 열린 것들을 위에서부터 닫는다. */
function closeOverlaysAbove(limit: number) {
  const targets: string[] = []
  overlays.forEach((_close, eid) => {
    const k = indexOf(eid)
    if (k === -1 || k > limit) targets.push(eid)
  })
  for (let i = targets.length - 1; i >= 0; i--) {
    const eid = targets[i]
    const close = overlays.get(eid)
    overlays.delete(eid)
    try {
      close?.()
    } catch {
      /* 닫기 실패는 무시 — 화면은 이미 되돌아간 상태 */
    }
  }
}

function adopt(st: NavState) {
  const k = indexOf(st.eid)
  if (k >= 0) {
    idx = k
    return
  }
  /* 새로고침 등으로 chain을 잃었을 때 — 이 항목을 새 기준점으로 삼는다 */
  chain = [st.eid]
  idx = 0
}

function onPop(): void {
  const st = stateOf()

  if (!st) {
    /* 앱 밖(다른 사이트·새 탭)으로 나가는 중 — 열린 창만 정리한다 */
    idx = -1
    closeOverlaysAbove(-1)
    return
  }

  const prev = idx
  adopt(st)
  const wentBack = prev < 0 ? true : idx < prev

  if (wentBack) closeOverlaysAbove(idx)
  else closeOverlaysAbove(idx - 1)

  /* 모달 항목인데 그 창이 이미 닫혀 있다 = 죽은 항목 → 한 칸 더 되돌린다 */
  if (st.ov && !overlays.has(st.ov)) {
    if (skipping) {
      skipping = false
      /* 더는 건너뛸 곳이 없으면 화면만 복원하고 멈춘다 */
      if (st.sc) applyScreen(st.sc)
      return
    }
    skipping = true
    window.history.back()
    return
  }
  skipping = false

  if (st.sc) applyScreen(st.sc)
}

/** 앱이 화면을 그리기 시작할 때 한 번 호출한다. */
export function initHistoryNav(opts: { getScreen: () => ScreenKey; applyScreen: (k: ScreenKey) => void }) {
  getScreen = opts.getScreen
  applyScreen = opts.applyScreen
  if (ready) return
  ready = true

  const cur = stateOf()
  if (cur) {
    chain = [cur.eid]
    idx = 0
  } else {
    const eid = newEid()
    chain = [eid]
    idx = 0
    window.history.replaceState({ __ac: 1, eid, sc: getScreen() } satisfies NavState, '', url())
  }

  window.addEventListener('popstate', onPop)
  /* 뒤로가기 캐시(bfcache)에서 되살아난 경우 위치만 다시 맞춘다 */
  window.addEventListener('pageshow', (e) => {
    if (!(e as PageTransitionEvent).persisted) return
    const st = stateOf()
    if (!st) return
    adopt(st)
    if (st.sc) applyScreen(st.sc)
  })
}

/** 메뉴·탭 이동 — 새 항목을 쌓는다. */
export function pushScreen(sc: ScreenKey) {
  if (!ready) return
  const cur = stateOf()
  if (cur && !cur.ov && cur.sc === sc) return
  if (cur?.ov) {
    /* 열려 있던 창이 닫히면서 화면이 바뀌는 경우(모바일 메뉴 서랍에서 메뉴 선택 등)
       — 창 항목을 그대로 화면 항목으로 바꿔 죽은 항목을 남기지 않는다. */
    overlays.delete(cur.ov)
    window.history.replaceState({ __ac: 1, eid: cur.eid, sc } satisfies NavState, '', url())
    return
  }
  const eid = newEid()
  chain = chain.slice(0, idx + 1)
  chain.push(eid)
  idx = chain.length - 1
  window.history.pushState({ __ac: 1, eid, sc } satisfies NavState, '', url())
}

/** 현재 항목을 다른 화면으로 바꾼다(탭 닫기·초기화처럼 '되돌아갈 곳'을 남기지 않을 때). */
export function replaceScreen(sc: ScreenKey) {
  if (!ready) return
  const cur = stateOf()
  const eid = cur?.eid ?? newEid()
  if (!cur) {
    chain = [eid]
    idx = 0
  }
  window.history.replaceState({ __ac: 1, eid, sc } satisfies NavState, '', url())
}

/** 모달·미리보기·서랍이 열릴 때 항목을 하나 쌓고, 닫을 때 걷어낸다. */
export function pushOverlay(close: () => void): string {
  if (!ready) return ''
  const eid = newEid()
  chain = chain.slice(0, idx + 1)
  chain.push(eid)
  idx = chain.length - 1
  overlays.set(eid, close)
  window.history.pushState({ __ac: 1, eid, sc: getScreen(), ov: eid } satisfies NavState, '', url())
  return eid
}

export function popOverlay(eid: string) {
  if (!ready || !eid) return
  if (!overlays.has(eid)) return
  overlays.delete(eid)
  /* 그 항목이 지금 위치일 때만 걷어낸다. 아니면 지나갈 때 skip 처리된다. */
  const cur = stateOf()
  if (cur?.eid === eid) window.history.back()
}

/**
 * 뒤로가기 한 번으로 닫히는 창. `open`이 참이 되는 순간 히스토리에 쌓이고,
 * 뒤로가기·직접 닫기 어느 쪽이든 닫히면 항목도 함께 정리된다.
 */
export function useBackClose(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])
  useEffect(() => {
    if (!open) return
    const eid = pushOverlay(() => closeRef.current())
    return () => popOverlay(eid)
  }, [open])
}
