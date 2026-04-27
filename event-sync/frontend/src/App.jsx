import { useState, useEffect, useCallback } from 'react'
import Sidebar from './components/Sidebar'
import MeetingList from './components/MeetingList'
import MeetingDetail from './components/MeetingDetail'
import SummaryBar from './components/SummaryBar'
import './index.css'

const API = 'http://localhost:8000/api'

export default function App() {
  const [meetings, setMeetings] = useState([])
  const [summary, setSummary] = useState(null)
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({ source: '', owner: '', has_conflicts: '', status: '', q: '' })

  const fetchMeetings = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([k, v]) => { if (v !== '') params.set(k, v) })
    const res = await fetch(`${API}/meetings?${params}`)
    const data = await res.json()
    setMeetings(data.meetings)
    setLoading(false)
  }, [filters])

  useEffect(() => {
    fetch(`${API}/summary`).then(r => r.json()).then(setSummary)
  }, [])

  useEffect(() => { fetchMeetings() }, [fetchMeetings])

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar filters={filters} setFilters={setFilters} summary={summary} />
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <SummaryBar summary={summary} />
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          <MeetingList meetings={meetings} loading={loading} selected={selected} onSelect={setSelected} />
          <MeetingDetail meeting={selected} onClose={() => setSelected(null)} />
        </div>
      </main>
    </div>
  )
}
