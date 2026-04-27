export default function SummaryBar({ summary }) {
  if (!summary) return null

  const stats = [
    { label: 'Total Meetings', value: summary.total, color: 'var(--text)' },
    { label: 'Matched', value: summary.matched, color: 'var(--green)' },
    { label: 'CRM Only', value: summary.crm_only, color: 'var(--purple)' },
    { label: 'Calendar Only', value: summary.calendar_only, color: 'var(--accent)' },
    { label: 'Conflicts', value: summary.with_conflicts, color: 'var(--amber)' },
    { label: 'Cancelled', value: summary.cancelled, color: 'var(--red)' },
  ]

  return (
    <div style={{
      display: 'flex',
      gap: '1px',
      background: 'var(--border)',
      borderBottom: '1px solid var(--border)',
      flexShrink: 0,
    }}>
      {stats.map(s => (
        <div key={s.label} style={{
          flex: 1,
          padding: '12px 16px',
          background: 'var(--surface)',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}>
          <span style={{ fontSize: 22, fontWeight: 700, fontFamily: 'Syne', color: s.color, lineHeight: 1 }}>
            {s.value}
          </span>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            {s.label}
          </span>
        </div>
      ))}
    </div>
  )
}
