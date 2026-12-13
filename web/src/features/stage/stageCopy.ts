import type { LocalText } from '../../core/data/types'
import type { SectionId } from './sections'

// Copy for the section shell. No numbers here: numbers come from data/web/ only.
export const STC = {
  start: { ru: 'Начать', en: 'Start' },
  open: { ru: 'Открыть анализ', en: 'Open the analysis' },
  how: { ru: 'Как это работает', en: 'How it works' },
  howStub: { ru: 'Метод в пять шагов: снимок до → после → разница → маска → проверка ложными коридорами. Страница собирается следующей.', en: 'The method in five steps: before → after → difference → mask → check with false corridors. This page is built next.' },
  back: { ru: 'Назад', en: 'Back' },
  next: { ru: 'Далее', en: 'Next' },
  sections: { ru: 'Разделы', en: 'Sections' },
  of: { ru: 'из', en: 'of' },
  keys: { ru: 'Стрелки ← → на клавиатуре тоже листают разделы', en: 'The ← → keys also move between sections' },
  stub: { ru: 'Заглушка каркаса: наполнение раздела — следующий шаг.', en: 'Skeleton placeholder: the section is filled in next.' },
  channelCaption: {
    ru: 'Белая линия — русло сая A по рельефу Copernicus DEM: куда рельеф отправляет воду, не путь селя',
    en: 'White line: sai A’s channel from the Copernicus DEM — where the terrain sends water, not the mudflow’s path',
  },
  stillNote: { ru: 'Статичный кадр: браузер без WebGL2 или включено «меньше движения»', en: 'Still frame: no WebGL2 in this browser, or reduced motion is on' },
  plans: {
    landing: { ru: '', en: '' },
    rain: {
      ru: 'Шкала времени недели после схода: дождь IMERG по получасам и пролёты спутников с вердиктами.',
      en: 'Timeline of the week after the flow: half-hourly IMERG rain and satellite passes with verdicts.',
    },
    terrain: {
      ru: 'Рельеф трёх водосборов, их русла и таблица: площадь, перепад, уклон, куда выходит сай.',
      en: 'Terrain of the three catchments, their channels and a table: area, relief, slope, where each sai runs.',
    },
    'sai-a': {
      ru: 'Шторка до/после Sentinel-2 с ручкой на линии раздела и когерентность NISAR по двум трекам.',
      en: 'Sentinel-2 before/after with the handle on the divider, and NISAR coherence on two tracks.',
    },
    check: {
      ru: 'Сто копий коридора сая A в случайных местах снимка и счётчик: сколько из них дали такое же падение.',
      en: 'A hundred copies of sai A’s corridor at random places in the image, and a counter of how many dropped as much.',
    },
    unseen: {
      ru: 'Курулуш (радар видит, оптика нет), Бостон и сай D (не увидели) — на стеклянных карточках.',
      en: 'Kurulush (radar sees, optics do not), Boston and sai D (not seen), on glass cards.',
    },
    console: {
      ru: 'Пульт события: переключатель слоёв, показатели, мини-шкала, матрица «метод × место», вопросы для проверки.',
      en: 'Event console: layer switch, key figures, mini timeline, method × place matrix, questions to check.',
    },
    field: {
      ru: 'Вопросы к МЧС для проверки на месте и ограничения метода.',
      en: 'Questions for the MChS to check on the ground, and the limits of the method.',
    },
  } satisfies Record<SectionId, LocalText>,
} as const
