import { X, AlertTriangle, Database, CalendarDays, GitMerge, Users, MapPin, Clock, Tag, FileText, Flag } from 'lucide-react'

function formatDateTime(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true,
    })
  } catch { return iso }
}

function Chip({ children, color = 'var(--accent)', bg }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 3,
      fontSize: 10, padding: '2px 7px', borderRadius: 3,
      color, background: bg || `${color}18`,
      fontWeight: 600, letterSpacing: '0.06em',
    }}>
      {children}
    </span>
  )
}

function Row({ icon, label, value }) {
  if (!value) return null
  return (
    <div style={{ display: 'flex', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: 120, flexShrink: 0, color: 'var(--text-muted)', fontSize: 11 }}>
        {icon}
        {label}
      </div>
      <div style={{ color: 'var(--text)', fontSize: 12, wordBreak: 'break-word' }}>{value}</div>
    </div>
  )
}

function SourcePanel({ title, data, color, icon }) {
  if (!data) return (
    <div style={{
      flex: 1, padding: 14, borderRadius: 6,
      background: 'var(--surface)', border: '1px solid var(--border)',
      opacity: 0.4,
    }}>
      <div style={{ fontSize: 10, color, fontWeight: 600, letterSpacing: '0.08em', marginBottom: 8 }}>
        {icon} {title}
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>No record in this source</div>
    </div>
  )

  const entries = Object.entries(data).filter(([k, v]) =>
    v !== null && v !== undefined && v !== '' &&
    !['created_at'].includes(k) &&
    !(Array.isArray(v) && v.length === 0)
  )

  return (
    <div style={{
      flex: 1, padding: 14, borderRadius: 6,
      background: 'var(--surface)', border: `1px solid ${color}40`,
    }}>
      <div style={{ fontSize: 10, color, fontWeight: 600, letterSpacing: '0.08em', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 5 }}>
        {icon} {title}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {entries.map(([k, v]) => (
          <div key={k} style={{ display: 'flex', gap: 8, padding: '4px 0', borderBottom: '1px solid var(--border)', fontSize: 11 }}>
            <div style={{ width: 110, flexShrink: 0, color: 'var(--text-muted)', fontStyle: 'italic' }}>{k}</div>
            <div style={{ color: 'var(--text-dim)', wordBreak: 'break-all' }}>
              {Array.isArray(v) ? v.join(', ') : String(v)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function MeetingDetail({ meeting: m, onClose }) {
  if (!m) return (
    <div style={{
      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: 'var(--text-muted)', flexDirection: 'column', gap: 8,
    }}>
      <CalendarDays size={28} color="var(--border2)" />
      <div style={{ fontSize: 12 }}>Select a meeting to inspect</div>
    </div>
  )

  const isCancelled = m.status?.toLowerCase() === 'cancelled' || m.flags?.includes('cancelled_in_crm')

  return (
    <div style={{ flex: 1, overflowY: 'auto', background: 'var(--surface)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{
        padding: '16px 20px', borderBottom: '1px solid var(--border)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12,
        position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 10,
      }}>
        <div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
            {m.source === 'both' && <Chip color="var(--green)"><GitMerge size={9} /> MATCHED</Chip>}
            {m.source === 'crm_only' && <Chip color="var(--purple)"><Database size={9} /> CRM ONLY</Chip>}
            {m.source === 'calendar_only' && <Chip color="var(--accent)"><CalendarDays size={9} /> CALENDAR ONLY</Chip>}
            {m.conflicts?.length > 0 && <Chip color="var(--amber)"><AlertTriangle size={9} /> {m.conflicts.length} CONFLICT{m.conflicts.length > 1 ? 'S' : ''}</Chip>}
            {isCancelled && <Chip color="var(--red)">CANCELLED</Chip>}
            {m.flags?.includes('recurring') && <Chip color="var(--text-muted)">RECURRING</Chip>}
          </div>
          <h2 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 18, lineHeight: 1.2 }}>{m.title}</h2>
        </div>
        <button
          onClick={onClose}
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: 4, flexShrink: 0 }}
        >
          <X size={16} />
        </button>
      </div>

      <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Unified Fields */}
        <div>
          <SectionLabel>Unified Record</SectionLabel>
          <Row icon={<Clock size={11} />} label="Start" value={formatDateTime(m.start_time)} />
          <Row icon={<Clock size={11} />} label="End" value={formatDateTime(m.end_time)} />
          <Row icon={<MapPin size={11} />} label="Location" value={m.location} />
          <Row icon={<Tag size={11} />} label="Type" value={m.meeting_type} />
          <Row icon={<Users size={11} />} label="Organizer" value={m.organizer} />
          <Row icon={<Users size={11} />} label="Owner" value={m.relationship_owner} />
          {m.client_name && <Row icon={<Users size={11} />} label="Client" value={`${m.client_name}${m.client_company ? ` — ${m.client_company}` : ''}`} />}
          {m.attendees?.length > 0 && <Row icon={<Users size={11} />} label="Attendees" value={m.attendees.join(', ')} />}
          {m.notes && <Row icon={<FileText size={11} />} label="CRM Notes" value={m.notes} />}
          {m.description && <Row icon={<FileText size={11} />} label="Cal Desc" value={m.description} />}
          {m.flags?.length > 0 && <Row icon={<Flag size={11} />} label="Flags" value={m.flags.join(', ')} />}
        </div>

        {/* Conflicts */}
        {m.conflicts?.length > 0 && (
          <div>
            <SectionLabel color="var(--amber)">⚠ Data Conflicts</SectionLabel>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {m.conflicts.map((c, i) => (
                <div key={i} style={{
                  padding: 12, borderRadius: 6,
                  background: 'var(--amber-dim)', border: '1px solid var(--amber)40',
                }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--amber)', marginBottom: 6 }}>
                    {c.field}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 4 }}>{c.description}</div>
                  <div style={{ display: 'flex', gap: 12, fontSize: 11 }}>
                    <div>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.08em', marginBottom: 2 }}>CRM</div>
                      <code style={{ color: 'var(--purple)', background: 'var(--surface)', padding: '1px 5px', borderRadius: 3 }}>{c.crm_value}</code>
                    </div>
                    <div>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.08em', marginBottom: 2 }}>CALENDAR</div>
                      <code style={{ color: 'var(--accent)', background: 'var(--surface)', padding: '1px 5px', borderRadius: 3 }}>{c.calendar_value}</code>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Raw Sources */}
        <div>
          <SectionLabel>Raw Source Records</SectionLabel>
          <div style={{ display: 'flex', gap: 10 }}>
            <SourcePanel
              title="CRM"
              data={m.crm_record}
              color="var(--purple)"
              icon={<Database size={10} />}
            />
            <SourcePanel
              title="CALENDAR"
              data={m.calendar_record}
              color="var(--accent)"
              icon={<CalendarDays size={10} />}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function SectionLabel({ children, color = 'var(--text-muted)' }) {
  return (
    <div style={{
      fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase',
      color, marginBottom: 8, paddingBottom: 4,
      borderBottom: '1px solid var(--border)',
    }}>
      {children}
    </div>
  )
}
