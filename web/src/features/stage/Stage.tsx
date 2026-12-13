import { useCallback, useMemo, useState } from 'react'
import type { Corners, EventDetail, Findings, S2Layers } from '../../core/data/types'
import { dataUrl } from '../../core/data/useJson'
import { useLang } from '../../core/i18n/lang'
import { webgl2Available } from '../../core/map/webgl'
import type { FalseCorridors, Terrain3d } from '../hero3d/types'
import { COPY } from '../story/copy'
import { introVariant } from './intro'
import { Landing } from './Landing'
import { SECTIONS } from './sections'
import { StageMap } from './StageMap'
import '../../core/theme/dark.css'
import '../hero3d/hero3d.css'
import './stage.css'

export interface StageData {
  event: EventDetail
  findings: Findings
  layers: S2Layers
  terrain3d: Terrain3d
  shade: { file: string; corners: Corners }
  falseCorridors: FalseCorridors
}

const calmNow = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const LANDING = SECTIONS[0]!

/** The landing: the 3D relief behind (camera "B"), the thesis and key figures in front, the way
 * into the analysis screen and "how it works". */
export function Stage({ data, go }: { data: StageData; go: (route: 'analysis' | 'how') => void }) {
  const lang = useLang()
  const gl = useMemo(() => webgl2Available(), [])
  const calm = useMemo(() => calmNow(), [])
  const variant = useMemo(() => introVariant(), [])
  const [intro, setIntro] = useState<'loading' | 'playing' | 'done'>(gl && !calm ? 'loading' : 'done')
  const [skip, setSkip] = useState(0)
  const onIntro = useCallback((s: 'loading' | 'playing' | 'done') => setIntro(s), [])
  return (
    <div className="stage dark stage-landing">
      <div className="stage-back">
        {gl ? (
          <StageMap section={LANDING} terrain={data.terrain3d} shade={data.shade} layers={data.layers} animate={!calm} variant={variant} skip={skip} onIntro={onIntro} label={COPY.mapLabel[lang]} />
        ) : (
          <figure className="stage-still">
            <img src={dataUrl(LANDING.still)} alt="" className="on" />
          </figure>
        )}
        <div className="hero3d-shade" aria-hidden="true" />
      </div>
      <div className="stage-front">
        <Landing event={data.event} findings={data.findings} falseCorridors={data.falseCorridors} intro={intro} still={!gl || calm} onStart={() => go('analysis')} onHow={() => go('how')} onSkip={() => setSkip((n) => n + 1)} />
      </div>
    </div>
  )
}
