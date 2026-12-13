'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Stats {
  total: number; thisMonth: number; won: number; activeFollowUps: number;
  breakdown: Record<string, number>; tenantName: string | null;
}
interface Lead {
  id: string; name: string; phone?: string; email?: string;
  status: string; priority?: string; createdAt: string; source?: string;
}

const STATUS_CFG: Record<string, { dot: string; label: string; bar: string }> = {
  new:        { dot: 'bg-blue-400',    label: 'text-blue-400',    bar: 'bg-blue-500'    },
  contacted:  { dot: 'bg-amber-400',   label: 'text-amber-400',   bar: 'bg-amber-500'   },
  qualified:  { dot: 'bg-violet-400',  label: 'text-violet-400',  bar: 'bg-violet-500'  },
  won:        { dot: 'bg-emerald-400', label: 'text-emerald-400', bar: 'bg-emerald-500' },
  lost:       { dot: 'bg-zinc-500',    label: 'text-zinc-500',    bar: 'bg-zinc-600'    },
  spam:       { dot: 'bg-red-500',     label: 'text-red-400',     bar: 'bg-red-500'     },
};

const STAT_CARDS = [
  {
    key: 'total',
    label: 'Total Leads',
    sub: (s: Stats) => 'all time',
    value: (s: Stats) => s.total,
    color: 'from-blue-500/20 to-blue-600/5',
    border: 'border-blue-500/20',
    num: 'text-blue-400',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    key: 'thisMonth',
    label: 'This Month',
    sub: (s: Stats) => 'new leads',
    value: (s: Stats) => s.thisMonth,
    color: 'from-violet-500/20 to-violet-600/5',
    border: 'border-violet-500/20',
    num: 'text-violet-400',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
  },
  {
    key: 'won',
    label: 'Closed Won',
    sub: (s: Stats) => `${s.total > 0 ? Math.round((s.won / s.total) * 100) : 0}% conversion`,
    value: (s: Stats) => s.won,
    color: 'from-emerald-500/20 to-emerald-600/5',
    border: 'border-emerald-500/20',
    num: 'text-emerald-400',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
      </svg>
    ),
  },
  {
    key: 'active',
    label: 'In Sequence',
    sub: (s: Stats) => 'active follow-ups',
    value: (s: Stats) => s.activeFollowUps,
    color: 'from-amber-500/20 to-amber-600/5',
    border: 'border-amber-500/20',
    num: 'text-amber-400',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    ),
  },
];

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function Initials({ name }: { name: string }) {
  const parts = name.trim().split(' ');
  const initials = parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase();
  return (
    <div className="w-9 h-9 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0">
      <span className="text-xs font-bold text-zinc-300">{initials}</span>
    </div>
  );
}

