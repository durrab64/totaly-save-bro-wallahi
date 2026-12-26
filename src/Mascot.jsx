import { useState, useEffect } from 'react'
import './Mascot.css'

/**
 * Mascot — cute, original anime-inspired spiritual guardian.
 *
 * An expressive, friendly, slightly mysterious original character that
 * reacts to the soul capture process. Not an imitation of any
 * copyrighted character — an original design belonging to this app.
 */
export default function Mascot({ mood = 'idle', size = 'medium' }) {
  const [bounce, setBounce] = useState(false)

  useEffect(() => {
    if (mood === 'captured') {
      setBounce(true)
      const timer = setTimeout(() => setBounce(false), 600)
      return () => clearTimeout(timer)
    }
  }, [mood])

  const sizeClass = size === 'large' ? 'mascot-large' : size === 'small' ? 'mascot-small' : 'mascot-medium'

  return (
    <div className={`mascot ${sizeClass} mascot-mood-${mood}`} data-mood={mood}>
      {/* Spiritual energy aura */}
      <div className="mascot-aura">
        <div className="aura-ring aura-inner" />
        <div className="aura-ring aura-outer" />
      </div>

      {/* Hair / spirit head */}
      <div className="mascot-head">
        <div className="hair-spike hair-1" />
        <div className="hair-spike hair-2" />
        <div className="hair-spike hair-3" />
        <div className="hair-spike hair-4" />
        <div className="hair-spike hair-5" />

        {/* Face */}
        <div className="mascot-face">
          <div className="eye eye-left">
            <div className="pupil" />
            <div className="eye-shine" />
          </div>
          <div className="eye eye-right">
            <div className="pupil" />
            <div className="eye-shine" />
          </div>
          {mood === 'captured' && <div className="blush blush-left" />}
          {mood === 'captured' && <div className="blush blush-right" />}
          <div className="mouth" />
        </div>
      </div>

      {/* Body */}
      <div className="mascot-body">
        <div className="collar collar-left" />
        <div className="collar collar-right" />
        <div className="sash" />
        <div className="arm arm-left" />
        <div className="arm arm-right" />
      </div>

      {/* Bottom / skirt */}
      <div className="mascot-bottom">
        <div className="pleat pleat-1" />
        <div className="pleat pleat-2" />
        <div className="pleat pleat-3" />
        <div className="pleat pleat-4" />
        <div className="pleat pleat-5" />
      </div>

      {/* Spirit tail */}
      <div className="spirit-tail" />
    </div>
  )
}
