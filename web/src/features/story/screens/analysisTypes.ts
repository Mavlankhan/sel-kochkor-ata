// Shapes of the analysis files (pipeline outputs) the screens read.

export interface TerrainJson {
  hillshade: { file: string; corners: [[number, number], [number, number], [number, number], [number, number]] }
  bbox_relief: [number, number, number, number]
  sais: Record<string, { label: number; area_km2: number; relief_m: number; mean_slope_deg: number; corridor_km2: number }>
}

export interface RainJson {
  event_time_utc: string
  daily_mm: Record<string, Record<string, number>>
  half_hourly_mm: Record<string, Record<string, number>>
  accumulation_mm: Record<string, Record<string, number>>
}

export interface Cell {
  pixels: number
  brightened_pct?: number | null
  mean?: number | null
}

export interface SettlementZonesJson {
  s2: Record<'event' | 'control', Record<string, Cell>>
  coherence: Record<string, Record<string, Record<string, Cell>>>
}

export interface ZoneCell {
  pixels: number
  darker_pct: number | null
  brighter_pct: number | null
}

export interface NisarZonesJson {
  stacks: Record<string, {
    dates: string[]
    pairs: Record<string, { role: string; HH: { scene_shift_db: number; cells: Record<string, ZoneCell> } }>
    coherence: Record<string, Record<string, { pixels: number; mean: number | null; low_pct: number | null }>>
  }>
}

export interface S1Json {
  pairs: Record<string, { from: string; to: string; VV: { cells: Record<string, ZoneCell> } }>
}

export interface S2ChangeJson {
  scenes?: Record<string, { datetime: string; area_cloud_pct?: number | null }>
  pairs: Record<string, { from: string; to: string; cells: Record<string, { pixels: number; brightened_pct: number | null }> }>
}

export interface ExposureJson {
  source: string
  zones: Record<string, { buildings: number; roads_km: number }>
}

export interface SiteJson {
  corners: [[number, number], [number, number], [number, number], [number, number]]
  event_story: { layers: { id: string; frames: { file: string; from?: string; to?: string }[]; legend: { colors: string[]; labels: string[] } | null }[] }
}
