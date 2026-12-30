// Equirectangular projection squashed to the map's middle latitude, so the
// US looks the right shape. Units are degrees of latitude.
export interface Point {
  x: number
  y: number
}

const MID_LAT = 39
const K = Math.cos((MID_LAT * Math.PI) / 180)

export function project(lat: number, lng: number): Point {
  return { x: lng * K, y: -lat }
}

export function unproject(x: number, y: number): { lat: number; lng: number } {
  return { lat: -y, lng: x / K }
}
