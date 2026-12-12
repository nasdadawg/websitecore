'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Stats {
  total: number; thisMonth: number; won: number; activeFollowUps: number;
  breakdown: Record<string, number>; tenantName: string | null;
}
interface Lead { id: string; name: string; phone?: string; email?: string; status: string; priority?: string; createdAt: string; }

const STATUS_COLORS: Record<string, string> = {
  new: 'bg-blue-100 text-blue-700',
  contacted: 'bg-yellow-100 text-yellow-700',
  qualified: 'bg-purple-100 text-purple-700',
  won: 'bg-green-100 text-green-700',
  lost: 'bg-gray-100 text-gray-500',
  spam: 'bg-red-100 text-red-600',
};

const PRIORITY_COLORS: Record<string, string> = {
  vip: 'bg-purple-600 text-white',
  high: 'bg-red-500 text-white',
  normal: 'bg-blue-500 text-white',
  low: 'bg-gray-200 text-gray-600',
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function PortalDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentLeads, setRecentLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/portal/stats').then(r => r.json()),
      fetch('/api/portal/leads?limit=5').then(r => r.json()),
    ]).then(([s, l]) => {
      setStats(s as Stats);
      setRecentLeads((l as { docs: Lead[] }).docs ?? []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="p-8 flex items-center justify-center min-h-96">
      <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const conversionRate = stats && stats.total > 0 ? Math.round((stats.won / stats.total) * 100) : 0;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Overview</p>
        <h1 className="text-2xl font-bold text-gray-900 mt-1">{stats?.tenantName ?? 'Dashboard'}</h1>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Total Leads', value: stats?.total ?? 0, sub: 'all time' },
          { label: 'This Month', value: stats?.thisMonth ?? 0, sub: 'new leads' },
          { label: 'Closed Won', value: stats?.won ?? 0, sub: `${conversionRate}% rate` },
          { label: 'Active', value: stats?.activeFollowUps ?? 0, sub: 'in sequence' },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-xl border border-gray-200 p-5">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">{card.label}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{card.value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Pipeline + recent leads */}
      <div className="grid lg:grid-cols-5 gap-6">
        {/* Pipeline funnel */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-bold text-gray-700 mb-4">Pipeline</h2>
          <div className="space-y-2">
            {Object.entries(stats?.breakdown ?? {}).map(([status, count]) => {
              const pct = stats?.total ? Math.round((count / stats.total) * 100) : 0;
              return (
                <div key={status}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-gray-600 capitalize">{status}</span>
                    <span className="text-gray-400">{count}</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent leads */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-gray-700">Recent Leads</h2>
            <Link href="/portal/leads" className="text-xs font-semibold text-blue-600 hover:text-blue-700">View all →</Link>
          </div>
          <div className="space-y-3">
            {recentLeads.length === 0 && (
              <p className="text-sm text-gray-400 py-4 text-center">No leads yet</p>
            )}
            {recentLeads.map((lead) => (
              <Link key={lead.id} href={`/portal/leads/${lead.id}`} className="flex items-center justify-between py-2.5 border-b border-gray-50 last:border-0 hover:bg-gray-50 -mx-2 px-2 rounded-lg transition group">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{lead.name}</p>
                  <p className="text-xs text-gray-400">{lead.phone ?? lead.email ?? '—'}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-3">
                  {lead.priority && lead.priority !== 'normal' && (
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${PRIORITY_COLORS[lead.priority] ?? ''}`}>
                      {lead.priority.toUpperCase()}
                    </span>
                  )}
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_COLORS[lead.status] ?? 'bg-gray-100 text-gray-600'}`}>
                    {lead.status}
                  </span>
                  <span className="text-xs text-gray-300">{timeAgo(lead.createdAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
