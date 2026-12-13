'use client';
import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

interface Message {
  id: string; direction: 'inbound' | 'outbound'; body: string;
  from: string; to: string; status: string; createdAt: string;
}
interface Appointment {
  id: string; startTime: string; endTime?: string; status: string; source: string;
}

interface Lead {
  id: string; name: string; phone?: string; email?: string; message?: string;
  status: string; priority?: string; intentScore?: number; summary?: string;
  recommendedAction?: string; createdAt: string; vapiCallId?: string;
  jobCompletedAt?: string; notes?: string;
}
interface Event { id: string; type: string; note?: string; data?: unknown; createdAt: string; }

const STATUS_OPTIONS = ['new', 'contacted', 'qualified', 'won', 'lost', 'spam'];

const STATUS_COLORS: Record<string, string> = {
  new: 'bg-blue-50 text-blue-700 ring-blue-200',
  contacted: 'bg-yellow-50 text-yellow-700 ring-yellow-200',
  qualified: 'bg-purple-50 text-purple-700 ring-purple-200',
  won: 'bg-green-50 text-green-700 ring-green-200',
  lost: 'bg-gray-50 text-gray-500 ring-gray-200',
  spam: 'bg-red-50 text-red-600 ring-red-200',
};

const PRIORITY_BADGE: Record<string, string> = {
  vip: 'bg-purple-600 text-white',
  high: 'bg-red-500 text-white',
  normal: 'bg-blue-500 text-white',
  low: 'bg-gray-200 text-gray-600',
};

const EVENT_ICONS: Record<string, string> = {
  'lead.created': '📥',
  'lead.scored': '🤖',
  'lead.status_changed': '🔄',
  'vapi.call_initiated': '📞',
  'followup.sms_sent': '💬',
  'review.requested': '⭐',
  'review.skipped_dedup': '⏭️',
  default: '📌',
};

