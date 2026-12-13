/** True when the browser can give MapLibre a WebGL2 context. Checked once per page. */
let cached: boolean | null = null
export function webgl2Available(): boolean {
  if (cached === null) {
    try {
      cached = !!document.createElement('canvas').getContext('webgl2')
    } catch {
      cached = false
    }
  }
  return cached
}
