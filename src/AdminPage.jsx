import { useEffect, useState } from 'react'
import './AdminPage.css'

export default function AdminPage({ onGoBack }) {
  const [victims, setVictims] = useState([])
  const [stats, setStats] = useState({ total: 0, today: 0 })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/stats')
      .then(r => r.json())
      .then(data => setStats(data))
      .catch(() => {})

    fetch('/api/victims')
      .then(r => r.json())
      .then(data => setVictims(data.victims || []))
      .catch(() => setVictims([]))
      .finally(() => setLoading(false))
  }, [])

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
    </div>
  )
}