function fmt(iso: string) {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function LeadDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [lead, setLead] = useState<Lead | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notes, setNotes] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [smsBody, setSmsBody] = useState('');
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState<'timeline' | 'sms' | 'appointments'>('timeline');
  const msgEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = async () => {
      const [leadRes, msgsRes, apptsRes] = await Promise.all([
        fetch(`/api/portal/leads/${id}`),
        fetch(`/cms-api/messages?where[lead][equals]=${id}&limit=100&depth=0&sort=createdAt`, { credentials: 'include' }),
        fetch(`/cms-api/appointments?where[lead][equals]=${id}&limit=50&depth=0&sort=-startTime`, { credentials: 'include' }),
      ]);
      const [d, msgsData, apptsData] = await Promise.all([leadRes.json(), msgsRes.json(), apptsRes.json()]);
      const lead_ = (d as { lead: Lead; events: Event[] });
      setLead(lead_.lead);
      setNotes(lead_.lead.notes ?? '');
      setEvents(lead_.events ?? []);
      setMessages((msgsData as { docs: Message[] }).docs ?? []);
      setAppointments((apptsData as { docs: Appointment[] }).docs ?? []);
      setLoading(false);
    };
    load().catch(() => setLoading(false));
  }, [id]);

  useEffect(() => { msgEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const sendSMS = async () => {
    if (!smsBody.trim() || sending || !lead?.phone) return;
    setSending(true);
    try {
      await fetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('site_secret') ?? ''}` },
        body: JSON.stringify({ leadId: id, message: smsBody }),
      });
      setMessages(prev => [...prev, { id: Date.now().toString(), direction: 'outbound', body: smsBody, from: '', to: lead.phone ?? '', status: 'sent', createdAt: new Date().toISOString() }]);
      setSmsBody('');
    } finally { setSending(false); }
  };

  const updateStatus = async (status: string) => {
    setStatusUpdating(true);
    const res = await fetch(`/api/portal/leads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const d = await res.json() as { lead: Lead };
      setLead(d.lead);
    }
    setStatusUpdating(false);
  };

  const saveNotes = async () => {
    setSaving(true);
    await fetch(`/api/portal/leads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes }),
    });
    setSaving(false);
  };

  if (loading) return (
    <div className="p-8 flex items-center justify-center min-h-96">
      <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!lead) return (
    <div className="p-8 text-center text-gray-400">Lead not found</div>
  );

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Back */}
      <Link href="/portal/leads" className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-700 mb-6 transition">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        All Leads
      </Link>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left — lead info + actions */}
        <div className="lg:col-span-1 space-y-4">
          {/* Identity card */}
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <div className="flex items-start justify-between mb-3">
              <h1 className="text-lg font-bold text-gray-900">{lead.name}</h1>
              {lead.priority && (
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${PRIORITY_BADGE[lead.priority] ?? ''}`}>
                  {lead.priority.toUpperCase()}
                </span>
              )}
            </div>
            {lead.phone && (
              <a href={`tel:${lead.phone}`} className="flex items-center gap-2 text-sm text-gray-600 hover:text-blue-600 transition mb-1.5">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.948V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                {lead.phone}
              </a>
            )}
            {lead.email && (
              <a href={`mailto:${lead.email}`} className="flex items-center gap-2 text-sm text-gray-600 hover:text-blue-600 transition">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                {lead.email}
              </a>
            )}
            <p className="text-xs text-gray-400 mt-3">Received {fmt(lead.createdAt)}</p>
          </div>

          {/* Status */}
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Status</p>
            <div className="space-y-1.5">
              {STATUS_OPTIONS.map(s => (
                <button key={s} onClick={() => updateStatus(s)} disabled={statusUpdating || lead.status === s}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition ring-1 ${
                    lead.status === s
                      ? `${STATUS_COLORS[s] ?? 'bg-gray-50 ring-gray-200'} ring-1`
                      : 'text-gray-500 ring-transparent hover:bg-gray-50'
                  }`}>
                  {lead.status === s && <span className="mr-1.5">✓</span>}
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* AI insight */}
          {(lead.intentScore != null || lead.summary || lead.recommendedAction) && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">AI Insight</p>
              {lead.intentScore != null && (
                <div className="mb-3">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-500">Intent score</span>
                    <span className="font-semibold text-gray-800">{lead.intentScore}/100</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${lead.intentScore >= 70 ? 'bg-green-500' : lead.intentScore >= 40 ? 'bg-yellow-400' : 'bg-gray-300'}`}
                      style={{ width: `${lead.intentScore}%` }} />
                  </div>
                </div>
              )}
              {lead.summary && <p className="text-sm text-gray-600 mb-2">{lead.summary}</p>}
              {lead.recommendedAction && (
                <div className="bg-blue-50 rounded-lg px-3 py-2 text-xs font-medium text-blue-700">
                  💡 {lead.recommendedAction}
                </div>
              )}
            </div>
          )}

          {/* Notes */}
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Notes</p>
            <textarea
              value={notes} onChange={e => setNotes(e.target.value)} rows={4}
              placeholder="Add notes about this lead…"
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
            <button onClick={saveNotes} disabled={saving}
              className="mt-2 w-full py-2 bg-gray-900 text-white text-xs font-semibold rounded-lg hover:bg-gray-700 disabled:opacity-50 transition">
              {saving ? 'Saving…' : 'Save notes'}
            </button>
          </div>
        </div>

        {/* Right — tabs: timeline / sms / appointments */}
        <div className="lg:col-span-2 space-y-4">
          {/* Original message */}
          {lead.message && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Their Message</p>
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{lead.message}</p>
            </div>
          )}

          {/* Tab bar */}
          <div className="flex gap-1 border-b border-gray-200">
            {(['timeline', 'sms', 'appointments'] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-4 py-2 text-sm font-medium capitalize transition-colors ${tab === t ? 'text-gray-900 border-b-2 border-gray-900' : 'text-gray-400 hover:text-gray-700'}`}>
                {t === 'sms' ? `SMS (${messages.length})` : t === 'appointments' ? `Appts (${appointments.length})` : 'Timeline'}
              </button>
            ))}
          </div>

          {/* Timeline tab */}
          {tab === 'timeline' && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="space-y-0">
                {lead.vapiCallId && <TimelineItem icon="📞" title="AI voice call placed" sub={`Call ID: ${lead.vapiCallId}`} time={lead.createdAt} />}
                {lead.jobCompletedAt && <TimelineItem icon="✅" title="Job marked complete" sub="Review request sent" time={lead.jobCompletedAt} />}
                {events.map(ev => (
                  <TimelineItem key={ev.id} icon={EVENT_ICONS[ev.type] ?? EVENT_ICONS.default}
                    title={ev.type.replace(/\./g, ' ').replace(/_/g, ' ')} sub={ev.note ?? ''} time={ev.createdAt} />
                ))}
                <TimelineItem icon="📥" title="Lead received" sub="from form submission" time={lead.createdAt} last />
              </div>
            </div>
          )}

          {/* SMS tab */}
          {tab === 'sms' && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1 mb-4">
                {messages.length === 0 && <p className="text-sm text-gray-400 text-center py-8">No messages yet.</p>}
                {messages.map(msg => (
                  <div key={msg.id} className={`flex ${msg.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${msg.direction === 'outbound' ? 'bg-gray-900 text-white rounded-br-sm' : 'bg-gray-100 text-gray-800 rounded-bl-sm'}`}>
                      <p>{msg.body}</p>
                      <p className="text-[11px] mt-1 text-gray-400">
                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {msg.status}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={msgEndRef} />
              </div>
              <div className="flex gap-2">
                <textarea value={smsBody} onChange={e => setSmsBody(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendSMS(); } }}
                  placeholder="Type a message… (Enter to send)" rows={2} maxLength={1600}
                  className="flex-1 text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-gray-300" />
                <button onClick={sendSMS} disabled={sending || !smsBody.trim()}
                  className="self-end bg-gray-900 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-gray-700 disabled:opacity-40 transition-colors">
                  {sending ? '…' : 'Send'}
                </button>
              </div>
              <p className="text-xs text-gray-300 mt-1 text-right">{smsBody.length}/160</p>
            </div>
          )}

          {/* Appointments tab */}
          {tab === 'appointments' && (
            <div className="space-y-3">
              {appointments.length === 0 && <p className="text-sm text-gray-400 text-center py-8 bg-white rounded-xl border border-gray-200">No appointments yet.</p>}
              {appointments.map(appt => (
                <div key={appt.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">
                      {new Date(appt.startTime).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
                      {' · '}
                      {new Date(appt.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                    <p className="text-xs text-gray-400 capitalize mt-0.5">{appt.source}</p>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full font-semibold capitalize ${appt.status === 'scheduled' ? 'bg-green-100 text-green-700' : appt.status === 'cancelled' ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-500'}`}>
                    {appt.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TimelineItem({ icon, title, sub, time, last = false }: {
  icon: string; title: string; sub?: string; time: string; last?: boolean;
}) {
  return (
    <div className={`flex gap-3 pb-4 ${!last ? 'border-l-2 border-gray-100 ml-3' : ''}`}>
      <div className="flex-shrink-0 -ml-3 w-6 h-6 bg-white border-2 border-gray-200 rounded-full flex items-center justify-center text-xs">
        {icon}
      </div>
      <div className="min-w-0 pb-1">
        <p className="text-sm font-medium text-gray-800 capitalize">{title}</p>
        {sub && <p className="text-xs text-gray-400">{sub}</p>}
        <p className="text-xs text-gray-300 mt-0.5">{fmt(time)}</p>
      </div>
    </div>
  );
}
