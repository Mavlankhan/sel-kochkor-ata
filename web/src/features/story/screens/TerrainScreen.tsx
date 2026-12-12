import { LayerMap } from '../../../core/map/LayerMap'
import { dataUrl } from '../../../core/data/useJson'
import type { EventDetail } from '../../../core/data/types'
import { useLang } from '../../../core/i18n/lang'
import { SC } from '../screensCopy'
import type { TerrainJson } from './analysisTypes'
import { Num } from './Num'
import { Section } from './Section'

const SAI_COLOR: Record<string, string> = { A: '#c2410c', C: '#4b5360', D: '#1d5fa8' }

export function TerrainScreen({ terrain, event }: { terrain: TerrainJson; event: EventDetail }) {
  const lang = useLang()
  const colorBy: ['match', ['get', string], ...string[]] = ['match', ['get', 'sai'], ...Object.entries(SAI_COLOR).flat(), '#888888']
  const src = 'analysis/terrain.json#sais'
  return (
    <Section id="terrain" title={SC.terrainTitle[lang]}>
      <p className="lead">{SC.terrainLead[lang]}</p>
      <div className="split">
        <figure className="map-frame tall">
          <LayerMap
            bounds={terrain.bbox_relief}
            images={[{ id: 'shade', url: dataUrl(terrain.hillshade.file), corners: terrain.hillshade.corners }]}
            vectors={[
              { id: 'basins', url: dataUrl('analysis/basins.geojson'), kind: 'fill', color: colorBy as never, opacity: 0.22 },
              { id: 'basins-edge', url: dataUrl('analysis/basins.geojson'), kind: 'line', color: colorBy as never, width: 2 },
              { id: 'corridors', url: dataUrl('analysis/corridors.geojson'), kind: 'line', color: '#111418', width: 2 },
              { id: 'towns', url: dataUrl('analysis/settlements.geojson'), kind: 'line', color: '#111418', width: 1.5, dash: [2, 2] },
            ]}
            markers={event.settlements.filter((s) => s.lon != null && s.lat != null).map((s) => ({ lon: s.lon as number, lat: s.lat as number, label: s.names[0] ?? '' }))}
            attribution="Copernicus DEM GLO-30 © DLR/Airbus · OSM"
            label={SC.terrainTitle[lang]}
          />
          <figcaption className="legend-inline">
            {Object.entries(SAI_COLOR).map(([k, c]) => (
              <span key={k}>
                <i style={{ background: c, opacity: 0.6 }} />
                {SC.terrainLegendBasin[lang]} {k}
              </span>
            ))}
            <span>
              <i className="sw-line" />
              {SC.terrainLegendCorridor[lang]}
            </span>
          </figcaption>
        </figure>
        <div>
          <table className="data">
            <thead>
              <tr>
                <th>{SC.thSai[lang]}</th>
                <th className="r">{SC.thArea[lang]}</th>
                <th className="r">{SC.thRelief[lang]}</th>
                <th className="r">{SC.thSlope[lang]}</th>
                <th>{SC.thNote[lang]}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(terrain.sais).map(([k, s]) => (
                <tr key={k}>
                  <th scope="row">
                    <i className="dot" style={{ background: SAI_COLOR[k] }} /> {k}
                  </th>
                  <td className="r"><Num value={s.area_km2} digits={1} source={`${src}/${k}/area_km2`} /></td>
                  <td className="r"><Num value={s.relief_m} digits={0} source={`${src}/${k}/relief_m`} /></td>
                  <td className="r"><Num value={s.mean_slope_deg} digits={1} source={`${src}/${k}/mean_slope_deg`} /></td>
                  <td>{SC.saiNotes[k]?.[lang] ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">{SC.terrainFan[lang]}</p>
        </div>
      </div>
    </Section>
  )
}
