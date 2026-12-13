/** Before/after divider with the handle on the line itself (drag, touch, or arrow keys).
 * `split` is the left edge of the "after" map, in %. */
export function Swipe({ split, setSplit, wrap, before, after, label }: {
  split: number
  setSplit: (f: (s: number) => number) => void
  wrap: React.RefObject<HTMLDivElement | null>
  before: string
  after: string
  label: string
}) {
  const onDrag = (clientX: number) => {
    const r = wrap.current?.getBoundingClientRect()
    if (!r) return
    setSplit(() => Math.min(98, Math.max(2, ((clientX - r.left) / r.width) * 100)))
  }
  return (
    <>
      <div className="an-swipe-tag an-swipe-tag--left">{before}</div>
      <div className="an-swipe-tag an-swipe-tag--right">{after}</div>
      <div
        className="an-swipe"
        style={{ left: `${split}%` }}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setSplit((s) => Math.max(2, s - 2))
          if (e.key === 'ArrowRight') setSplit((s) => Math.min(98, s + 2))
        }}
        onPointerDown={(e) => {
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
          onDrag(e.clientX)
        }}
        onPointerMove={(e) => {
          if ((e.target as HTMLElement).hasPointerCapture(e.pointerId)) onDrag(e.clientX)
        }}
      >
        <span className="an-swipe-knob" aria-hidden="true">
          ⇆
        </span>
      </div>
    </>
  )
}
