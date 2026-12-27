import { useEffect, useRef } from 'react'
import L from 'leaflet'
import './LocationMap.css'

// Fix default marker icon paths broken by Vite's asset bundling
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

const HOLLOW_MASK_ICON = L.divIcon({
  className: '',
  html: `
    <div style="
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      <div style="
        width: 20px; height: 20px;
        background: #ff2d2d;
        border: 3px solid #ff6b6b;
        border-radius: 50%;
        box-shadow: 0 0 0 4px rgba(220,45,45,0.25), 0 0 25px rgba(220,45,45,0.8);
        animation: pulseHollow 1.2s ease-in-out infinite;
      "></div>
    </div>
    <style>
      @keyframes pulseHollow {
        0%, 100% { box-shadow: 0 0 0 4px rgba(220,45,45,0.25), 0 0 25px rgba(220,45,45,0.8); }
        50%       { box-shadow: 0 0 0 14px rgba(220,45,45,0.0), 0 0 40px rgba(220,45,45,1); }
      }
    </style>
  `,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
})

export default function LocationMap({ lat, lon }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const parsedLat = parseFloat(lat)
    const parsedLon = parseFloat(lon)
    if (isNaN(parsedLat) || isNaN(parsedLon)) return

    // Start zoomed out for dramatic effect
    const map = L.map(containerRef.current, {
      center: [parsedLat, parsedLon],
      zoom: 2,
      minZoom: 0,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,
      dragging: false,
      doubleClickZoom: false,
    })

    // OpenStreetMap standard tiles — free, no API key required
    L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors',
      }
    ).addTo(map)

    // Native Leaflet zoom control (top-right). Zooms one level per click,
    // respects minZoom/maxZoom, disables buttons at the limits, and stops
    // control clicks from triggering map interactions.
    const zoomControl = L.control.zoom({ position: 'topright' }).addTo(map)
    const zoomContainer = zoomControl.getContainer()

    let markerShown = false
    const showMarker = () => {
      if (markerShown) return
      markerShown = true
      L.marker([parsedLat, parsedLon], { icon: HOLLOW_MASK_ICON })
        .addTo(map)
        .bindPopup(
          `<b style="color:#ff2d2d;font-family:monospace">👹 SOUL LOCATED</b><br/>
           <span style="font-family:monospace;font-size:11px">${parsedLat.toFixed(4)}, ${parsedLon.toFixed(4)}</span>`,
          { className: 'evil-popup' }
        )
        .openPopup()
    }

    // Dramatic zoom-in sequence
    const introZoomTimers = [
      setTimeout(() => {
        map.flyTo([parsedLat, parsedLon], 6, { duration: 1.8, easeLinearity: 0.1 })
      }, 400),
      setTimeout(() => {
        map.flyTo([parsedLat, parsedLon], 12, { duration: 2.2, easeLinearity: 0.15 })
      }, 2600),
    ]
    const markerTimer = setTimeout(showMarker, 2600)

    // If the visitor zooms manually during the intro, let their input win.
    const handleManualZoom = () => {
      introZoomTimers.forEach(clearTimeout)
      map.stop()
    }
    zoomContainer.addEventListener('click', handleManualZoom, true)

    mapRef.current = map

    return () => {
      introZoomTimers.forEach(clearTimeout)
      clearTimeout(markerTimer)
      zoomContainer.removeEventListener('click', handleManualZoom, true)
      map.remove()
      mapRef.current = null
    }
  }, [lat, lon])

  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={containerRef}
        className="tracking-reiatsu-map"
        style={{
          width: '100%',
          height: '320px',
          borderRadius: '4px',
          border: '1px solid rgba(220, 50, 50, 0.5)',
          boxShadow: '0 0 30px rgba(220, 40, 40, 0.15)',
          overflow: 'hidden',
        }}
      />
      {/* Overlay label */}
      <div style={{
        position: 'absolute',
        top: '10px',
        left: '10px',
        background: 'rgba(8, 10, 8, 0.85)',
        border: '1px solid rgba(220,50,50,0.6)',
        borderRadius: '3px',
        padding: '4px 10px',
        fontFamily: "'Share Tech Mono', monospace",
        fontSize: '0.72rem',
        color: '#ff4444',
        letterSpacing: '2px',
        zIndex: 1000,
        textShadow: '0 0 8px rgba(220,50,50,0.8)',
      }}>
        ⊕ TRACKING REIATSU
      </div>
      {/* Corner crosshair decorations */}
      {['top-left','top-right','bottom-left','bottom-right'].map(pos => (
        <div key={pos} style={{
          position: 'absolute',
          width: '16px', height: '16px',
          borderColor: 'rgba(220,50,50,0.7)',
          borderStyle: 'solid',
          borderWidth: pos.includes('top') && pos.includes('left')    ? '2px 0 0 2px'
                      : pos.includes('top') && pos.includes('right')  ? '2px 2px 0 0'
                      : pos.includes('bottom') && pos.includes('left') ? '0 0 2px 2px'
                      :                                                   '0 2px 2px 0',
          top:    pos.includes('top')    ? '6px' : 'auto',
          bottom: pos.includes('bottom') ? '6px' : 'auto',
          left:   pos.includes('left')  ? '6px' : 'auto',
          right:  pos.includes('right') ? '6px' : 'auto',
          zIndex: 1000,
          pointerEvents: 'none',
        }} />
      ))}
    </div>
  )
}
