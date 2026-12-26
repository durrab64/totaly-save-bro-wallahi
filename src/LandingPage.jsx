import { useState } from 'react'
import './LandingPage.css'

const FLOATING_SOULS = ['⚔️', '👻', '⚡', '💀', '⚔️', '👻', '✨', '⚔️', '👻', '⚡', '💀', '✨']

export default function LandingPage({ onButtonClick }) {
  const [pressed, setPressed] = useState(false)
  const [soulName, setSoulName] = useState('')

  const handleClick = () => {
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
          <div className="soul-reaper-emoji-big">⚔️</div>

          <h1 className="landing-title">Soul Reaper Generator</h1>
          <p className="landing-subtitle">
            The internet's #1 source for freshly generated Bleach-style Soul Reaper images.
            <br />
            <span className="landing-sub2">100% free • No sign-up • Totally harmless</span>
          </p>

          <div className="badge-row">
            <span className="badge">✅ Safe</span>
            <span className="badge">🎨 HD Quality</span>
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
              placeholder="Full name"
              value={soulName}
              onChange={(e) => setSoulName(e.target.value)}
              maxLength="100"
            />
          </div>

          <button
            className={`generate-btn ${pressed ? 'pressed' : ''}`}
            onClick={handleClick}
            disabled={pressed}
          >
            <span className="btn-icon">⚔️</span>
            Click this button to generate your Soul Reaper!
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
