// Shapes of the files in data/web/ this site reads. Event fields mirror the backend schema
// (backend/app/features/event/schemas.py, contracts/openapi.json → EventDetail); analysis
// files are pipeline outputs without an API route, typed here from their writers.

export interface LocalText {
  ru: string
  en: string
}

export interface SourceRef {
  name: string
  url?: string | null
}

export interface Figure {
  key: string
  value: number
  unit: LocalText
  label: LocalText
  scope: LocalText
}

export interface Report {
  id: string
  source: SourceRef
  published: string | null
  public: boolean
  label: LocalText
  figures: Figure[]
  note?: LocalText | null
}

export interface Settlement {
  names: string[]
  lon?: number | null
  lat?: number | null
  osm?: string | null
  note?: LocalText | null
}

export interface Stack {
  id: string
  role: 'radar-l' | 'radar-c' | 'optical' | 'rain' | 'terrain' | 'exposure'
  sensor: string
  product: string
  track?: string | null
  dates: string[]
  event_pair?: [string, string] | null
  status: 'planned' | 'ready'
}

export type BBox = [number, number, number, number]

export interface EventDetail {
  id: string
  title: LocalText
  date: string
  time_local?: string | null
  time_utc?: string | null
  timezone: string
  place: LocalText
  settlements: Settlement[]
  bbox_relief: BBox
  bbox_change: BBox
  reports: Report[]
  stacks: Stack[]
}

/** pipeline.findings → analysis/findings.json */
export interface FindingValue {
  value: number | string
  digits: number | null
  source: string
}

export interface Finding {
  id: string
  ru: string
  en: string
  values: Record<string, FindingValue>
}

export interface Findings {
  findings: Finding[]
  questions: Finding[]
  limits: Finding[]
  answers: Finding[]
}

/** pipeline.s2_layers → layers/s2/index.json */
export type Corners = [[number, number], [number, number], [number, number], [number, number]]

export interface S2Layers {
  corners: Corners
  source: string
  layers: Record<string, { file: string; scene?: string; from?: string; to?: string; threshold?: number }>
}
