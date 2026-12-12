import type { EventDetail, Findings } from '../../../core/data/types'
import { formatNumber, formatValue } from '../../../core/i18n/format'
import { useLang } from '../../../core/i18n/lang'
import { COPY } from '../copy'
import { valuesOf } from '../findings'
import { Template } from './Template'
import './Cards.css'

export function Cards({ event, findings }: { event: EventDetail; findings: Findings }) {
  const lang = useLang()
  const sai = valuesOf(findings, 'sai_a')
  const kur = valuesOf(findings, 'kurulush')
  const uns = valuesOf(findings, 'unseen')
  const headline = event.reports.find((r) => r.public && r.figures.length > 0)
  const yards = headline?.figures.find((f) => f.key === 'yards_flooded')
  const inside = headline?.figures.find((f) => f.key === 'houses_water_inside')
  const s2 = sai['s2_event']
  const k = kur['k092']
  if (!headline || !yards || !inside || !s2 || !k) throw new Error('findings.json or event.json is missing a card value')
  return (
    <section className="cards" aria-label={`${COPY.cardsSeen[lang]} / ${COPY.cardsUnseen[lang]}`}>
      <article className="card card-seen">
        <h2>{COPY.cardsSeen[lang]}</h2>
        <p className="big num" title={s2.source}>
          {formatValue(s2, lang)}&nbsp;%
        </p>
        <p className="cap">
          <Template text={COPY.seenBigCaption} values={sai} />
        </p>
      </article>
      <article className="card card-unclear">
        <h2>{COPY.cardsUnclear[lang]}</h2>
        <p className="big num" title={k.source}>
          −{formatValue(k, lang)}
        </p>
        <p className="cap">
          <Template text={COPY.unclearBigCaption} values={kur} />
        </p>
      </article>
      <article className="card card-unseen">
        <h2>{COPY.cardsUnseen[lang]}</h2>
        <p className="mid">{lang === 'ru' ? 'Бостон · восточный сай' : 'Boston · the eastern sai'}</p>
        <p className="cap">
          <Template text={COPY.unseenCaption} values={uns} />
        </p>
      </article>
      <article className="card card-mchs">
        <h2>{COPY.cardsMchs[lang]}</h2>
        <p className="big">{formatNumber(yards.value, 0, lang)}</p>
        <p>
          {yards.label[lang]}; {formatNumber(inside.value, 0, lang)} — {inside.label[lang]}
        </p>
        <p className="cap">
          {headline.label[lang]} · {COPY.mchsCaption[lang]}
        </p>
      </article>
    </section>
  )
}
