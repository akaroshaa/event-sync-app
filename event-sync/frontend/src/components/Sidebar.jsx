import { Search, Filter } from 'lucide-react'

const OWNERS = ['Sarah Chen', 'James Wu', 'Priya Sharma']
const SOURCES = [
  { value: '', label: 'All Sources' },
  { value: 'both', label: 'Matched (Both)' },
  { value: 'crm_only', label: 'CRM Only' },
  { value: 'calendar_only', label: 'Calendar Only' },
]
const STATUSES = ['', 'confirmed', 'tentative', 'cancelled', 'scheduled']

export default function Sidebar({ filters, setFilters, summary }) {
  const set = (k, v) => setFilters(f => ({ ...f, [k]: v }))
  const hasDupes = summary?.intra_source_duplicates?.length > 0

  return (
    <aside style={{
      width: 220,
      background: 'var(--surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      overflow: 'hidden',
    }}>
      {/* Logo */}
      <div style={{
        padding: '18px 16px 14px',
        borderBottom: '1px solid var(--border)',
      }}>
        <div style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em', color: 'var(--text)' }}>
          event<span style={{ color: 'var(--accent)' }}>sync</span>
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2, letterSpacing: '0.06em' }}>
          MEETING RECONCILER
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 0' }}>
        {/* Search */}
        <div style={{ padding: '0 12px 12px' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6,
            background: 'var(--surface2)', border: '1px solid var(--border)',
            borderRadius: 6, padding: '6px 10px',
          }}>
            <Search size={12} color="var(--text-muted)" />
            <input
              value={filters.q}
              onChange={e => set('q', e.target.value)}
              placeholder="Search..."
              style={{
                background: 'none', border: 'none', outline: 'none',
                color: 'var(--text)', fontSize: 12, width: '100%',
                fontFamily: 'DM Mono',
              }}
            />
          </div>
        </div>

        <Section label="Source">
          {SOURCES.map(s => (
            <FilterBtn key={s.value} active={filters.source === s.value} onClick={() => set('source', s.value)}>
              {s.label}
            </FilterBtn>
          ))}
        </Section>

        <Section label="Owner">
          <FilterBtn active={filters.owner === ''} onClick={() => set('owner', '')}>All</FilterBtn>
          {OWNERS.map(o => (
            <FilterBtn key={o} active={filters.owner === o} onClick={() => set('owner', o)}>
              {o.split(' ')[0]}
            </FilterBtn>
          ))}
        </Section>

        <Section label="Conflicts">
          <FilterBtn active={filters.has_conflicts === ''} onClick={() => set('has_conflicts', '')}>All</FilterBtn>
          <FilterBtn active={filters.has_conflicts === 'true'} onClick={() => set('has_conflicts', 'true')}>
            <span style={{ color: 'var(--amber)' }}>⚠</span> Has Conflicts
          </FilterBtn>
        </Section>

        <Section label="Status">
          {STATUSES.map(s => (
            <FilterBtn key={s} active={filters.status === s} onClick={() => set('status', s)}>
              {s === '' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
            </FilterBtn>
          ))}
        </Section>

        {hasDupes && (
          <div style={{ margin: '12px', padding: '10px', background: 'var(--amber-dim)', border: '1px solid var(--amber)', borderRadius: 6 }}>
            <div style={{ fontSize: 10, color: 'var(--amber)', fontWeight: 600, marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              ⚠ Duplicate Detected
            </div>
            {summary.intra_source_duplicates.map((d, i) => (
              <div key={i} style={{ fontSize: 10, color: 'var(--text-dim)', lineHeight: 1.5 }}>
                {d.event_id_a} & {d.event_id_b}<br />
                <span style={{ color: 'var(--text-muted)' }}>{d.title_a}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}

function Section({ label, children }) {
  return (
    <div style={{ padding: '0 12px 16px' }}>
      <div style={{
        fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.1em',
        textTransform: 'uppercase', marginBottom: 6, paddingLeft: 2,
      }}>
        {label}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {children}
      </div>
    </div>
  )
}

function FilterBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        textAlign: 'left', padding: '5px 8px', borderRadius: 4, border: 'none',
        background: active ? 'var(--accent-dim)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--text-dim)',
        fontSize: 11, cursor: 'pointer', transition: 'all 0.1s',
        borderLeft: active ? '2px solid var(--accent)' : '2px solid transparent',
      }}
    >
      {children}
    </button>
  )
}
