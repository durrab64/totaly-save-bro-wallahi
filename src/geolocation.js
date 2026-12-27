// IP-based approximate location helpers only. No browser permission APIs.
export const LOCATION_SOURCE = Object.freeze({
  IP: 'ip',
  UNAVAILABLE: 'unavailable',
})

export const LOCATION_SOURCE_LABELS = Object.freeze({
  [LOCATION_SOURCE.IP]: 'APPROXIMATE IP LOCATION',
  [LOCATION_SOURCE.UNAVAILABLE]: 'LOCATION UNAVAILABLE',
})

function toFiniteNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const num = Number(value)
    return Number.isFinite(num) ? num : null
  }
  return null
}

export function parseCoordinates(latitude, longitude) {
  const lat = toFiniteNumber(latitude)
  const lon = toFiniteNumber(longitude)
  if (lat === null || lon === null) return null
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null
  return { latitude: lat, longitude: lon }
}

export function isValidCoordinates(latitude, longitude) {
  return parseCoordinates(latitude, longitude) !== null
}
