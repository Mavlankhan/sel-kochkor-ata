export interface FigureMeta {
  file: string
  date?: string
  from?: string
  to?: string
  source: string
}

export interface FiguresJson {
  figures: Record<string, FigureMeta>
  overlays: string
}
