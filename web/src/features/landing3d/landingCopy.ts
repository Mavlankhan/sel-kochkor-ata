import type { LocalText } from '../../core/data/types'

// Copy for the illustrated landing. No numbers here: numbers come from data/web/ only.
export const LC = {
  caption: {
    ru: 'Иллюстрация по рельефу Copernicus DEM. Путь потока — по рельефу, не наблюдение',
    en: 'Illustration from the Copernicus DEM terrain. The flow follows the terrain; it is not an observation',
  },
  open: { ru: 'Открыть анализ', en: 'Open the analysis' },
  how: { ru: 'Как это работает', en: 'How it works' },
  stepsTitle: { ru: 'Что мы сделали', en: 'What we did' },
  steps: [
    { icons: ['terrain'], title: { ru: 'Рельеф', en: 'Terrain' }, text: { ru: 'Водосборы и русла трёх саёв по Copernicus DEM', en: 'Catchments and channels of three sais from the Copernicus DEM' } },
    { icons: ['rain'], title: { ru: 'Дождь', en: 'Rain' }, text: { ru: 'Когда и сколько выпало над водосбором (GPM IMERG)', en: 'When and how much rain fell over the catchment (GPM IMERG)' } },
    { icons: ['optical', 'radar'], title: { ru: 'Снимки', en: 'Images' }, text: { ru: 'Где посветлела застройка (Sentinel-2) и изменилась поверхность (NISAR, Sentinel-1)', en: 'Where built-up land brightened (Sentinel-2) and the surface changed (NISAR, Sentinel-1)' } },
    { icons: ['check'], title: { ru: 'Проверка', en: 'Check' }, text: { ru: 'Сто ложных коридоров: случайно ли совпадение', en: 'A hundred false corridors: is the match a coincidence?' } },
  ] as { icons: string[]; title: LocalText; text: LocalText }[],
  still: { ru: 'Статичный кадр: браузер без WebGL2 или включено «меньше движения»', en: 'Still frame: no WebGL2 in this browser, or reduced motion is on' },
} as const