export default function PortalDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentLeads, setRecentLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    Promise.all([
      fetch('/api/portal/stats').then(r => r.json()),
      fetch('/api/portal/leads?limit=6').then(r => r.json()),
    ]).then(([s, l]) => {
      setStats(s as Stats);
      setRecentLeads((l as { docs: Lead[] }).docs ?? []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="p-8 flex items-center justify-center min-h-screen">
      <div className="flex flex-col items-center gap-4">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-zinc-500 text-sm">Loading dashboard...</p>
      </div>
    </div>
  );

  const breakdown = stats?.breakdown ?? {};
  const total = stats?.total ?? 0;

  return (
    <div
      className="p-6 md:p-8 max-w-6xl mx-auto"
      style={{ opacity: mounted ? 1 : 0, transition: 'opacity 0.3s ease' }}
    >
      {/* Header */}
      <div className="mb-8 flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-zinc-600 uppercase tracking-widest mb-1">Overview</p>
          <h1 className="text-2xl font-bold text-white">{stats?.tenantName ?? 'Dashboard'}</h1>
        </div>
        <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-medium text-zinc-400">Live</span>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
        {STAT_CARDS.map((card, i) => (
          <div
            key={card.key}
            className={`relative overflow-hidden rounded-2xl border ${card.border} bg-gradient-to-br ${card.color} p-5`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            {/* Icon */}
            <div className={`mb-3 ${card.num} opacity-70`}>{card.icon}</div>
            {/* Number */}
            <p className={`text-4xl font-black tracking-tight ${card.num}`}>
              {card.value(stats!)}
            </p>
            {/* Label */}
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mt-1">{card.label}</p>
            <p className="text-xs text-zinc-600 mt-0.5">{card.sub(stats!)}</p>
          </div>
        ))}
      </div>

      {/* Pipeline + recent leads */}
      <div className="grid lg:grid-cols-5 gap-4">

        {/* Pipeline funnel */}
        <div className="lg:col-span-2 bg-zinc-900/60 border border-zinc-800/60 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-sm font-bold text-white">Pipeline</h2>
            <Link href="/portal/pipeline" className="text-xs font-semibold text-zinc-500 hover:text-blue-400 transition-colors">
              Kanban →
            </Link>
          </div>
          <div className="space-y-3">
            {Object.keys(STATUS_CFG).map((status) => {
              const count = breakdown[status] ?? 0;
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              const cfg = STATUS_CFG[status]!;
              if (count === 0 && status !== 'new') return null;
              return (
                <div key={status}>
                  <div className="flex justify-between items-center mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                      <span className="text-xs font-medium text-zinc-400 capitalize">{status}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold ${cfg.label}`}>{count}</span>
                      <span className="text-xs text-zinc-600">{pct}%</span>
                    </div>
                  </div>
                  <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${cfg.bar} rounded-full transition-all duration-700`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent leads */}
        <div className="lg:col-span-3 bg-zinc-900/60 border border-zinc-800/60 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-sm font-bold text-white">Recent Leads</h2>
            <Link href="/portal/leads" className="text-xs font-semibold text-zinc-500 hover:text-blue-400 transition-colors">
              View all →
            </Link>
          </div>
          <div className="space-y-1">
            {recentLeads.length === 0 && (
              <div className="py-10 text-center">
                <p className="text-sm text-zinc-600">No leads yet.</p>
                <p className="text-xs text-zinc-700 mt-1">They&apos;ll show up here as they come in.</p>
              </div>
            )}
            {recentLeads.map((lead) => {
              const cfg = STATUS_CFG[lead.status] ?? STATUS_CFG.new!;
              return (
                <Link
                  key={lead.id}
                  href={`/portal/leads/${lead.id}`}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-zinc-800/50 transition-all group"
                >
                  <Initials name={lead.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-zinc-200 truncate group-hover:text-white transition-colors">
                      {lead.name}
                    </p>
                    <p className="text-xs text-zinc-600 truncate">{lead.phone ?? lead.email ?? '—'}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                      <span className={`text-xs font-medium ${cfg.label} capitalize`}>{lead.status}</span>
                    </div>
                    <span className="text-xs text-zinc-700">{timeAgo(lead.createdAt)}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        {[
          { href: '/portal/pipeline', label: 'Open Pipeline', sub: 'Drag & drop', icon: '⬢' },
          { href: '/portal/appointments', label: 'Appointments', sub: 'Upcoming bookings', icon: '◷' },
          { href: '/portal/follow-ups', label: 'Follow-ups', sub: 'Active sequences', icon: '↺' },
        ].map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="flex items-center gap-3 p-4 rounded-2xl bg-zinc-900/40 border border-zinc-800/60 hover:border-zinc-700 hover:bg-zinc-900/80 transition-all group"
          >
            <span className="text-xl text-zinc-500 group-hover:text-blue-400 transition-colors">{action.icon}</span>
            <div>
              <p className="text-sm font-semibold text-zinc-300 group-hover:text-white transition-colors">{action.label}</p>
              <p className="text-xs text-zinc-600">{action.sub}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
