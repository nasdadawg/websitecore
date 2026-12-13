'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Appointment = {
  id: string;
  startTime: string;
  endTime?: string;
  status: string;
  source: string;
  inviteeName?: string;
  inviteeEmail?: string;
  inviteePhone?: string;
  lead?: { id: string; name: string } | null;
};

const STATUS_STYLES: Record<string, string> = {
  scheduled: 'bg-green-100 text-green-700',
  completed: 'bg-blue-100 text-blue-700',
  cancelled: 'bg-red-100 text-red-600',
  no_show:   'bg-orange-100 text-orange-600',
};

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

export default function AppointmentsPage() {
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'upcoming' | 'all'>('upcoming');

  useEffect(() => {
    setLoading(true);
    const url = filter === 'upcoming'
      ? `/cms-api/appointments?where[status][equals]=scheduled&where[startTime][greater_than]=${new Date().toISOString()}&limit=100&depth=1&sort=startTime`
      : '/cms-api/appointments?limit=100&depth=1&sort=-startTime';

    fetch(url, { credentials: 'include' })
      .then(r => r.json())
      .then((d: { docs: Appointment[] }) => { setAppts(d.docs ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [filter]);

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Appointments</h1>
          <p className="text-sm text-gray-500">Booked via Calendly</p>
        </div>
        <div className="flex gap-2">
          {(['upcoming', 'all'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`text-xs px-3 py-1.5 rounded-full font-semibold capitalize transition-colors ${filter === f ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-32 text-gray-400 text-sm">Loading…</div>
      ) : appts.length === 0 ? (
        <div className="text-center py-16 text-gray-400 text-sm">No appointments yet.</div>
      ) : (
        <div className="space-y-3">
          {appts.map(appt => (
            <div key={appt.id} className="bg-white rounded-xl border border-gray-200 p-5 flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold text-gray-800 text-sm">{appt.inviteeName ?? 'Unknown'}</p>
                <p className="text-xs text-gray-500 mt-0.5">{fmt(appt.startTime)}</p>
                {appt.inviteePhone && <p className="text-xs text-gray-400 mt-0.5">{appt.inviteePhone}</p>}
                {appt.inviteeEmail && <p className="text-xs text-gray-400">{appt.inviteeEmail}</p>}
                {appt.lead && (
                  <Link href={`/portal/leads/${(appt.lead as { id: string }).id}`}
                    className="text-xs text-blue-600 hover:underline mt-1 inline-block">
                    View lead →
                  </Link>
                )}
              </div>
              <div className="text-right shrink-0">
                <span className={`text-xs px-2.5 py-1 rounded-full font-semibold capitalize ${STATUS_STYLES[appt.status] ?? 'bg-gray-100 text-gray-500'}`}>
                  {appt.status.replace('_', ' ')}
                </span>
                <p className="text-xs text-gray-300 mt-1 capitalize">{appt.source}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
