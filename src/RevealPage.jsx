import { useEffect, useState } from 'react'
import Mascot from './Mascot'
import LocationMap from './LocationMap'
import './RevealPage.css'

/**
 * RevealPage — the soul capture reveal screen.
 *
 * Displayed after the visitor explicitly opts in and clicks the
 * "SEE A SURPRISE HERE!" button on the landing page.
 *
 * Shows "YOUR SOUL HAS BEEN CAPTURED!" with chibi Ichigo reacting,
 * spiritual-energy animations, and an animated Reiatsu profile of the
 * visitor's information (approximate IP-based geolocation only).
 */
export default function RevealPage({ data, onGoBack }) {
  const [revealedFields, setRevealedFields] = useState([])
  const [spiritBurst, setSpiritBurst] = useState(0)

  const REIATSU_FIELDS = [
    {
      key: 'name',
      label: 'SOUL NAME (FULL NAME)',
      icon: '📜',
      note: 'Voluntarily provided',
    },
    {
      key: 'ip',
      label: 'REIATSU SIGNATURE (IP)',
      icon: '🌐',
      note: 'Anonymized',
    },
    {
      key: 'city',
      label: 'SEIREITEI DISTRICT (CITY)',
      icon: '🏙️',
      note: '',
    },
    {
      key: 'region',
      label: 'RUKONGAI REGION',
      icon: '📍',
      note: '',
    },
    {
      key: 'country',
      label: 'WORLD OF THE LIVING',
      icon: '🗺️',
      note: '',
    },
    {
      key: 'latitude',
      label: 'SENKAIMON LATITUDE',
      icon: '📡',
      note: 'Approximate — IP-based, not GPS',
    },
    {
      key: 'longitude',
      label: 'SENKAIMON LONGITUDE',
      icon: '📡',
      note: 'Approximate — IP-based, not GPS',
    },
    {
      key: 'postal',
      label: 'SPIRIT POSTAL CODE',
      icon: '📬',
      note: '',
    },
    {
      key: 'timezone',
      label: 'DANGAI TIME ZONE',
      icon: '🕐',
      note: '',
    },
    {
      key: 'org',
      label: 'SQUAD / DIVISION AFFILIATION',
      icon: '🔌',
      note: '',
    },
  ]

  const hasCoordinates =
    data?.latitude !== 'N/A' &&
    data?.longitude !== 'N/A' &&
    Number.isFinite(parseFloat(data?.latitude)) &&
    Number.isFinite(parseFloat(data?.longitude))

  useEffect(() => {
    // Staggered reveal of profile fields
    const timer = setTimeout(() => {
      setRevealedFields(REIATSU_FIELDS.map((_, i) => i))
    }, 900)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    // Periodic spirit energy bursts
    const burstInterval = setInterval(() => {
      setSpiritBurst((prev) => prev + 1)
    }, 4000)
    return () => clearInterval(burstInterval)
  }, [])

  return (
    <div className="reveal-root">
      {/* Background energy field */}
      <div className="energy-field">
        <div className="energy-ring energy-ring-1" />
        <div className="energy-ring energy-ring-2" />
        <div className="energy-ring energy-ring-3" />
      </div>

      {/* Spirit bursts */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className={`spirit-burst ${spiritBurst > i % 3 ? 'active' : ''}`}
        />
      ))}

      <div className="reveal-container">
        <header className="reveal-header">
          <div className="soul-stamp">⚔️ GOTEI 13 — CAPTURE CONFIRMED ⚔️</div>
          <h1 className="reveal-title">YOUR SOUL HAS BEEN CAPTURED!</h1>
          <p className="reveal-subtitle">
            Your spiritual signature has been detected. Welcome to the Soul Society.
          </p>
        </header>

        {/* Chibi Ichigo reacting */}
        <div className="mascot-wrapper">
          <Mascot mood="captured" size="large" />
        </div>

        {/* Reiatsu Profile */}
        <section className="profile-section">
          <h2 className="profile-heading">REIATSU PROFILE</h2>
          <div className="profile-cards">
            {REIATSU_FIELDS.map((field, i) => {
              const isRevealed = revealedFields.includes(i)
              const value = data?.[field.key] ?? 'N/A'
              const isNA = value === 'N/A' || value === undefined || value === null

              let cardContent
              if (isRevealed) {
                cardContent = (
                  <>
                    {value}
                    {field.note && <span className="card-note">({field.note})</span>}
                  </>
                )
              } else {
                cardContent = <span className="redacting">REDACTED</span>
              }

              return (
                <div
                  key={field.key}
                  className={`profile-card ${isRevealed ? 'revealed' : ''} ${isNA ? 'na-value' : ''}`}
                >
                  <div className="card-icon">{field.icon}</div>
                  <div className="card-label">{field.label}</div>
                  <div className="card-value">{cardContent}</div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Soul location pinpoint — kept below the profile so the reveal stays the focus */}
        {hasCoordinates && (
          <section className="map-section" aria-label="Soul location pinpoint map">
            <div className="map-section-head">
              <h2 className="map-heading">SOUL LOCATION PINPOINT</h2>
              <span className="map-badge">Approximate · Not GPS</span>
            </div>
            <LocationMap lat={data.latitude} lon={data.longitude} />
          </section>
        )}

        <footer className="reveal-footer">
          <button className="reveal-btn" onClick={onGoBack}>
            ← RETURN TO THE LIVING WORLD
          </button>
          <p className="reveal-disclaimer">
            Location data is approximate IP-based geolocation, not GPS. No precise
            coordinates are stored. Your IP is anonymized before archival.
          </p>
        </footer>
      </div>
    </div>
  )
}
