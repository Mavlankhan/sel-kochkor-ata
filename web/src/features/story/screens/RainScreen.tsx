import type { Findings } from '../../../core/data/types'
import { useLang } from '../../../core/i18n/lang'
import { Template } from '../components/Template'
import { findingOf } from '../findings'
import { SC } from '../screensCopy'
import type { RainJson } from './analysisTypes'
import { Bars } from './Bars'
import { Section } from './Section'

const LOCAL_H = 6 // Asia/Bishkek

export function RainScreen({ rain, findings }: { rain: RainJson; findings: Findings }) {
  const lang = useLang()
  const days = Object.keys(rain.daily_mm).sort()
  const eventDay = rain.event_time_utc.slice(0, 10)
  const daily = days.filter((d) => d <= eventDay)
  const half = Object.keys(rain.half_hourly_mm).sort().filter((t) => t.startsWith(eventDay))
  const local = (t: string) => {
    const d = new Date(t)
    d.setUTCHours(d.getUTCHours() + LOCAL_H)
    return d.toISOString().slice(11, 16)
  }
  // the half hour that starts at the event time: the line is drawn at its start
  const eventIdx = half.findIndex((t) => t.slice(11, 16) === rain.event_time_utc.slice(11, 16))
  return (
    <Section id="rain" title={SC.rainTitle[lang]} tone="surface">
      <p className="lead">
        <Template text={findingOf(findings, 'rain')} values={findingOf(findings, 'rain').values} />
      </p>
      <figure className="figure">
        <figcaption>{SC.rainHalf[lang]}</figcaption>
        <Bars
          values={half.map((t) => rain.half_hourly_mm[t]?.['A'] ?? 0)}
          labels={half.map(local)}
          marker={eventIdx >= 0 ? eventIdx : undefined}
          unit={lang === 'ru' ? 'мм' : 'mm'}
          label={SC.rainHalf[lang]}
        />
        <p className="note">
          <span className="key-line" /> {SC.rainEvent[lang]} · {SC.rainCell[lang]}
        </p>
      </figure>
      <figure className="figure">
        <figcaption>{SC.rainDaily[lang]}</figcaption>
        <Bars
          values={daily.map((d) => rain.daily_mm[d]?.['A'] ?? 0)}
          labels={daily.map((d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`)}
          highlight={daily.length - 1}
          unit={lang === 'ru' ? 'мм' : 'mm'}
          label={SC.rainDaily[lang]}
        />
      </figure>
    </Section>
  )
}
