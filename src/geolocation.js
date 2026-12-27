export const GEOLOCATION_OPTIONS = Object.freeze({
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 0,
})

export const LOCATION_SOURCE = Object.freeze({
  DEVICE: 'device',
  IP: 'ip',
  UNAVAILABLE: 'unavailable',
})

export const LOCATION_SOURCE_LABELS = Object.freeze({
  [LOCATION_SOURCE.DEVICE]: 'DEVICE LOCATION',
  [LOCATION_SOURCE.IP]: 'APPROXIMATE IP LOCATION',
  [LOCATION_SOURCE.UNAVAILABLE]: 'LOCATION UNAVAILABLE',
})

export const MAX_ACCURACY_METERS = 1000000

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

export function parseAccuracy(accuracy) {
  const meters = toFiniteNumber(accuracy)
  if (meters === null || meters < 0 || meters > MAX_ACCURACY_METERS) return null
  return meters
}

export function normalizeDeviceLocation(location) {
  if (!location || typeof location !== 'object') return null
  const coordinates = parseCoordinates(location.latitude, location.longitude)
  const accuracy = parseAccuracy(location.accuracy)
  if (!coordinates || accuracy === null) return null
  return {
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    accuracy,
  }
}

export function isValidDeviceLocation(location) {
  return normalizeDeviceLocation(location) !== null
}

/**
 * Requests the browser's device location once, only when called from an
 * explicit user action. Resolves (never rejects) with a typed reason on
 * unsupported browsers, permission denial, timeout, or invalid coordinates.
 */
export function requestDeviceLocation(
  geolocation = typeof navigator !== 'undefined' ? navigator.geolocation : undefined
) {
  return new Promise((resolve) => {
    if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') {
      resolve({ ok: false, reason: 'unsupported' })
      return
    }

    try {
      geolocation.getCurrentPosition(
        (position) => {
          const coords = position && position.coords ? position.coords : null
          const location = normalizeDeviceLocation(coords)
          if (!location) {
            resolve({ ok: false, reason: 'invalid' })
            return
          }
          const timestamp =
            typeof position.timestamp === 'number' && Number.isFinite(position.timestamp)
              ? position.timestamp
              : null
          resolve({
            ok: true,
            location: {
              ...location,
              timestamp,
            },
          })
        },
        (error) => {
          const code = error && error.code
          if (code === 1) {
            resolve({ ok: false, reason: 'denied' })
          } else if (code === 3) {
            resolve({ ok: false, reason: 'timeout' })
          } else {
            resolve({ ok: false, reason: 'unavailable' })
          }
        },
        GEOLOCATION_OPTIONS
      )
    } catch {
      resolve({ ok: false, reason: 'unavailable' })
    }
  })
}

/**
 * Chooses a readable map zoom level that fits the reported accuracy radius.
 */
export function chooseZoomForAccuracy(accuracy) {
  const meters = parseAccuracy(accuracy)
  if (meters === null) return 12
  if (meters <= 25) return 17
  if (meters <= 60) return 16
  if (meters <= 150) return 15
  if (meters <= 400) return 14
  if (meters <= 1000) return 13
  if (meters <= 3000) return 12
  if (meters <= 8000) return 10
  if (meters <= 20000) return 8
  return 5
}

export function formatAccuracy(accuracy) {
  const meters = parseAccuracy(accuracy)
  if (meters === null) return null
  if (meters < 10) return `${Math.round(meters * 10) / 10} m`
  return `${Math.round(meters)} m`
}
