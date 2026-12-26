import { useEffect, useState } from 'react'
import './SurveillancePage.css'
import LocationMap from './LocationMap'

const FIELD_LABELS = [
  { key: 'name',           label: 'SOUL NAME (FULL NAME)',       icon: '📜' },
  { key: 'ip',           label: 'REIATSU SIGNATURE (IP)',       icon: '🌐' },
  { key: 'city',         label: 'SEIREITEI DISTRICT (CITY)',    icon: '🏙️' },
  { key: 'region',       label: 'RUKONGAI REGION',              icon: '📍' },
  { key: 'country_name', label: 'WORLD OF THE LIVING',          icon: '🗺️' },
  { key: 'latitude',     label: 'SENKAIMON LATITUDE',           icon: '📡' },
  { key: 'longitude',    label: 'SENKAIMON LONGITUDE',          icon: '📡' },
  { key: 'postal',       label: 'SPIRIT POSTAL CODE',           icon: '📬' },
  { key: 'timezone',     label: 'DANGAI TIME ZONE',             icon: '🕐' },
  { key: 'org',          label: 'SQUAD / DIVISION AFFILIATION', icon: '🔌' },
]

export default function SurveillancePage({ data, stored, storedId, onGoToAdmin }) {
  const [revealed, setRevealed] = useState([])
  const [showBanner, setShowBanner] = useState(false)
  const [glitch, setGlitch] = useState(false)

  useEffect(() => {
    FIELD_LABELS.forEach((_, i) => {
      setTimeout(() => {
        setRevealed(prev => [...prev, i])
      }, 300 + i * 180)
    })

    setTimeout(() => setShowBanner(true), 300 + FIELD_LABELS.length * 180 + 400)

    const glitchInterval = setInterval(() => {
      setGlitch(true)
      setTimeout(() => setGlitch(false), 200)
    }, 3500)

    return () => clearInterval(glitchInterval)
  }, [])

  return (
    <div className="surv-root">
      <div className="scanlines" />

      <div className="surv-container">
        <div className="surv-header">
          <div className={`surv-title ${glitch ? 'glitch' : ''}`} data-text="⚠ SOUL IDENTIFIED ⚠">
            ⚠ SOUL IDENTIFIED ⚠
          </div>
          <div className="surv-subtitle">
            <span className="blink">█</span>&nbsp;
            FULL REIATSU DOSSIER COMPILED — TRANSMITTING TO GOTEI 13...
            &nbsp;<span className="blink">█</span>
          </div>
          <div className="progress-bar-wrap">
            <div className="progress-bar-fill" />
          </div>
        </div>

        <div className="data-table">
          {FIELD_LABELS.map((field, i) => (
            <div
              key={field.key}
              className={`data-row ${revealed.includes(i) ? 'revealed' : ''}`}
              style={{ transitionDelay: `0ms` }}
            >
              <span className="data-icon">{field.icon}</span>
              <span className="data-label">{field.label}</span>
              <span className="data-sep">::</span>
              <span className="data-value">
                {revealed.includes(i)
                  ? (data?.[field.key] ?? 'N/A')
                  : <span className="redacting">REDACTED</span>
                }
              </span>
            </div>
          ))}
        </div>

        {data?.latitude && data?.longitude && (
          <LocationMap lat={data.latitude} lon={data.longitude} />
        )}

        {/* Database storage confirmation */}
        {stored && (
          <div className={`db-banner ${stored ? 'visible' : ''}`}>
            <div className="db-inner">
              <div className="db-stamp">STORED IN SOUL SOCIETY ARCHIVES</div>
              <p className="db-text">
                🗄️ Your data has been recorded in the Gotei 13 Central Archives (Record #{storedId})
              </p>
              <p className="db-sub">
                Captain Zaraki and the 11th Division now have your spiritual signature on file.
                <br />
                There is no escape from the Soul Society.
              </p>
              <button
                className="admin-btn"
                onClick={onGoToAdmin}
              >
                ⚔️ View All Captured Souls
              </button>
            </div>
          </div>
        )}

        <div className={`authority-banner ${showBanner ? 'visible' : ''}`}>
          <div className="authority-inner">
            <div className="authority-stamp">TRANSMITTED</div>
            <p className="authority-text">
              👹 U ARe HACKED — I AM SENDING YOUR DATA TO KENPACHI ZARAKI AHAHAHAHA 👹
            </p>
            <p className="authority-sub">
              Your spiritual pressure has been exposed to the Soul Society.
              <br />
              Captain Zaraki is already sharpening his Zanpakutō.
              <br />
              <em>Bankai: your privacy is destroyed.</em>
            </p>
          </div>
        </div>

        <div className="terminal-footer">
          <span className="green">soul@seireitei</span>
          <span className="dim">:</span>
          <span className="blue">~</span>
          <span className="dim">$</span>
          &nbsp;sudo forward-to-gotei-13 --target=YOU --reason="clicked_soul_reaper_button"
          <span className="cursor-blink">▌</span>
        </div>
      </div>
    </div>
  )
}
