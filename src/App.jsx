import { useState } from 'react'
import LandingPage from './LandingPage'
import SurveillancePage from './SurveillancePage'
import AdminPage from './AdminPage'
import RevealPage from './RevealPage'

export default function App() {
  const [phase, setPhase] = useState('landing') // 'landing' | 'loading' | 'busted' | 'reveal' | 'admin'
  const [ipData, setIpData] = useState(null)
  const [stored, setStored] = useState(false)
  const [storedId, setStoredId] = useState(null)

  const handleButtonClick = async (soulName = '') => {
    setPhase('loading')

    try {
      const consentRes = await fetch('/api/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: true }),
      })
      if (!consentRes.ok) throw new Error('Consent could not be verified')

      // Step 1: Get IP data from public APIs (client-side attempt first)
      let raw
      try {
        const res = await fetch(
          'http://ip-api.com/json/?fields=status,query,city,regionName,country,lat,lon,zip,timezone,isp,org'
        )
        raw = await res.json()
        if (raw.status !== 'success') throw new Error('API returned failure status')
      } catch {
        const res2 = await fetch('https://ipinfo.io/json')
        const raw2 = await res2.json()
        const [lat, lon] = (raw2.loc || '0,0').split(',')
        raw = {
          status: 'success',
          query: raw2.ip,
          city: raw2.city,
          regionName: raw2.region,
          country: raw2.country,
          lat: lat,
          lon: lon,
          zip: raw2.postal,
          timezone: raw2.timezone,
          isp: raw2.org,
          org: raw2.org,
        }
      }

      const ipData = {
        name: soulName.trim() || 'N/A',
        ip: raw.query,
        city: raw.city,
        region: raw.regionName,
        country: raw.country,
        latitude: raw.lat,
        longitude: raw.lon,
        postal: raw.zip,
        timezone: raw.timezone,
        org: raw.org || raw.isp,
      }

      setIpData(ipData)

      // Step 2: Send data to the Soul Society backend (database)
      const dbRes = await fetch('/api/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ipData),
      })

      const dbResult = await dbRes.json()
      if (dbResult.success) {
        setStored(true)
        setStoredId(dbResult.id)
      }

    } catch (err) {
      console.error('Collection error:', err)
      setIpData({
        name: soulName.trim() || 'N/A',
        ip: 'Unavailable',
        city: 'N/A',
        region: 'N/A',
        country: 'N/A',
        latitude: 'N/A',
        longitude: 'N/A',
        postal: 'N/A',
        timezone: 'N/A',
        org: 'N/A',
      })
    }

    setTimeout(() => setPhase('reveal'), 1200)
  }

  if (phase === 'landing') return <LandingPage onButtonClick={handleButtonClick} />
  if (phase === 'loading') return <LoadingScreen />
  if (phase === 'reveal') return <RevealPage data={ipData} victimId={stored ? storedId : null} onGoBack={() => setPhase('landing')} />
  if (phase === 'admin') return <AdminPage onGoBack={() => setPhase('landing')} />
  return <SurveillancePage data={ipData} stored={stored} storedId={storedId} onGoToAdmin={() => setPhase('admin')} />
}

function LoadingScreen() {
  return (
    <div style={{
      height: '100vh',
      background: '#0a0a0a',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '1.5rem',
      fontFamily: "'Rajdhani', sans-serif",
    }}>
      <div style={{ fontSize: '4rem', animation: 'spin 0.6s linear infinite', color: '#d8a8ff' }}>⚔️</div>
      <p style={{ fontSize: '1.4rem', color: '#ff6b6b', fontWeight: 600, letterSpacing: '2px' }}>
        CAPTURING YOUR SOUL...
      </p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
