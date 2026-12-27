import { useState } from 'react'
import LocationMap from './LocationMap'
import {
  LOCATION_SOURCE,
  LOCATION_SOURCE_LABELS,
  formatAccuracy,
  isValidCoordinates,
  isValidDeviceLocation,
  requestDeviceLocation,
} from './geolocation'
import './LocationSection.css'

const GEO_FAILURE_MESSAGES = {
  denied: 'Location permission denied.',
  timeout: 'Location request timed out.',
  unsupported: 'Device location is not supported in this browser.',
  unavailable: 'Device location is unavailable.',
  invalid: 'The device returned invalid coordinates.',
}

const RETRYABLE_FAILURES = new Set(['timeout', 'unavailable', 'invalid'])

function isGeolocationSupported() {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.geolocation) &&
    typeof navigator.geolocation.getCurrentPosition === 'function'
  )
}

export default function LocationSection({ latitude, longitude, victimId = null }) {
  const [deviceLocation, setDeviceLocation] = useState(null)
  const [geoStatus, setGeoStatus] = useState(() =>
    isGeolocationSupported() ? 'idle' : 'unsupported'
  )
  const [saveConsent, setSaveConsent] = useState(false)
  const [saveStatus, setSaveStatus] = useState('idle')
  const [saveError, setSaveError] = useState('')

  const hasIpLocation = isValidCoordinates(latitude, longitude)
  const hasDeviceLocation = isValidDeviceLocation(deviceLocation)
  const locationSource = hasDeviceLocation
    ? LOCATION_SOURCE.DEVICE
    : hasIpLocation
      ? LOCATION_SOURCE.IP
      : LOCATION_SOURCE.UNAVAILABLE

  const mapLat = hasIpLocation
    ? latitude
    : hasDeviceLocation
      ? deviceLocation.latitude
      : null
  const mapLon = hasIpLocation
    ? longitude
    : hasDeviceLocation
      ? deviceLocation.longitude
      : null

  const handleRequestDeviceLocation = async () => {
    if (geoStatus === 'requesting' || geoStatus === 'success') return
    setGeoStatus('requesting')
    const result = await requestDeviceLocation()
    if (result.ok) {
      setDeviceLocation(result.location)
      setGeoStatus('success')
    } else {
      setGeoStatus(result.reason)
    }
  }

  const handleSaveDeviceLocation = async () => {
    if (!hasDeviceLocation || !saveConsent || saveStatus === 'saving' || saveStatus === 'saved') {
      return
    }
    if (!victimId) {
      setSaveStatus('error')
      setSaveError('Archive record unavailable — precise location cannot be stored right now.')
      return
    }

    setSaveStatus('saving')
    setSaveError('')
    try {
      // Separate, explicit consent for precise-location collection.
      const consentRes = await fetch('/api/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: true, precise_location_consent: true }),
      })
      if (!consentRes.ok) throw new Error('Consent could not be verified')

      const saveRes = await fetch('/api/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          victim_id: victimId,
          latitude: deviceLocation.latitude,
          longitude: deviceLocation.longitude,
          accuracy: deviceLocation.accuracy,
          location_source: LOCATION_SOURCE.DEVICE,
        }),
      })
      const result = await saveRes.json().catch(() => ({}))
      if (!saveRes.ok || !result.success) {
        throw new Error(result.error || 'Unable to save device location')
      }
      setSaveStatus('saved')
    } catch (err) {
      console.error('Precise location save failed:', err)
      setSaveStatus('error')
      setSaveError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to save device location'
      )
    }
  }

  const fallbackNote = hasIpLocation
    ? 'Approximate IP location retained.'
    : 'No usable location is available.'
  const geoFailureMessage =
    geoStatus !== 'idle' &&
    geoStatus !== 'requesting' &&
    geoStatus !== 'success' &&
    GEO_FAILURE_MESSAGES[geoStatus]
      ? `${GEO_FAILURE_MESSAGES[geoStatus]} ${fallbackNote}`
      : null

  const showRequestButton =
    geoStatus === 'idle' ||
    geoStatus === 'requesting' ||
    RETRYABLE_FAILURES.has(geoStatus)
  const requestButtonLabel =
    geoStatus === 'requesting'
      ? 'LOCATING…'
      : RETRYABLE_FAILURES.has(geoStatus)
        ? 'TRY DEVICE LOCATION AGAIN'
        : 'USE MY DEVICE LOCATION'

  return (
    <section className="map-section" aria-label="Soul location pinpoint map">
      <div className="map-section-head">
        <h2 className="map-heading">SOUL LOCATION PINPOINT</h2>
        <span
          className={`map-badge location-source-badge source-${locationSource}`}
          role="status"
          aria-live="polite"
        >
          <span className="location-source-dot" aria-hidden="true" />
          {LOCATION_SOURCE_LABELS[locationSource]}
        </span>
      </div>

      {locationSource === LOCATION_SOURCE.UNAVAILABLE && (
        <div className="location-unavailable" role="status">
          <span className="location-unavailable-icon" aria-hidden="true">📡</span>
          <div>
            <p className="location-unavailable-title">LOCATION UNAVAILABLE</p>
            <p className="location-unavailable-text">
              No usable network or device coordinates are available yet. You can try
              optional device location below.
            </p>
          </div>
        </div>
      )}

      {locationSource !== LOCATION_SOURCE.UNAVAILABLE && (
        <LocationMap
          lat={mapLat}
          lon={mapLon}
          deviceLocation={hasDeviceLocation ? deviceLocation : null}
        />
      )}

      <div className="device-location-panel">
        <div className="device-location-copy-wrap">
          <p className="device-location-kicker">OPTIONAL · BROWSER GEOLOCATION</p>
          <p className="device-location-copy">
            {hasDeviceLocation
              ? 'The map now uses your browser-provided device location and its accuracy radius.'
              : hasIpLocation
                ? 'Request a more accurate map position from your browser. Approximate IP coordinates are network-derived and never exact. You can deny permission and keep the IP estimate.'
                : 'Request your browser-provided device location to place a marker on the map. You can deny permission at any time.'}
          </p>
        </div>

        {showRequestButton && (
          <button
            type="button"
            className="device-location-btn"
            onClick={handleRequestDeviceLocation}
            disabled={geoStatus === 'requesting'}
          >
            {requestButtonLabel}
          </button>
        )}

        {geoStatus === 'success' && hasDeviceLocation && (
          <p className="device-location-status device-location-status-success" role="status">
            Device location active — browser-provided accuracy ±{formatAccuracy(deviceLocation.accuracy)}.
          </p>
        )}

        {geoFailureMessage && (
          <p className="device-location-status device-location-status-error" role="status">
            {geoFailureMessage}
          </p>
        )}

        {hasDeviceLocation && (
          <div className="device-save-panel">
            <p className="device-save-disclosure">
              Optional archive storage: your browser-provided coordinates stay on this
              page unless you give separate explicit consent below. If stored, we save
              latitude, longitude, accuracy, source (device), and a timestamp. Your IP
              remains anonymized.
            </p>

            {saveStatus === 'saved' ? (
              <p className="device-save-success" role="status">
                ✅ Precise device location stored with your separate consent.
              </p>
            ) : (
              <>
                <label className="device-save-consent">
                  <input
                    type="checkbox"
                    checked={saveConsent}
                    onChange={(event) => setSaveConsent(event.target.checked)}
                    disabled={saveStatus === 'saving' || !victimId}
                  />
                  <span>
                    I explicitly consent to storing my precise device location
                    (latitude, longitude, accuracy, and timestamp) in the Soul Society
                    archive.
                  </span>
                </label>
                <div className="device-save-actions">
                  <button
                    type="button"
                    className="device-save-btn"
                    onClick={handleSaveDeviceLocation}
                    disabled={!saveConsent || saveStatus === 'saving' || !victimId}
                  >
                    {saveStatus === 'saving' ? 'SAVING…' : 'SAVE PRECISE LOCATION'}
                  </button>
                </div>
                {!victimId && (
                  <p className="device-save-error" role="status">
                    Archive record unavailable — precise location can be viewed but not
                    stored right now.
                  </p>
                )}
                {saveStatus === 'error' && saveError && (
                  <p className="device-save-error" role="alert">
                    {saveError}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
