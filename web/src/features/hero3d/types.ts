import type { Corners } from '../../core/data/types'

/** pipeline.terrain3d → layers/terrain3d/index.json */
export interface Terrain3d {
  tiles: string
  encoding: 'mapbox' | 'terrarium'
  minzoom: number
  maxzoom: number
  bounds: [number, number, number, number]
  dem: string
  image: { file: string; corners: Corners; date: string; source: string }
  path: { lonlat: [number, number][]; what: string }
}

/** analysis/false-corridors.json (the part the hero reads) */
export interface FalseCorridors {
  stacks: Record<string, { observed_drop: number; placements: number; share_at_least_as_low: number }>
}
