// Copy for "How it works". No numbers here: numbers come from data/web/ only.
export const HW = {
  menu: { ru: 'Меню', en: 'Menu' },
  title: { ru: 'Как это работает: метод в пять шагов', en: 'How it works: the method in five steps' },
  open: { ru: 'Открыть анализ', en: 'Open the analysis' },
  counter: { ru: 'так же сильно, как настоящий', en: 'as strong as the real one' },
  before: {
    title: { ru: 'Снимок до', en: 'Before' },
    text: { ru: 'Sentinel-2 за два дня до схода: тот же час съёмки, облаков над сёлами нет. Это точка отсчёта.', en: 'Sentinel-2 two days before the flow: the same hour of the pass, no cloud over the villages. This is the reference.' },
  },
  after: {
    title: { ru: 'Снимок после', en: 'After' },
    text: { ru: 'Тот же участок на третьи сутки после схода. На глаз видно мало: след узкий по сравнению со снимком.', en: 'The same area on the third day after the flow. Little shows by eye: the trace is narrow compared with the image.' },
  },
  diff: {
    title: { ru: 'Разница', en: 'Difference' },
    text: { ru: 'Сравниваем яркость каждого пикселя до и после. Посветлевшим считаем пиксель, где видимое отражение выросло больше чем на', en: 'We compare each pixel before and after. A pixel counts as brightened if its visible reflectance rose by more than' },
    text2: { ru: '— порог задан заранее и одинаков для всех мест. Здесь разница показана наглядно, наложением двух снимков.', en: '— the threshold was set in advance and is the same everywhere. Here the difference is shown by blending the two images.' },
  },
  mask: {
    title: { ru: 'Маска', en: 'Mask' },
    text: { ru: 'Оставляем только застройку (ESA WorldCover). В коридоре сая A посветлело', en: 'Only built-up land is kept (ESA WorldCover). In the corridor of sai A,' },
    text2: { ru: 'застройки — против', en: 'of built-up land brightened, against' },
    text3: { ru: 'в паре снимков без события.', en: 'in a pair of images without the event.' },
  },
  check: {
    title: { ru: 'Проверка ложными коридорами', en: 'Check with false corridors' },
    text: { ru: 'Случайно ли совпадение? Тот же коридор сая A сдвигаем в сто случайных мест снимка и считаем там то же падение когерентности радара NISAR. Так же сильно оно упало в', en: 'Is it a coincidence? The same corridor of sai A is moved to a hundred random places in the image, and the same NISAR radar coherence drop is computed there. It dropped as much in' },
    of: { ru: 'из 100', en: 'of 100' },
    ofWord: { ru: 'из', en: 'of' },
    and: { ru: 'и в', en: 'and in' },
    text2: { ru: 'В настоящем коридоре (белый) когерентность изменилась на', en: 'In the real corridor (white) coherence changed by' },
  },
} as const
