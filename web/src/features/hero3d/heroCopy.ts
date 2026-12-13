import type { LocalText } from '../../core/data/types'

// Copy for the 3D hero. No numbers: they come from data/web/.
export const HC = {
  pathCaption: { ru: 'Путь воды по рельефу — русло сая A по Copernicus DEM (не путь селя)', en: 'Where the terrain sends water — sai A’s channel from the Copernicus DEM (not the mudflow’s path)' },
  arrivedCaption: { ru: 'Кочкор-Ата. Оранжевым — застройка, посветлевшая на снимках Sentinel-2', en: 'Kochkor-Ata. Orange: built-up land that brightened in Sentinel-2 images' },
  skip: { ru: 'Пропустить полёт', en: 'Skip the flight' },
  kicker: { ru: 'Рельеф, дождь и несколько спутников — в одной картине', en: 'Terrain, rain and several satellites — in one picture' },
  kpiMchs: { ru: 'по данным МЧС КР', en: 'according to the MChS' },
  kpiYards: { ru: 'дворов затоплено', en: 'yards flooded' },
  kpiInside: { ru: 'с водой внутри', en: 'with water inside' },
  kpiS2: { ru: 'застройки вдоль сая A посветлело (Sentinel-2); без события —', en: 'of built-up land along sai A brightened (Sentinel-2); without the event —' },
  kpiCoh: { ru: 'когерентность NISAR в застройке коридора A через событие (трек 092D)', en: 'NISAR coherence change on built-up land in corridor A across the event (track 092D)' },
  kpiFalse: { ru: 'случайных положений коридора дали такое же падение (два трека)', en: 'random corridor placements dropped as much (two tracks)' },
  of100: { ru: 'из 100', en: 'of 100' },
  and: { ru: 'и', en: 'and' },
  staticNote: { ru: 'Статичный кадр: браузер без WebGL2 или включено «меньше движения»', en: 'Still frame: no WebGL2 in this browser, or reduced motion is on' },
} satisfies Record<string, LocalText>
