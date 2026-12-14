import { useEffect, useMemo, useRef, useState } from 'react'
import type { FindingValue, Findings, S2Layers } from '../../core/data/types'
import { all } from '../../core/data/all'
import { dataUrl, useJson } from '../../core/data/useJson'
import { formatDate, formatNumber, formatValue } from '../../core/i18n/format'
import { useLang, type Lang } from '../../core/i18n/lang'
import { COPY } from '../story/copy'
import { valuesOf } from '../story/findings'
import { HW } from './howCopy'
import '../../core/theme/dark.css'
import './how.css'

interface Copy { kind: 'real' | 'copy'; stack?: string; n?: number; drop?: number; as_low?: boolean }
interface FC { features: { properties: Copy; geometry: { type: string; coordinates: number[][][][] | number[][][] } }[] }
interface Observed { stacks: Record<string, { observed_drop: number }> }

const STEPS = ['before', 'after', 'diff', 'mask', 'check'] as const
type Step = (typeof STEPS)[number]
const T092 = 'kochkor-ata-nisar-092d'
const FALL_MS = 3000

/** "How it works": the method in five steps over one picture of the change area. */
export function HowPage({ onBack, onOpen }: { onBack: () => void; onOpen: () => void }) {
  const lang = useLang()
  const data = all({
    layers: useJson<S2Layers>('layers/s2/index.json'),
    findings: useJson<Findings>('analysis/findings.json'),
    copies: useJson<FC>('analysis/false-corridors.geojson'),
    fc: useJson<Observed>('analysis/false-corridors.json'),
  })
  if (typeof data === 'string') return <p className="how-status" role="alert">{COPY.loadError[lang]}: {data}</p>
  if (data === null) return <p className="how-status">{COPY.loading[lang]}</p>
  return <How {...data} onBack={onBack} onOpen={onOpen} />
}

function How({ layers, findings, copies, fc, onBack, onOpen }: { layers: S2Layers; findings: Findings; copies: FC; fc: Observed; onBack: () => void; onOpen: () => void }) {
  const lang = useLang()
  const [step, setStep] = useState<Step>('before')
  const [shown, setShown] = useState(0)
  const calm = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, [])
  const refs = useRef<(HTMLElement | null)[]>([])

  // the step whose text is in the middle of the screen drives the picture
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) setStep((e.target as HTMLElement).dataset['step'] as Step)
      },
      { rootMargin: '-45% 0px -45% 0px' },
    )
    refs.current.forEach((r) => r && io.observe(r))
    return () => io.disconnect()
  }, [])

  // the 100 copies fall in one after another on the last step (all at once when calm)
  useEffect(() => {
    if (step !== 'check' || calm) return
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const k = Math.min(100, Math.round(((now - t0) / FALL_MS) * 100))
      setShown(k)
      if (k < 100) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [step, calm])
  const nShown = calm ? 100 : shown

  const s2 = layers.layers['brightened_built_up']
  const before = layers.layers[s2?.from ?? '']
  const after = layers.layers[s2?.to ?? '']
  const lim = valuesOf(findings, 'l_thresholds')
  const sai = valuesOf(findings, 'sai_a')
  const [w0, n0] = layers.corners[0]
  const [e0, s0] = layers.corners[2]
  const proj = (lon: number, lat: number) => `${(((lon - w0) / (e0 - w0)) * 1000).toFixed(1)},${(((n0 - lat) / (n0 - s0)) * 1000).toFixed(1)}`
  const pathOf = (g: FC['features'][number]['geometry']) => {
    const polys = (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]) as number[][][][]
    return polys.map((poly) => poly.map((ring) => `M${ring.map(([x, y]) => proj(x!, y!)).join('L')}Z`).join('')).join('')
  }
  const real = copies.features.find((f) => f.properties.kind === 'real')
  const mine = copies.features.filter((f) => f.properties.kind === 'copy' && f.properties.stack === T092)
  const visible = mine.filter((f) => (f.properties.n ?? 0) <= nShown)
  const asLow = visible.filter((f) => f.properties.as_low).length
  const v = (x: FindingValue | undefined) => (x ? formatValue(x, lang) : '—')
  const dates = { before: s2?.from ?? '', after: s2?.to ?? '' }
  const texts: Record<Step, React.ReactNode> = {
    before: <>{HW.before.text[lang]}</>,
    after: <>{HW.after.text[lang]}</>,
    diff: (
      <>
        {HW.diff.text[lang]} <b className="num">+{v(lim['thr_bright'])}</b> {HW.diff.text2[lang]}
      </>
    ),
    mask: (
      <>
        {HW.mask.text[lang]} <b className="num">{v(sai['s2_event'])}&nbsp;%</b> {HW.mask.text2[lang]} <b className="num">{v(sai['s2_control'])}&nbsp;%</b> {HW.mask.text3[lang]}
      </>
    ),
    check: (
      <>
        {HW.check.text[lang]} <b className="num">{v(sai['fc092'])}</b> {HW.check.of[lang]} (092D) {HW.check.and[lang]} <b className="num">{v(sai['fc156'])}</b> {HW.check.of[lang]} (156A). {HW.check.text2[lang]} <b className="num">{formatNumber(fc.stacks[T092]?.observed_drop ?? NaN, 2, lang)}</b>.
      </>
    ),
  }
  const title = (s: Step, l: Lang) => (s === 'before' || s === 'after' ? `${HW[s].title[l]} · ${formatDate(dates[s], l)}` : HW[s].title[l])
  return (
    <div className="how dark">
      <header className="how-head">
        <button type="button" className="how-back" onClick={onBack}>
          ← {HW.menu[lang]}
        </button>
        <h1>{HW.title[lang]}</h1>
      </header>
      <div className="how-body">
        <figure className={`how-fig how-${step}`} aria-label={title(step, lang)}>
          <div className="how-frame">
            <img className="how-img how-img-before" src={dataUrl(before?.file ?? '')} alt="" />
            <img className="how-img how-img-after" src={dataUrl(after?.file ?? '')} alt="" />
            <img className="how-img how-img-mask" src={dataUrl(s2?.file ?? '')} alt="" />
            <svg className="how-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
              {visible.map((f) => (
                <path key={f.properties.n} d={pathOf(f.geometry)} className={f.properties.as_low ? 'how-copy low' : 'how-copy'} />
              ))}
              {real && <path d={pathOf(real.geometry)} className="how-real" />}
            </svg>
            {step === 'check' && (
              <div className="how-counter" aria-live="polite">
                <span className="mono">
                  {formatNumber(asLow, 0, lang)} {HW.check.ofWord[lang]} {formatNumber(visible.length, 0, lang)}
                </span>
                <span>{HW.counter[lang]} · 092D</span>
              </div>
            )}
          </div>
          <figcaption>{title(step, lang)}</figcaption>
        </figure>
        <ol className="how-steps">
          {STEPS.map((s, i) => (
            <li key={s} ref={(el) => { refs.current[i] = el }} data-step={s} className={s === step ? 'on' : ''}>
              <p className="how-n mono">{i + 1}</p>
              <h2>{title(s, lang)}</h2>
              <p>{texts[s]}</p>
            </li>
          ))}
          <li className="how-end">
            <button type="button" className="start" onClick={onOpen}>
              {HW.open[lang]} →
            </button>
          </li>
        </ol>
      </div>
    </div>
  )
}
