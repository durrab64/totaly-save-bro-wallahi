import { useState } from 'react'
import Mascot from './Mascot'
import './LandingPage.css'

const FLOATING_SOULS = ['⚔️', '👻', '⚡', '💀', '⚔️', '👻', '✨', '⚔️', '👻', '⚡', '💀', '✨']

export default function LandingPage({ onButtonClick }) {
  const [pressed, setPressed] = useState(false)
  const [soulName, setSoulName] = useState('')

  const handleClick = () => {
    if (pressed) return
    setPressed(true)
    setTimeout(() => onButtonClick(soulName), 200)
  }

  return (
    <div className="landing-root">
      {/* Floating background decorations */}
      {FLOATING_SOULS.map((icon, i) => (
        <span
          key={i}
          className="floater"
          style={{
            left: `${(i * 11 + 5) % 95}%`,
            animationDelay: `${i * 0.7}s`,
            animationDuration: `${4 + (i % 3)}s`,
            fontSize: `${1.2 + (i % 3) * 0.4}rem`,
            opacity: 0.18 + (i % 4) * 0.07,
          }}
        >
          {icon}
        </span>
      ))}

      <div className="landing-card">
        {/* Decorative blob behind card */}
        <div className="blob blob-1" />
        <div className="blob blob-2" />

        <div className="card-inner">
          {/* Chibi Ichigo mascot */}
          <div className="mascot-wrapper">
            <Mascot mood="idle" size="large" />
          </div>

          <h1 className="landing-title">Soul Capture Experience</h1>
          <p className="landing-subtitle">
            Discover your spiritual signature. Your data stays anonymous — only
            coarse, approximate location is archived.
          </p>

          <div className="badge-row">
            <span className="badge">🛡️ Anonymous</span>
            <span className="badge">🎨 No Sign-up</span>
            <span className="badge">⚡ Instant</span>
          </div>

          {/* Soul name input */}
          <div className="name-input-box">
            <label className="name-label">
              Enter your full name to be inscribed in the Archives:
            </label>
            <input
              className="name-input"
              type="text"
              placeholder="Full name (optional)"
              value={soulName}
              onChange={(e) => setSoulName(e.target.value)}
              maxLength="100"
            />
          </div>

          {/* Consent disclosure (clicking the button is the consent action) */}
          <div className="consent-box">
            <p className="consent-text">
              By clicking the button below, you consent to your anonymized
              spiritual signature (IP, city, region, country, approximate
              coordinates, timezone, ISP) and any voluntarily provided name
              being logged by the Gotei 13 Central Archives. Location is
              approximate IP-based geolocation, not GPS.
            </p>
          </div>

          <button
            className={`surprise-btn ${pressed ? 'pressed' : ''}`}
            onClick={handleClick}
            disabled={pressed}
          >
            <span className="btn-icon">⚔️</span>
            SEE A SURPRISE HERE!
            <span className="btn-icon">⚔️</span>
          </button>

          <p className="fine-print">
            By clicking you agree to our Terms of Service, Privacy Policy,<br />
            Cookie Policy, and Soul Harvesting Agreement (§14.b).
          </p>
        </div>
      </div>
    </div>
  )
}
