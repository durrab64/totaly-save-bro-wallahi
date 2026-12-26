import { useEffect, useState } from 'react'
import './AdminPage.css'

export default function AdminPage({ onGoBack }) {
  const [victims, setVictims] = useState([])
  const [stats, setStats] = useState({ total: 0, today: 0 })
  const [adminInput, setAdminInput] = useState('')
  const [adminSecret, setAdminSecret] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [nextCursor, setNextCursor] = useState(null)
  const [cursorStack, setCursorStack] = useState([null])

  useEffect(() => {
    fetch('/api/stats')
      .then(r => r.json())
      .then(data => setStats(data))
      .catch(() => {})
  }, [])

  const loadVictims = async (secret, cursor) => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ limit: '50' })
      if (cursor) params.set('cursor', cursor)
      const response = await fetch(`/api/victims?${params}`, {
        headers: { Authorization: `Bearer ${secret}` },
      })
      const data = await response.json()
      if (!response.ok) {
        setError(data.error || 'Unable to load archived records')
        setVictims([])
        return
      }
      const allVictims = data.victims || []
      // Deduplicate: show only 1 soul per unique IP address
      const seenIps = new Set()
      const uniqueVictims = allVictims.filter((v) => {
        if (seenIps.has(v.ip)) return false
        seenIps.add(v.ip)
        return true
      })
      setVictims(uniqueVictims)
      setNextCursor(data.nextCursor || null)
    } catch {
      setError('Unable to connect to the archives')
      setVictims([])
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = (event) => {
    event.preventDefault()
    const secret = adminInput.trim()
    if (!secret) return
    setAdminSecret(secret)
    setCursorStack([null])
    loadVictims(secret, null)
  }

  const handleNextPage = () => {
    if (!nextCursor) return
    setCursorStack([...cursorStack, nextCursor])
    loadVictims(adminSecret, nextCursor)
  }

  const handlePreviousPage = () => {
    if (cursorStack.length < 2) return
    const previousStack = cursorStack.slice(0, -1)
    setCursorStack(previousStack)
    loadVictims(adminSecret, previousStack[previousStack.length - 1])
  }

  const handleSignOut = () => {
    setAdminInput('')
    setAdminSecret('')
    setVictims([])
    setNextCursor(null)
    setCursorStack([null])
    setError('')
  }

  if (loading) {
    return (
      <div className="admin-root">
        <div className="admin-card">
          <h1>⚔️ GOTEI 13 ARCHIVES</h1>
          <p>Loading captured souls...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="admin-root">
      <div className="admin-header">
        <h1>⚔️ GOTEI 13 — CAPTURED SOULS ARCHIVES</h1>
        <button className="back-btn" onClick={onGoBack}>
          ← Return to Surveillance
        </button>
      </div>

      <div className="admin-stats">
        <div className="stat-card">
          <div className="stat-number">{stats.total}</div>
          <div className="stat-label">Total Souls Captured</div>
        </div>
        <div className="stat-card">
          <div className="stat-number">{stats.today}</div>
          <div className="stat-label">Captured Today</div>
        </div>
      </div>

      <form className="admin-auth-form" onSubmit={handleLogin}>
        <label htmlFor="admin-secret">Administrative secret</label>
        <input
          id="admin-secret"
          type="password"
          autoComplete="current-password"
          value={adminInput}
          onChange={event => setAdminInput(event.target.value)}
          required
        />
        <button type="submit">Load archives</button>
        {adminSecret && <button type="button" onClick={handleSignOut}>Sign out</button>}
      </form>
      {error && <p className="admin-error" role="alert">{error}</p>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>#</th>
              <th>IP / Reiatsu</th>
              <th>Location</th>
              <th>Division / ISP</th>
              <th>Time Zone</th>
              <th>User Agent</th>
              <th>Captured</th>
            </tr>
          </thead>
          <tbody>
            {victims.length === 0 ? (
              <tr>
                <td colSpan="7" className="empty">No souls captured yet. The 11th Division is waiting...</td>
              </tr>
            ) : (
              victims.map((v, i) => (
                <tr key={v.id}>
                  <td>{v.id}</td>
                  <td className="mono">{v.ip}</td>
                  <td>
                    {v.city}, {v.region}<br />
                    <span className="country">{v.country}</span>
                  </td>
                  <td>{v.org}</td>
                  <td>{v.timezone}</td>
                  <td className="mono small">{v.user_agent}</td>
                  <td className="mono small">{v.timestamp}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="admin-pagination">
        <button type="button" onClick={handlePreviousPage} disabled={!adminSecret || cursorStack.length < 2 || loading}>
          Previous
        </button>
        <button type="button" onClick={handleNextPage} disabled={!adminSecret || !nextCursor || loading}>
          Next
        </button>
      </div>
    </div>
  )
}
