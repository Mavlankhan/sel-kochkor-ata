import type { EventDetail, Findings, S2Layers } from '../../../core/data/types'
import { formatDate, formatNumber } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'
import { COPY } from '../copy'
import { valuesOf } from '../findings'
import { LayerMap } from '../../../core/map/LayerMap'
import { dataUrl } from '../../../core/data/useJson'
import { Template } from './Template'
import './Hero.css'

interface Props {
  event: EventDetail
  findings: Findings
  layers: S2Layers
  bufferM: number
}

/** The inner part of an image placed by its corners: the warped scene has slanted nodata
 * edges, so the view stays a few per cent inside them. */
function inset(c: S2Layers['corners'], k = 0.05): [number, number, number, number] {
  const [[w, n], [e], [, s]] = [c[0], c[1], c[2]]
  const dx = (e - w) * k
  const dy = (n - s) * k
  return [w + dx, s + dy, e - dx, n - dy]
}

export function Hero({ event, findings, layers, bufferM }: Props) {
  const lang = useLang()
  const headline = event.reports.find((r) => r.public && r.figures.length > 0)
  const mask = layers.layers['brightened_built_up']
  const after = event.stacks.find((s) => s.id === 'kochkor-ata-s2')?.event_pair?.[1]
  if (!headline || !mask || !after) throw new Error('event.json or layers/s2/index.json is missing a part the hero needs')
  const title = COPY.heroTitle[lang]
  const cut = title.indexOf(COPY.heroTitleAccentFrom[lang])
  const date = formatDate(event.date, lang)
  const legendValues = {
    from: { value: (mask.from ?? '').slice(8, 10) + '.' + (mask.from ?? '').slice(5, 7), digits: null, source: 'layers/s2/index.json#layers/brightened_built_up/from' },
    to: { value: (mask.to ?? '').slice(8, 10) + '.' + (mask.to ?? '').slice(5, 7), digits: null, source: 'layers/s2/index.json#layers/brightened_built_up/to' },
    thr: { value: mask.threshold ?? 0, digits: 2, source: 'layers/s2/index.json#layers/brightened_built_up/threshold' },
    buf: { value: bufferM, digits: 0, source: 'analysis/config.json#terrain/corridor_buffer_m' },
  }
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-text">
        <p className="kicker">
          <span className="when">
            {date} · {COPY.about[lang]} {event.time_local}
          </span>{' '}
          · {event.place[lang]}
        </p>
        <h1 id="hero-title">
          {cut > 0 ? (
            <>
              {title.slice(0, cut)}
              <em>{title.slice(cut)}</em>
            </>
          ) : (
            title
          )}
        </h1>
        <div className="mchs">
          {headline.figures
            .filter((f) => f.key === 'yards_flooded' || f.key === 'houses_water_inside')
            .map((f) => (
              <div className="mchs-row" key={f.key}>
                <span className="mchs-n" title={`event.json#reports/${headline.id}/${f.key}`}>
                  {formatNumber(f.value, 0, lang)}
                </span>
                <span>{f.label[lang]}</span>
              </div>
            ))}
          <p className="mchs-src">
            {headline.source.url ? <a href={headline.source.url}>{headline.label[lang]}</a> : headline.label[lang]} ·{' '}
            {COPY.mchsCaption[lang]}
          </p>
        </div>
        <ul className="found">
          <li className="seen">
            <b>{COPY.seenHead[lang]}</b>
            <span>
              <Template text={COPY.seenShort} values={valuesOf(findings, 'sai_a')} />
            </span>
          </li>
          <li className="unclear">
            <b>{COPY.unclearHead[lang]}</b>
            <span>
              <Template text={COPY.unclearShort} values={valuesOf(findings, 'kurulush')} />
            </span>
          </li>
          <li className="unseen">
            <b>{COPY.unseenHead[lang]}</b>
            <span>
              <Template text={COPY.unseenShort} values={valuesOf(findings, 'unseen')} />
            </span>
          </li>
        </ul>
      </div>
      <figure className="hero-map">
        <LayerMap
          bounds={[72.452, 41.018, 72.515, 41.078]}
          fit="cover"
          maxBounds={inset(layers.corners)}
          images={[
            { id: 'scene', url: dataUrl(layers.layers[after]?.file ?? ''), corners: layers.corners, saturation: -0.45 },
            { id: 'mask', url: dataUrl(mask.file), corners: layers.corners, nearest: true },
          ]}
          vectors={[
            { id: 'towns', url: dataUrl('analysis/settlements.geojson'), kind: 'line', color: '#ffffff', width: 1.5, dash: [2, 2] },
            { id: 'corridors', url: dataUrl('analysis/corridors.geojson'), kind: 'line', color: '#111418', width: 3, filter: ['==', ['get', 'sai'], 'A'] },
          ]}
          markers={event.settlements.filter((s) => s.lon != null && s.lat != null).map((s) => ({ lon: s.lon as number, lat: s.lat as number, label: s.names[0] ?? '' }))}
          attribution="Sentinel-2 L2A © ESA Copernicus · OSM"
          label={COPY.mapLabel[lang]}
        />
        <figcaption className="legend">
          <span>
            <i className="sw-signal" />
            <Template text={COPY.legendBright} values={legendValues} />
          </span>
          <span>
            <i className="sw-corridor" />
            <Template text={COPY.legendCorridor} values={legendValues} />
          </span>
          <span>
            <i className="sw-towns" />
            {COPY.legendTowns[lang]}
          </span>
        </figcaption>
      </figure>
    </section>
  )
}
