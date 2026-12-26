import { useState, useEffect } from 'react'
import './Mascot.css'

/**
 * Mascot — chibi Ichigo Kurosaki fan-art mascot.
 *
 * A cute, chibi-proportioned Soul Reaper with spiky orange hair,
 * black shihakusho, white obi sash and his oversized Zangetsu
 * cleaver slung over his back. Reacts to the soul capture process.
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
  const captured = mood === 'captured'

  return (
    <div
      className={`mascot ${sizeClass} mascot-mood-${mood} ${bounce ? 'mascot-bounce' : ''}`}
      data-mood={mood}
    >
      <svg
        className="mascot-svg"
        viewBox="0 0 260 320"
        role="img"
        aria-label={captured ? 'Chibi Ichigo Kurosaki reacting to your captured soul' : 'Chibi Ichigo Kurosaki mascot'}
      >
        <defs>
          <radialGradient id="ichigo-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#b45aff" stopOpacity="0.34" />
            <stop offset="60%" stopColor="#8a2be2" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#8a2be2" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ichigo-hair" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffc15e" />
            <stop offset="45%" stopColor="#ff942b" />
            <stop offset="100%" stopColor="#e26a00" />
          </linearGradient>
          <linearGradient id="ichigo-skin" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffe6cc" />
            <stop offset="100%" stopColor="#f2be92" />
          </linearGradient>
          <linearGradient id="ichigo-robe" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#262633" />
            <stop offset="100%" stopColor="#0c0c12" />
          </linearGradient>
          <linearGradient id="ichigo-sash" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fffdf6" />
            <stop offset="100%" stopColor="#d8d1bf" />
          </linearGradient>
          <linearGradient id="ichigo-blade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f4f7fa" />
            <stop offset="55%" stopColor="#c3ccd6" />
            <stop offset="100%" stopColor="#7d8794" />
          </linearGradient>
          <linearGradient id="ichigo-hilt" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fbf4e6" />
            <stop offset="100%" stopColor="#d8c8aa" />
          </linearGradient>
          <linearGradient id="ichigo-iris" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d98a35" />
            <stop offset="60%" stopColor="#9c4f16" />
            <stop offset="100%" stopColor="#5c2a08" />
          </linearGradient>
        </defs>

        {/* Spiritual-pressure aura */}
        <circle className="ichigo-aura-glow" cx="130" cy="155" r="120" fill="url(#ichigo-glow)" />
        <circle className="ichigo-aura ichigo-aura-outer" cx="130" cy="155" r="114" />
        <circle className="ichigo-aura ichigo-aura-inner" cx="130" cy="155" r="94" />

        {/* Energy sparks */}
        <path className="ichigo-spark ichigo-spark-1" d="M30 102 l9 -16 -3 12 9 -5 -11 23 2 -12 z" />
        <path className="ichigo-spark ichigo-spark-2" d="M232 142 l-8 -15 3 11 -9 -4 10 21 -2 -11 z" />
        <path className="ichigo-spark ichigo-spark-3" d="M44 206 l8 -13 -2 10 8 -4 -10 19 2 -10 z" />
        <path className="ichigo-spark ichigo-spark-4" d="M222 214 l-8 -12 2 9 -8 -3 10 17 -2 -9 z" />

        {/* Zangetsu cleaver slung across his back */}
        <g className="ichigo-sword" transform="translate(220 22) rotate(22)">
          <path
            d="M18 2 C 28 18 36 36 39 60 L 39 143 L 45 151 L 5 151 L 5 64 C 5 42 10 21 18 2 Z"
            fill="url(#ichigo-blade)"
            stroke="#4a5568"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M20 12 C 27 27 32 44 33 62 L 33 143"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.9"
          />
          <path
            d="M10 64 L 10 144"
            fill="none"
            stroke="#5f6b7a"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.55"
          />
          {/* Bandage-wrapped hilt */}
          <rect x="8" y="150" width="34" height="62" rx="9" fill="url(#ichigo-hilt)" stroke="#7b6a4d" strokeWidth="2.5" />
          <path
            d="M11 164 L 39 158 M 11 178 L 39 172 M 11 192 L 39 186 M 11 206 L 39 200"
            stroke="#b3a17f"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path d="M7 150 L 43 150" stroke="#5d4e35" strokeWidth="3" strokeLinecap="round" />
          {/* Blade glint */}
          <path
            className="ichigo-glint"
            d="M21 34 l 3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z"
            fill="#ffffff"
          />
        </g>

        {/* Body — black shihakusho with white obi */}
        <g className="ichigo-body">
          {/* Neck */}
          <rect x="118" y="162" width="24" height="18" rx="6" fill="#eeb88a" stroke="#8a4b25" strokeWidth="2" />

          {/* Feet */}
          <rect x="97" y="279" width="25" height="14" rx="6" fill="#1b1b24" stroke="#3c3c4c" strokeWidth="2" />
          <rect x="138" y="279" width="25" height="14" rx="6" fill="#1b1b24" stroke="#3c3c4c" strokeWidth="2" />

          {/* Wide kimono sleeves */}
          <path
            d="M92 186 C 72 196 58 218 52 244 L 68 252 C 76 230 88 214 100 206 Z"
            fill="url(#ichigo-robe)"
            stroke="#3c3c4c"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M168 186 C 188 196 202 218 208 244 L 192 252 C 184 230 172 214 160 206 Z"
            fill="url(#ichigo-robe)"
            stroke="#3c3c4c"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {/* Hands */}
          <circle cx="62" cy="252" r="8.5" fill="url(#ichigo-skin)" stroke="#8a4b25" strokeWidth="2.2" />
          <circle cx="198" cy="252" r="8.5" fill="url(#ichigo-skin)" stroke="#8a4b25" strokeWidth="2.2" />

          {/* Torso robe */}
          <path
            d="M86 184 Q 130 172 174 184 L 182 270 Q 130 286 78 270 Z"
            fill="url(#ichigo-robe)"
            stroke="#3c3c4c"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M130 250 L 130 281" stroke="#000000" strokeWidth="2" opacity="0.35" />

          {/* White inner collar */}
          <path
            d="M112 180 L 130 202 L 148 180 L 140 176 L 130 190 L 120 176 Z"
            fill="#f6f2e8"
            stroke="#a79d88"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* White obi sash */}
          <path
            d="M82 228 Q 130 236 178 228 L 180 244 Q 130 252 80 244 Z"
            fill="url(#ichigo-sash)"
            stroke="#9b9280"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="120" y="226" width="20" height="20" rx="5" fill="#f7f3e8" stroke="#9b9280" strokeWidth="2.2" />
          <path d="M124 246 L 118 270 L 128 266 L 130 246 Z" fill="#f0ebdd" stroke="#9b9280" strokeWidth="2" strokeLinejoin="round" />
          <path d="M136 246 L 144 268 L 134 266 L 130 246 Z" fill="#e6e0cf" stroke="#9b9280" strokeWidth="2" strokeLinejoin="round" />
        </g>

        {/* Head */}
        <g className="ichigo-head">
          {/* Spiky back hair */}
          <path
            className="ichigo-hair-back"
            d="M 74 150 L 48 136 L 62 112 L 36 98 L 58 78 L 42 50 L 72 58 L 72 24 L 96 48 L 106 12 L 124 44 L 144 8 L 152 46 L 178 18 L 180 52 L 208 36 L 198 70 L 226 66 L 208 94 L 230 108 L 206 126 L 214 148 L 188 146 L 74 150 Z"
            fill="url(#ichigo-hair)"
            stroke="#a84300"
            strokeWidth="3"
            strokeLinejoin="round"
          />

          {/* Face */}
          <path
            className="ichigo-face"
            d="M 67 112 C 67 76 94 54 130 54 C 166 54 193 76 193 112 C 193 142 170 172 130 176 C 90 172 67 142 67 112 Z"
            fill="url(#ichigo-skin)"
            stroke="#8a4b25"
            strokeWidth="3"
          />

          {/* Blush (captured mood only) */}
          {captured && (
            <>
              <ellipse className="ichigo-blush" cx="88" cy="149" rx="12" ry="6" fill="#ff8a7a" opacity="0.5" />
              <ellipse className="ichigo-blush" cx="172" cy="149" rx="12" ry="6" fill="#ff8a7a" opacity="0.5" />
            </>
          )}

          {/* Eyes */}
          {captured ? (
            <g className="ichigo-eyes ichigo-eyes-shock">
              <ellipse cx="105" cy="133" rx="15" ry="17" fill="#fffdf8" stroke="#3a2414" strokeWidth="2.6" />
              <ellipse cx="105" cy="134" rx="5.5" ry="7" fill="url(#ichigo-iris)" />
              <circle cx="105" cy="135" r="2.8" fill="#1a0d04" />
              <circle cx="102" cy="129" r="2.4" fill="#ffffff" />

              <ellipse cx="155" cy="133" rx="15" ry="17" fill="#fffdf8" stroke="#3a2414" strokeWidth="2.6" />
              <ellipse cx="155" cy="134" rx="5.5" ry="7" fill="url(#ichigo-iris)" />
              <circle cx="155" cy="135" r="2.8" fill="#1a0d04" />
              <circle cx="152" cy="129" r="2.4" fill="#ffffff" />
            </g>
          ) : (
            <g className="ichigo-eyes">
              <ellipse cx="105" cy="133" rx="14" ry="16" fill="#fffdf8" stroke="#3a2414" strokeWidth="2.6" />
              <ellipse cx="105" cy="134" rx="9" ry="11.5" fill="url(#ichigo-iris)" />
              <ellipse cx="105" cy="135" rx="4.2" ry="6" fill="#1a0d04" />
              <circle cx="101.5" cy="128" r="3.2" fill="#ffffff" />
              <circle cx="108" cy="138" r="1.5" fill="#ffffff" opacity="0.75" />

              <ellipse cx="155" cy="133" rx="14" ry="16" fill="#fffdf8" stroke="#3a2414" strokeWidth="2.6" />
              <ellipse cx="155" cy="134" rx="9" ry="11.5" fill="url(#ichigo-iris)" />
              <ellipse cx="155" cy="135" rx="4.2" ry="6" fill="#1a0d04" />
              <circle cx="151.5" cy="128" r="3.2" fill="#ffffff" />
              <circle cx="158" cy="138" r="1.5" fill="#ffffff" opacity="0.75" />
            </g>
          )}

          {/* Mouth */}
          {captured ? (
            <g className="ichigo-mouth">
              <ellipse cx="130" cy="160" rx="8.5" ry="10.5" fill="#6b2a1a" stroke="#4a1a0e" strokeWidth="2.5" />
              <ellipse cx="130" cy="166" rx="5" ry="3.5" fill="#e86a5a" />
            </g>
          ) : (
            <path
              className="ichigo-mouth"
              d="M 120 157 Q 131 165 142 156"
              fill="none"
              stroke="#7a3a1e"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          )}

          {/* Spiky orange bangs */}
          <path
            className="ichigo-hair-front"
            d="M 64 119 C 58 82 88 46 130 46 C 172 46 202 82 196 119 L 188 128 L 181 102 L 173 116 L 161 92 L 151 114 L 140 90 L 132 121 L 122 92 L 112 114 L 100 88 L 90 112 L 78 92 L 69 120 Z"
            fill="url(#ichigo-hair)"
            stroke="#a84300"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M 102 72 C 98 84 98 94 100 104 M 130 68 C 130 80 130 94 132 106 M 158 72 C 162 84 162 94 160 104"
            fill="none"
            stroke="#d96a00"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.55"
          />

          {/* Eyebrows */}
          {captured ? (
            <>
              <path d="M 90 112 Q 104 102 118 108" fill="none" stroke="#b34a00" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M 170 112 Q 156 102 142 108" fill="none" stroke="#b34a00" strokeWidth="4.2" strokeLinecap="round" />
            </>
          ) : (
            <>
              <path d="M 90 114 L 118 120" fill="none" stroke="#b34a00" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M 170 114 L 142 120" fill="none" stroke="#b34a00" strokeWidth="4.2" strokeLinecap="round" />
            </>
          )}

          {/* Captured-mood sweat drop */}
          {captured && (
            <g className="ichigo-sweat" transform="translate(188 96)">
              <path
                d="M8 0 C 15 11 17 17 12 21 C 7 24 2 20 3 14 C 4 9 6 4 8 0 Z"
                fill="#9fe3ff"
                stroke="#4aa8d8"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </g>
          )}
        </g>
      </svg>
    </div>
  )
}
