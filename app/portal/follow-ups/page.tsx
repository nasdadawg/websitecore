'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Lead {
  id: string; name: string; phone?: string; status: string; createdAt: string; priority?: string;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}

function nextStep(createdAt: string): { label: string; eta: string; urgent: boolean } {
  const days = (Date.now() - new Date(createdAt).getTime()) / 86400000;
  if (days < 1) return { label: 'Day 1 SMS', eta: 'in <24h', urgent: false };
  if (days < 3) return { label: 'Day 3 SMS', eta: `in ${Math.ceil(3 - days)}d`, urgent: false };
  if (days < 7) return { label: 'Day 7 SMS', eta: `in ${Math.ceil(7 - days)}d`, urgent: false };
  if (days < 14) return { label: 'Day 14 SMS', eta: `in ${Math.ceil(14 - days)}d`, urgent: false };
  return { label: 'Sequence done', eta: '—', urgent: false };
}

export default function FollowUpsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Active leads = in-progress follow-up sequences
    fetch('/api/portal/leads?status=new&limit=50')
      .then(r => r.json())
      .then((d: { docs: Lead[] }) => { setLeads(d.docs ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Automation</p>
        <h1 className="text-2xl font-bold text-gray-900 mt-0.5">Active Follow-ups</h1>
        <p className="text-sm text-gray-400 mt-1">Leads currently in the automated SMS sequence. Marks won/lost/spam to stop.</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : leads.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
          <p className="text-2xl mb-2">🎉</p>
          <p className="text-sm font-semibold text-gray-700">All caught up</p>
          <p className="text-xs text-gray-400 mt-1">No active follow-up sequences right now</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="border-b border-gray-100 px-5 py-3 bg-gray-50">
            <p className="text-xs font-semibold text-gray-500">{leads.length} active sequence{leads.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="divide-y divide-gray-50">
            {leads.map(lead => {
              const next = nextStep(lead.createdAt);
              return (
                <div key={lead.id} className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition">
                  <div className="flex-1 min-w-0">
                    <Link href={`/portal/leads/${lead.id}`} className="text-sm font-semibold text-gray-900 hover:text-blue-600 transition">
                      {lead.name}
                    </Link>
                    <p className="text-xs text-gray-400">{lead.phone ?? '—'} · Lead came in {timeAgo(lead.createdAt)}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold text-gray-700">{next.label}</p>
                    <p className="text-xs text-gray-400">{next.eta}</p>
                  </div>
                  <Link href={`/portal/leads/${lead.id}`}
                    className="text-xs text-blue-600 font-semibold hover:text-blue-700 transition shrink-0">
                    View →
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-6 bg-blue-50 border border-blue-100 rounded-xl p-4">
        <p className="text-xs font-semibold text-blue-800 mb-1">How sequences work</p>
        <p className="text-xs text-blue-600 leading-relaxed">
          Every new lead automatically gets an SMS on Day 1, Day 3, Day 7 (and Day 14 for real estate).
          Mark a lead <strong>Won</strong>, <strong>Lost</strong>, or <strong>Spam</strong> to stop all future messages.
          Customers can always reply STOP to unsubscribe.
        </p>
      </div>
    </div>
  );
}
