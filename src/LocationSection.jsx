import LocationMap from './LocationMap'
import {
  LOCATION_SOURCE,
  LOCATION_SOURCE_LABELS,
  isValidCoordinates,
} from './geolocation'
import './LocationSection.css'

export default function LocationSection({ latitude, longitude }) {
  const hasCoordinates = isValidCoordinates(latitude, longitude)
  const locationSource = hasCoordinates
    ? LOCATION_SOURCE.IP
    : LOCATION_SOURCE.UNAVAILABLE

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

      {!hasCoordinates && (
        <div className="location-unavailable" role="status">
          <span className="location-unavailable-icon" aria-hidden="true">📡</span>
          <div>
            <p className="location-unavailable-title">LOCATION UNAVAILABLE</p>
            <p className="location-unavailable-text">
              No usable network coordinates are available for this visit.
            </p>
          </div>
        </div>
      )}

      {hasCoordinates && <LocationMap lat={latitude} lon={longitude} />}
    </section>
  )
}
