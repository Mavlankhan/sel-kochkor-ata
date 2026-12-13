import type { LocalText } from '../../core/data/types'

/** Camera of a view. */
export interface Cam {
  center: [number, number]
  zoom: number
  pitch: number
  bearing: number
}

/** Which overlays a section shows on the shared map (opacity 0..1). */
export interface Overlays {
  shade: number // relief shading over the catchments (outside the Sentinel-2 image)
  scene: number // Sentinel-2 after the event
  mask: number // built-up land that brightened
  channel: number // sai A's channel from the DEM (where the terrain sends water)
  basins: number // the three catchments and their channels
}

/** Where the map sits beside the panels, as shares of the stage (desktop only). */
export interface Pad { left: number; right: number; top: number; bottom: number }

export interface Section {
  id: SectionId
  slug: string // the address: #/slug ('' = landing)
  title: LocalText
  short: LocalText // label in the progress bar
  cam: Cam
  overlays: Overlays
  pad: Pad
  still: string // image shown instead of the map without WebGL2
}

export const SECTION_IDS = ['landing', 'rain', 'terrain', 'sai-a', 'check', 'unseen', 'console', 'field'] as const
export type SectionId = (typeof SECTION_IDS)[number]

// Over Kochkor-Ata looking up the fan to the mountains; the whole frame stays inside the
// Sentinel-2 image (checked in the dev build: see stage footprint in StageMap).
export const TOWN: Cam = { center: [72.473, 41.043], zoom: 14.05, pitch: 47, bearing: 18 }

const PANEL_RIGHT: Pad = { left: 0.02, right: 0.44, top: 0.08, bottom: 0.08 }
const NONE: Overlays = { shade: 0, scene: 1, mask: 0, channel: 0, basins: 0 }

export const SECTIONS: Section[] = [
  {
    id: 'landing', slug: '',
    title: { ru: 'Что видел спутник', en: 'What the Satellite Saw' },
    short: { ru: 'Начало', en: 'Start' },
    cam: TOWN,
    overlays: { ...NONE, mask: 1, channel: 1 },
    pad: { left: 0.46, right: 0.26, top: 0.1, bottom: 0.12 },
    still: 'figures/s2-after.jpg',
  },
  {
    id: 'rain', slug: 'rain',
    title: { ru: 'Событие и дождь', en: 'The event and the rain' },
    short: { ru: 'Событие и дождь', en: 'Event and rain' },
    cam: { center: [72.488, 41.06], zoom: 13.3, pitch: 40, bearing: 18 },
    overlays: { ...NONE },
    pad: { left: 0.02, right: 0.02, top: 0.04, bottom: 0.5 },
    still: 'figures/s2-after.jpg',
  },
  {
    id: 'terrain', slug: 'terrain',
    title: { ru: 'Три сая', en: 'Three sais' },
    short: { ru: 'Три сая', en: 'Three sais' },
    cam: { center: [72.52, 41.15], zoom: 11.35, pitch: 48, bearing: 12 },
    overlays: { ...NONE, scene: 0, shade: 1, basins: 1 },
    pad: PANEL_RIGHT,
    still: 'figures/terrain.jpg',
  },
  {
    id: 'sai-a', slug: 'sai-a',
    title: { ru: 'Что увидели: сай A', en: 'What was seen: sai A' },
    short: { ru: 'Сай A', en: 'Sai A' },
    cam: { center: [72.481, 41.05], zoom: 14.3, pitch: 25, bearing: 0 },
    overlays: { ...NONE, mask: 1, channel: 1 },
    pad: PANEL_RIGHT,
    still: 'figures/coherence.jpg',
  },
  {
    id: 'check', slug: 'check',
    title: { ru: 'Как проверили', en: 'How it was checked' },
    short: { ru: 'Проверка', en: 'Check' },
    cam: { center: [72.46, 41.055], zoom: 12.75, pitch: 0, bearing: 0 },
    overlays: { ...NONE, channel: 1 },
    pad: PANEL_RIGHT,
    still: 'figures/s2-after.jpg',
  },
  {
    id: 'unseen', slug: 'unseen',
    title: { ru: 'Неясно и не увидели', en: 'Unclear and not seen' },
    short: { ru: 'Не увидели', en: 'Not seen' },
    cam: { center: [72.455, 41.04], zoom: 13.2, pitch: 35, bearing: -10 },
    overlays: { ...NONE, mask: 1 },
    pad: PANEL_RIGHT,
    still: 'figures/s2-after.jpg',
  },
  {
    id: 'console', slug: 'console',
    title: { ru: 'Пульт события', en: 'Event console' },
    short: { ru: 'Пульт', en: 'Console' },
    cam: { center: [72.465, 41.055], zoom: 12.9, pitch: 0, bearing: 0 },
    overlays: { ...NONE, mask: 1, channel: 1 },
    pad: { left: 0.02, right: 0.5, top: 0.04, bottom: 0.04 },
    still: 'figures/s2-after.jpg',
  },
  {
    id: 'field', slug: 'field',
    title: { ru: 'Проверить на месте и ограничения', en: 'Check on the ground, and limits' },
    short: { ru: 'На месте', en: 'On the ground' },
    cam: { center: [72.48, 41.047], zoom: 13.6, pitch: 45, bearing: 200 },
    overlays: { ...NONE, mask: 1 },
    pad: PANEL_RIGHT,
    still: 'figures/s2-after.jpg',
  },
]

export function sectionFromHash(hash: string): Section {
  const slug = hash.replace(/^#\/?/, '')
  return SECTIONS.find((s) => s.slug === slug) ?? SECTIONS[0]!
}
