import { Calendar, AlertTriangle, GitMerge, Database, CalendarDays } from 'lucide-react'

function sourceColor(source) {
  if (source === 'both') return 'var(--green)'
  if (source === 'crm_only') return 'var(--purple)'
  return 'var(--accent)'
}

function sourceLabel(source) {
  if (source === 'both') return 'MATCHED'
  if (source === 'crm_only') return 'CRM'
  return 'CAL'
}

function sourceIcon(source) {
  if (source === 'both') return <GitMerge size={10} />
  if (source === 'crm_only') return <Database size={10} />
  return <CalendarDays size={10} />
}

function formatDate(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' })
}

function formatTime(isoStr) {
  if (!isoStr) return ''
  try {
    const d = new Date(isoStr)
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
  } catch { return '' }
}

export default function MeetingList({ meetings, loading, selected, onSelect }) {
  if (loading) return (
    <div style={{ flex: '0 0 380px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 20, marginBottom: 8 }}>⟳</div>
        <div style={{ fontSize: 11 }}>Loading...</div>
      </div>
    </div>
  )

  return (
    <div style={{
      flex: '0 0 380px',
      borderRight: '1px solid var(--border)',
      overflowY: 'auto',
      background: 'var(--bg)',
    }}>
      <div style={{
        padding: '10px 14px',
        fontSize: 10, color: 'var(--text-muted)',
        borderBottom: '1px solid var(--border)',
        letterSpacing: '0.06em',
      }}>
        {meetings.length} MEETING{meetings.length !== 1 ? 'S' : ''}
      </div>

      {meetings.length === 0 && (
        <div style={{ padding: 24, color: 'var(--text-muted)', fontSize: 11, textAlign: 'center' }}>
          No meetings match your filters
        </div>
      )}

      {meetings.map(m => {
        const isSelected = selected?.id === m.id
        const isCancelled = m.status?.toLowerCase() === 'cancelled' || m.flags?.includes('cancelled_in_crm')
        const color = sourceColor(m.source)

        return (
          <div
            key={m.id}
            onClick={() => onSelect(m)}
            style={{
              padding: '11px 14px',
              borderBottom: '1px solid var(--border)',
              cursor: 'pointer',
              background: isSelected ? 'var(--surface2)' : 'transparent',
              borderLeft: isSelected ? `3px solid ${color}` : '3px solid transparent',
              transition: 'background 0.1s',
              opacity: isCancelled ? 0.5 : 1,
            }}
          >
            {/* Top row: date + source badge */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Calendar size={9} />
                {formatDate(m.date)}
                {m.start_time && <span style={{ color: 'var(--text-muted)' }}> · {formatTime(m.start_time)}</span>}
              </div>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                {m.conflicts?.length > 0 && (
                  <span title={`${m.conflicts.length} conflict(s)`}>
                    <AlertTriangle size={11} color="var(--amber)" />
                  </span>
                )}
                {isCancelled && (
                  <span style={{ fontSize: 9, color: 'var(--red)', letterSpacing: '0.06em' }}>CANCELLED</span>
                )}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 3,
                  fontSize: 9, fontWeight: 600, letterSpacing: '0.08em',
                  color,
                  background: `${color}18`,
                  padding: '2px 6px',
                  borderRadius: 3,
                }}>
                  {sourceIcon(m.source)}
                  {sourceLabel(m.source)}
                </div>
              </div>
            </div>

            {/* Title */}
            <div style={{
              fontFamily: 'Syne', fontWeight: 600, fontSize: 13,
              color: 'var(--text)', marginBottom: 4, lineHeight: 1.3,
              textDecoration: isCancelled ? 'line-through' : 'none',
            }}>
              {m.title}
            </div>

            {/* Client + owner */}
            <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
              {m.client_company && <span>{m.client_company}</span>}
              {m.client_company && m.relationship_owner && <span style={{ color: 'var(--text-muted)' }}> · </span>}
              {m.relationship_owner && <span style={{ color: 'var(--text-muted)' }}>{m.relationship_owner.split(' ')[0]}</span>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
