import type { LocalText } from '../../core/data/types'

// Interface copy. Templates use {placeholders} filled from analysis/findings.json values of
// the finding named next to them, so no number is typed here.
export const COPY = {
  brand: { ru: 'Что видел спутник', en: 'What the Satellite Saw' },
  langSwitch: { ru: 'English', en: 'Русский' },
  heroTitle: {
    ru: 'Сель прошёл через город и три села. Спутники увидели след вдоль одного сая — через центр Кочкор-Аты.',
    en: 'The mudflow went through a town and three villages. Satellites saw its trace along one sai — through central Kochkor-Ata.',
  },
  heroTitleAccentFrom: { ru: 'вдоль одного сая', en: 'along one sai' },
  mchsCaption: { ru: 'не наши измерения', en: 'not our measurements' },
  seenShort: {
    ru: 'Sentinel-2: в застройке у русла посветлело {s2_event} % пикселей против {s2_control} % без события. NISAR: когерентность {coh092_before} → {coh092_event}; среди 100 случайных положений коридора такое падение — в {fc092}.',
    en: 'Sentinel-2: {s2_event}% of built-up pixels by the channel brightened against {s2_control}% without the event. NISAR: coherence {coh092_before} → {coh092_event}; {fc092} of 100 random corridor placements dropped as much.',
  },
  seenHead: { ru: 'Увидели: сай A, центр Кочкор-Аты', en: 'Seen: sai A, central Kochkor-Ata' },
  unseenHead: { ru: 'Не увидели: Бостон, восточный сай', en: 'Not seen: Boston, the eastern sai' },
  unseenShort: {
    ru: 'Сигнал на уровне пар без события: в Бостоне {b_s2_event} % против {b_s2_control} %.',
    en: 'Signal at the level of pairs without the event: Boston {b_s2_event}% against {b_s2_control}%.',
  },
  unclearHead: { ru: 'Неясно: Курулуш', en: 'Unclear: Kurulush' },
  unclearShort: {
    ru: 'Радар видит изменение по всему селу (когерентность −{k092} и −{k156}), оптика — нет. Причина не установлена.',
    en: 'Radar sees a change across the whole village (coherence −{k092} and −{k156}); optical does not. Cause not established.',
  },
  legendBright: { ru: 'застройка посветлела {from} → {to} (Sentinel-2, порог +{thr})', en: 'built-up land brightened {from} → {to} (Sentinel-2, threshold +{thr})' },
  legendCorridor: { ru: 'коридор сая A — ±{buf} м от русла по рельефу', en: 'sai A corridor — ±{buf} m from the channel by terrain' },
  legendTowns: { ru: 'границы сёл (OpenStreetMap)', en: 'settlement boundaries (OpenStreetMap)' },
  mapLabel: { ru: 'Снимок Sentinel-2 Кочкор-Аты после селя', en: 'Sentinel-2 image of Kochkor-Ata after the mudflow' },
  loading: { ru: 'Загрузка данных…', en: 'Loading data…' },
  loadError: { ru: 'Не удалось загрузить данные', en: 'Could not load the data' },
  cardsSeen: { ru: 'Увидели', en: 'Seen' },
  cardsUnclear: { ru: 'Неясно: Курулуш', en: 'Unclear: Kurulush' },
  about: { ru: 'около', en: 'about' },
  cardsUnseen: { ru: 'Не увидели', en: 'Not seen' },
  cardsMchs: { ru: 'По данным МЧС КР', en: 'According to the MChS' },
  seenBigCaption: {
    ru: 'застройки вдоль сая A в Кочкор-Ате посветлело после 13.07; без события — {s2_control} %, в соседних полосах — {s2_band} %',
    en: 'of built-up land along sai A in Kochkor-Ata brightened after 13 July; without the event {s2_control}%, in the bands beside it {s2_band}%',
  },
  unclearBigCaption: {
    ru: 'падение когерентности по всей застройке Курулуша (092D); на 156A — {k156}. Среди 100 таких же участков в других местах — {kp092} и {kp156}. Sentinel-2 изменений не показал.',
    en: 'coherence drop over all built-up land in Kurulush (092D); {k156} on 156A. Among 100 patches of the same shape elsewhere: {kp092} and {kp156}. Sentinel-2 shows no change.',
  },
  unseenCaption: {
    ru: 'Бостон: {b_s2_event} % против {b_s2_control} % без события, когерентность {b_coh_before} → {b_coh_event}. Сай D: {d_s2_event} % против {d_s2_control} %. По данным МЧС, дворы в Бостоне затоплены.',
    en: 'Boston: {b_s2_event}% against {b_s2_control}% without the event, coherence {b_coh_before} → {b_coh_event}. Sai D: {d_s2_event}% against {d_s2_control}%. According to the MChS, yards in Boston were flooded.',
  },
} satisfies Record<string, LocalText>
