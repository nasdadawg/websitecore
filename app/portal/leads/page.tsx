'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

interface Lead {
  id: string; name: string; phone?: string; email?: string; message?: string;
  status: string; priority?: string; intentScore?: number; createdAt: string;
  vapiCallId?: string;
}

const STATUSES = ['', 'new', 'contacted', 'qualified', 'won', 'lost', 'spam'];

const STATUS_COLORS: Record<string, string> = {
  new: 'bg-blue-50 text-blue-700 ring-blue-200',
  contacted: 'bg-yellow-50 text-yellow-700 ring-yellow-200',
  qualified: 'bg-purple-50 text-purple-700 ring-purple-200',
  won: 'bg-green-50 text-green-700 ring-green-200',
  lost: 'bg-gray-50 text-gray-500 ring-gray-200',
  spam: 'bg-red-50 text-red-600 ring-red-200',
};

const PRIORITY_DOT: Record<string, string> = {
  vip: 'bg-purple-500', high: 'bg-red-500', normal: 'bg-blue-400', low: 'bg-gray-300',
};

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page) });
    if (status) qs.set('status', status);
    if (search) qs.set('search', search);
    fetch(`/api/portal/leads?${qs}`)
      .then(r => r.json())
      .then((d: { docs: Lead[]; totalDocs: number; totalPages: number }) => {
        setLeads(d.docs ?? []);
        setTotal(d.totalDocs ?? 0);
        setTotalPages(d.totalPages ?? 1);
        setLoading(false);
      }).catch(() => setLoading(false));
  }, [page, status, search]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">CRM</p>
          <h1 className="text-2xl font-bold text-gray-900 mt-0.5">Leads <span className="text-gray-400 font-normal text-lg">({total})</span></h1>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <input
          type="text" value={search} placeholder="Search name, phone, email…"
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-56"
        />
        <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
          {STATUSES.map(s => (
            <button key={s} onClick={() => { setStatus(s); setPage(1); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${status === s ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
              {s || 'All'}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : leads.length === 0 ? (
          <div className="text-center py-16 text-sm text-gray-400">No leads found</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide">Lead</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide hidden md:table-cell">Contact</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide hidden lg:table-cell">Score</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide hidden lg:table-cell">Received</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {leads.map(lead => (
                <tr key={lead.id} className="hover:bg-gray-50 transition group">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-2 h-2 rounded-full shrink-0 ${PRIORITY_DOT[lead.priority ?? 'normal'] ?? 'bg-gray-300'}`} />
                      <div>
                        <p className="font-semibold text-gray-900">{lead.name}</p>
                        {lead.message && <p className="text-xs text-gray-400 truncate max-w-xs">{lead.message}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 hidden md:table-cell">
                    <p className="text-gray-600">{lead.phone ?? '—'}</p>
                    <p className="text-xs text-gray-400">{lead.email ?? ''}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`inline-flex text-xs font-semibold px-2.5 py-1 rounded-full ring-1 ${STATUS_COLORS[lead.status] ?? 'bg-gray-50 text-gray-500 ring-gray-200'}`}>
                      {lead.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 hidden lg:table-cell">
                    {lead.intentScore != null ? (
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${lead.intentScore >= 70 ? 'bg-green-500' : lead.intentScore >= 40 ? 'bg-yellow-400' : 'bg-gray-300'}`}
                            style={{ width: `${lead.intentScore}%` }} />
                        </div>
                        <span className="text-xs text-gray-500">{lead.intentScore}</span>
                      </div>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-gray-400 hidden lg:table-cell">{fmt(lead.createdAt)}</td>
                  <td className="px-4 py-3.5">
                    <Link href={`/portal/leads/${lead.id}`}
                      className="text-xs font-semibold text-blue-600 opacity-0 group-hover:opacity-100 transition hover:text-blue-700">
                      View →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-400">Page {page} of {totalPages}</p>
          <div className="flex gap-2">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg disabled:opacity-40 hover:bg-gray-50">← Prev</button>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg disabled:opacity-40 hover:bg-gray-50">Next →</button>
          </div>
        </div>
      )}
    </div>
  );
}
