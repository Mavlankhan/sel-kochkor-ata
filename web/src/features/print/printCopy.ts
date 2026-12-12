import type { LocalText } from '../../core/data/types'

// Copy for the printed report, slides and speaker notes. No numbers: they come from data.
export const PC = {
  title: { ru: 'Что видел спутник: сель в Кочкор-Ате 13 июля 2026 года', en: 'What the Satellite Saw: the Kochkor-Ata mudflow of 13 July 2026' },
  subtitle: { ru: 'Что спутники увидели после селя — и чего не увидели', en: 'What satellites saw after the mudflow — and what they did not' },
  author: { ru: 'Бахаутдинов Мавланхан, КГТУ им. И. Раззакова (Бишкек)', en: 'Mavlankhan Bakhautdinov, Kyrgyz State Technical University named after I. Razzakov (Bishkek)' },
  trace: {
    ru: 'Бэкенд основан на TRACE / Data Nebula (github.com/nellyiishh/Data-Nebula-), авторы: команда Data Nebula, используется с разрешения команды.',
    en: 'The backend is based on TRACE / Data Nebula (github.com/nellyiishh/Data-Nebula-) by the Data Nebula team, used with the team’s permission.',
  },
  notOfficial: { ru: 'Студенческий проект. Не официальный продукт МЧС КР. Ничего не проверено на месте.', en: 'A student project. Not an official MChS product. Nothing is checked on the ground.' },
  dsp: { ru: 'Для служебного пользования МЧС КР', en: 'For official use of the MChS of Kyrgyzstan' },
  dspNote: { ru: 'Содержит неопубликованную оперативную информацию МЧС КР. Не распространять.', en: 'Contains unpublished MChS operational information. Do not distribute.' },
  conference: {
    ru: 'Конференция МЧС КР при поддержке ОБСЕ «Региональное сотрудничество в области мониторинга, прогнозирования и снижения риска ЧС в условиях изменения климата», Бишкек, 17–18 декабря 2026',
    en: 'MChS of Kyrgyzstan conference supported by the OSCE “Regional cooperation in monitoring, forecasting and reducing disaster risk under climate change”, Bishkek, 17–18 December 2026',
  },
  event: { ru: 'Событие', en: 'The event' },
  mainFinding: { ru: 'Главное', en: 'Main finding' },
  operational: { ru: 'Оперативная информация МЧС КР (не опубликована)', en: 'MChS operational information (unpublished)' },
  thScope: { ru: 'Где', en: 'Where' },
  thWhat: { ru: 'Что', en: 'What' },
  thValue: { ru: 'Число', en: 'Number' },
  sum: { ru: 'Сумма оперативных цифр по сёлам', en: 'Sum of the operational numbers by village' },
  before: { ru: 'До', en: 'Before' },
  after: { ru: 'После: оранжевым — посветлевшая застройка', en: 'After: brightened built-up land in orange' },
  overlays: { ru: 'Чёрная линия — коридор сая A по рельефу; пунктир — границы сёл (OpenStreetMap).', en: 'Black line — sai A corridor by terrain; dashed — settlement boundaries (OpenStreetMap).' },
  cohCaption: { ru: 'Падение когерентности NISAR (синим): пара через событие минус пара до', en: 'NISAR coherence drop (blue): the pair across the event minus the pair before' },
  questions: { ru: 'Что можно проверить на месте: вопросы к МЧС', en: 'What can be checked on the ground: questions for the MChS' },
  limits: { ru: 'Ограничения', en: 'Limits' },
  sources: {
    ru: 'Данные: NISAR (NASA/ISRO, ASF DAAC), Sentinel-1 через OPERA RTC-S1 (NASA JPL, ASF), Sentinel-2 L2A (ESA Copernicus), GPM IMERG Late (NASA GES DISC), Copernicus DEM GLO-30 (© DLR/Airbus), ESA WorldCover 2021, OpenStreetMap (ODbL).',
    en: 'Data: NISAR (NASA/ISRO, ASF DAAC), Sentinel-1 via OPERA RTC-S1 (NASA JPL, ASF), Sentinel-2 L2A (ESA Copernicus), GPM IMERG Late (NASA GES DISC), Copernicus DEM GLO-30 (© DLR/Airbus), ESA WorldCover 2021, OpenStreetMap (ODbL).',
  },
  page: { ru: 'стр.', en: 'p.' },
  notesTitle: { ru: 'Шпаргалка докладчика', en: 'Speaker notes' },
  notesThree: { ru: 'Три тезиса', en: 'Three points' },
  notesDont: { ru: 'Так говорить нельзя', en: 'Do not say' },
  notesAnswers: { ru: 'Ответы на трудные вопросы', en: 'Answers to hard questions' },
  notesOperational: { ru: 'Только в служебной версии: оперативные цифры МЧС по сёлам', en: 'Official-use version only: MChS operational numbers by village' },
  slideSource: { ru: 'Источник', en: 'Source' },
  slideNotSeen: { ru: 'Чего спутники не увидели', en: 'What the satellites did not see' },
  slideCoh: { ru: 'Радар NISAR: где поверхность изменилась через событие', en: 'NISAR radar: where the surface changed across the event' },
  slideS2: { ru: 'Sentinel-2: до и после схода', en: 'Sentinel-2: before and after the flow' },
  slideRain: { ru: 'Дождь: время совпало, количество — нет', en: 'Rain: the timing matches, the amount does not' },
  slideMatrix: { ru: 'Сверка: кто что увидел', en: 'Cross-check: who saw what' },
} satisfies Record<string, LocalText>

// What the speaker must not claim (from the project's honesty rules). No numbers.
export const DONT: LocalText[] = [
  { ru: '«Спутник увидел сель» или «зону затопления». Говорим: «увидели след / изменение поверхности вдоль сая A».', en: '“The satellite saw the mudflow” or “the flood zone”. Say: “a trace / a surface change along sai A”.' },
  { ru: '«Точность …%». Точность неизвестна; совпадение спутников — согласованность, не точность.', en: '“Accuracy of …%”. Accuracy is unknown; agreement between satellites is consistency, not accuracy.' },
  { ru: '«Над Кочкор-Атой выпало N мм». IMERG — средний дождь по ячейке, а не по селу.', en: '“N mm fell on Kochkor-Ata”. IMERG is the mean over a cell, not over a village.' },
  { ru: '«Здания OSM в коридоре — пострадавшие дома». Это порядок величины, а не учёт ущерба.', en: '“OSM buildings in the corridor are damaged houses”. It is an order of magnitude, not a damage count.' },
  { ru: '«Проверено на месте» и «карта ущерба» — ни того, ни другого нет.', en: '“Checked on the ground” or “damage map” — we have neither.' },
  { ru: '«В Бостоне воды не было». Спутники её не увидели — это вопрос к проверке на месте.', en: '“There was no water in Boston”. The satellites did not see it — a question for a field check.' },
  { ru: 'Номер письма МЧС и оперативные цифры — только из служебной версии и только устно, если это разрешено.', en: 'The MChS letter number and operational numbers — only from the official-use version and only if permitted.' },
]
