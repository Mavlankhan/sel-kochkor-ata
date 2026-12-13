import type { LocalText } from '../../core/data/types'

// Copy for the week timeline. No numbers here: numbers and dates come from data/web/ only.
export const TC = {
  title: { ru: 'Неделя после схода: дождь и снимки', en: 'The week after: rain and images' },
  lead: {
    ru: 'Получасовой дождь IMERG над водосбором сая A и каждый снимок, прошедший над сёлами. Под каждым снимком — что он показал в застройке коридора сая A в Кочкор-Ате.',
    en: 'Half-hourly IMERG rain over the catchment of sai A and every image taken over the villages. Under each image: what it showed on built-up land in the corridor of sai A in Kochkor-Ata.',
  },
  chart: { ru: 'Дождь по получасам и снимки, местное время (UTC+6)', en: 'Rain by half hour and image passes, local time (UTC+6)' },
  rainUnit: { ru: 'мм за полчаса', en: 'mm per half hour' },
  event: { ru: 'сход', en: 'the flow' },
  noData: { ru: 'нет получасовых данных в выгрузке', en: 'no half-hourly data exported' },
  coverage: { ru: 'Получасовой IMERG выгружен с', en: 'Half-hourly IMERG exported from' },
  to: { ru: 'по', en: 'to' },
  localTime: { ru: 'местного', en: 'local time' },
  cell: {
    ru: 'Дождь — средний по ячейкам IMERG над водосбором, а не над улицей.',
    en: 'Rain is the mean over IMERG cells above the catchment, not rain over a street.',
  },
  after: { ru: 'через', en: 'after' },
  hours: { ru: 'ч', en: 'h' },
  days: { ru: 'сут', en: 'days' },
  sameDay: { ru: 'в день схода, до него', en: 'on the day, before the flow' },
  verdict: {
    seen: { ru: 'видно', en: 'seen' },
    unclear: { ru: 'неясно', en: 'unclear' },
    unseen: { ru: 'не видно', en: 'not seen' },
    before: { ru: 'до схода', en: 'before' },
  } satisfies Record<string, LocalText>,
  s2Bright: { ru: 'посветлело пикселей, против пары без события', en: 'pixels brightened, against the pair without the event' },
  s2Before: { ru: 'посветлело пикселей к утру дня схода (пара', en: 'pixels brightened by the morning of the day (pair' },
  radarBright: { ru: 'яркость радара выросла, против соседних полос', en: 'radar brightness rose, against the bands beside it' },
  radarBrightRain: {
    ru: 'яркость радара выросла, против соседних полос; днём 14.07 был дождь — может быть влагой, доводом не считаем',
    en: 'radar brightness rose, against the bands beside it; it rained on the afternoon of 14 July, so this may be moisture and is not counted as evidence',
  },
  radarBrightAlone: { ru: 'яркость радара выросла', en: 'radar brightness rose' },
  coherence: { ru: 'когерентность, пара до → через событие', en: 'coherence, pair before → across the event' },
  notProcessed: { ru: 'в плане, не обработан', en: 'planned, not processed' },
} as const
