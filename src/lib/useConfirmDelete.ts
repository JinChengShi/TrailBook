import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * 两击确认删除：首次点击进入确认态，再次点击同一按钮才执行。
 * 点击按钮以外的任意位置或按 Esc 取消，不依赖超时自动失效。
 */
export function useConfirmDelete<K extends string | number>() {
  const [pendingId, setPendingId] = useState<K | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (pendingId == null) return
    const onPointerDown = (event: PointerEvent) => {
      if (buttonRef.current?.contains(event.target as Node)) return
      setPendingId(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPendingId(null)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [pendingId])

  const request = useCallback((id: K) => setPendingId(id), [])
  const cancel = useCallback(() => setPendingId(null), [])

  return { pendingId, buttonRef, request, cancel }
}
