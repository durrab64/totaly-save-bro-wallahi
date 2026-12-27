import { useEffect, useRef } from 'react'
import L from 'leaflet'
import {
  chooseZoomForAccuracy,
  formatAccuracy,
  isValidDeviceLocation,
  normalizeDeviceLocation,
  parseCoordinates,
} from './geolocation'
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

const DEVICE_LOCATION_ICON = L.divIcon({
  className: '',
  html: `
    <div class="device-location-marker" aria-hidden="true">
      <span class="device-location-marker-ring"></span>
      <span class="device-location-marker-dot"></span>
    </div>
  `,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
})

function buildApproximatePopup(latitude, longitude) {
  return `
    <div class="map-popup">
      <strong class="map-popup-title map-popup-title-approx">👹 SOUL LOCATED</strong>
      <span class="map-popup-source">APPROXIMATE IP LOCATION</span>
      <span class="map-popup-coords">${latitude.toFixed(4)}, ${longitude.toFixed(4)}</span>
      <span class="map-popup-meta">Network-derived estimate · not exact</span>
    </div>
  `
}

function buildDevicePopup(location) {
  const accuracy = formatAccuracy(location.accuracy) || `${Math.round(location.accuracy)} m`
  return `
    <div class="map-popup">
      <strong class="map-popup-title map-popup-title-device">📱 DEVICE LOCATION</strong>
      <span class="map-popup-source">Browser-provided coordinates</span>
      <span class="map-popup-coords">${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}</span>
      <span class="map-popup-meta">Accuracy: ±${accuracy}</span>
    </div>
  `
}

export default function LocationMap({ lat, lon, deviceLocation = null }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const circleRef = useRef(null)
  const applyDeviceRef = useRef(null)
  const introTimersRef = useRef([])
  const markerTimerRef = useRef(null)
  const latestDeviceRef = useRef(deviceLocation)
  latestDeviceRef.current = deviceLocation

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const approxCoordinates = parseCoordinates(lat, lon)
    const initialDevice = isValidDeviceLocation(latestDeviceRef.current)
      ? normalizeDeviceLocation(latestDeviceRef.current)
      : null
    const initialCenter = initialDevice || approxCoordinates
    if (!initialCenter) return

    // Start zoomed out for dramatic effect
    const map = L.map(containerRef.current, {
      center: [initialCenter.latitude, initialCenter.longitude],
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

    const showApproximateMarker = () => {
      if (!approxCoordinates) return
      if (isValidDeviceLocation(latestDeviceRef.current)) return
      let marker = markerRef.current
      if (!marker) {
        marker = L.marker([approxCoordinates.latitude, approxCoordinates.longitude], {
          icon: HOLLOW_MASK_ICON,
        }).addTo(map)
        markerRef.current = marker
      }
      marker.setLatLng([approxCoordinates.latitude, approxCoordinates.longitude])
      marker.setIcon(HOLLOW_MASK_ICON)
      marker.unbindPopup()
      marker.bindPopup(
        buildApproximatePopup(approxCoordinates.latitude, approxCoordinates.longitude),
        { className: 'evil-popup', maxWidth: 260, autoPan: false }
      )
      marker.openPopup()
    }

    // Dramatic approximate-location zoom-in sequence
    if (approxCoordinates) {
      introTimersRef.current = [
        setTimeout(() => {
          map.flyTo([approxCoordinates.latitude, approxCoordinates.longitude], 6, {
            duration: 1.8,
            easeLinearity: 0.1,
          })
        }, 400),
        setTimeout(() => {
          map.flyTo([approxCoordinates.latitude, approxCoordinates.longitude], 12, {
            duration: 2.2,
            easeLinearity: 0.15,
          })
        }, 2600),
      ]
      markerTimerRef.current = setTimeout(showApproximateMarker, 2600)
    }

    // If the visitor zooms manually during the intro, let their input win.
    const handleManualZoom = () => {
      introTimersRef.current.forEach(clearTimeout)
      introTimersRef.current = []
      map.stop()
    }
    zoomContainer.addEventListener('click', handleManualZoom, true)

    // Update the existing marker (and add an accuracy circle) when the
    // visitor opts into device geolocation. Approximate IP coordinates are
    // never written over device coordinates.
    const applyDeviceLocation = (rawLocation) => {
      if (!mapRef.current) return
      const location = normalizeDeviceLocation(rawLocation)
      if (!location) return

      introTimersRef.current.forEach(clearTimeout)
      introTimersRef.current = []
      if (markerTimerRef.current) {
        clearTimeout(markerTimerRef.current)
        markerTimerRef.current = null
      }
      map.stop()

      let marker = markerRef.current
      if (!marker) {
        marker = L.marker([location.latitude, location.longitude], {
          icon: DEVICE_LOCATION_ICON,
        }).addTo(map)
        markerRef.current = marker
      }
      marker.setLatLng([location.latitude, location.longitude])
      marker.setIcon(DEVICE_LOCATION_ICON)
      marker.unbindPopup()
      marker.bindPopup(buildDevicePopup(location), {
        className: 'device-popup',
        maxWidth: 270,
        autoPan: false,
      })

      if (!circleRef.current) {
        circleRef.current = L.circle([location.latitude, location.longitude], {
          radius: location.accuracy,
          color: '#9b8cff',
          weight: 1.5,
          opacity: 0.9,
          fillColor: '#8b5cf6',
          fillOpacity: 0.16,
          interactive: false,
        }).addTo(map)
      } else {
        circleRef.current.setLatLng([location.latitude, location.longitude])
        circleRef.current.setRadius(location.accuracy)
      }

      map.setView(
        [location.latitude, location.longitude],
        chooseZoomForAccuracy(location.accuracy),
        { animate: true }
      )
      marker.openPopup()
    }
    applyDeviceRef.current = applyDeviceLocation

    mapRef.current = map

    return () => {
      introTimersRef.current.forEach(clearTimeout)
      introTimersRef.current = []
      if (markerTimerRef.current) {
        clearTimeout(markerTimerRef.current)
        markerTimerRef.current = null
      }
      zoomContainer.removeEventListener('click', handleManualZoom, true)
      applyDeviceRef.current = null
      map.remove()
      mapRef.current = null
      markerRef.current = null
      circleRef.current = null
    }
  }, [lat, lon])

  useEffect(() => {
    if (!deviceLocation || !isValidDeviceLocation(deviceLocation)) return
    if (applyDeviceRef.current) {
      applyDeviceRef.current(deviceLocation)
    }
  }, [deviceLocation])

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
