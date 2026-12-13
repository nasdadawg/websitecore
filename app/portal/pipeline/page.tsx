'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';

type Lead = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  status: string;
  dealValue?: number;
  source?: string;
  createdAt: string;
};

const COLUMNS = [
  { key: 'new',       label: 'New',       color: 'bg-blue-500' },
  { key: 'qualified', label: 'Qualified',  color: 'bg-indigo-500' },
  { key: 'contacted', label: 'Contacted',  color: 'bg-amber-500' },
  { key: 'won',       label: 'Won',        color: 'bg-green-500' },
  { key: 'lost',      label: 'Lost',       color: 'bg-red-400' },
];

export default function PipelinePage() {
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState<string | null>(null);
  const dragOverCol = useRef<string | null>(null);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/cms-api/leads?limit=200&depth=0', { credentials: 'include' });
      const data = await r.json() as { docs: Lead[] };
      setLeads(data.docs ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  const updateStatus = async (leadId: string, newStatus: string) => {
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus } : l));
    await fetch(`/cms-api/leads/${leadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status: newStatus }),
    });
  };

  const handleDragStart = (e: React.DragEvent, leadId: string) => {
    setDragging(leadId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    dragOverCol.current = colKey;
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    if (dragging && dragging !== colKey) {
      await updateStatus(dragging, colKey);
    }
    setDragging(null);
    dragOverCol.current = null;
  };

  const byStatus = (key: string) => leads.filter(l => l.status === key);
  const totalValue = (key: string) => byStatus(key).reduce((s, l) => s + (l.dealValue ?? 0), 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-400 text-sm">
        Loading pipeline…
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pipeline</h1>
          <p className="text-sm text-slate-500">{leads.length} leads · drag cards to change stage</p>
        </div>
        <button
          onClick={() => router.push('/portal')}
          className="text-sm text-slate-500 hover:text-slate-800"
        >
          ← Dashboard
        </button>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {COLUMNS.map(col => (
          <div
            key={col.key}
            className="flex-1 min-w-[220px] max-w-[280px]"
            onDragOver={e => handleDragOver(e, col.key)}
            onDrop={e => handleDrop(e, col.key)}
          >
            {/* Column header */}
            <div className="flex items-center gap-2 mb-3">
              <span className={`w-2.5 h-2.5 rounded-full ${col.color}`} />
              <span className="text-sm font-semibold text-slate-700">{col.label}</span>
              <span className="ml-auto text-xs text-slate-400 tabular-nums">
                {byStatus(col.key).length}
              </span>
            </div>
            {totalValue(col.key) > 0 && (
              <div className="text-xs text-slate-400 mb-2 tabular-nums">
                ${totalValue(col.key).toLocaleString()}
              </div>
            )}

            {/* Cards */}
            <div className="space-y-2 min-h-[120px]">
              {byStatus(col.key).map(lead => (
                <div
                  key={lead.id}
                  draggable
                  onDragStart={e => handleDragStart(e, lead.id)}
                  onClick={() => router.push(`/portal/leads/${lead.id}`)}
                  className={`bg-white rounded-lg border border-slate-200 p-3.5 cursor-grab active:cursor-grabbing hover:border-slate-300 hover:shadow-sm transition-all select-none ${dragging === lead.id ? 'opacity-40' : ''}`}
                >
                  <p className="text-sm font-medium text-slate-800 mb-0.5 truncate">{lead.name}</p>
                  <p className="text-xs text-slate-400 truncate">{lead.phone}</p>
                  {lead.dealValue && lead.dealValue > 0 && (
                    <p className="text-xs font-semibold text-green-600 mt-1">
                      ${lead.dealValue.toLocaleString()}
                    </p>
                  )}
                  {lead.source && (
                    <span className="inline-block mt-1 text-[10px] uppercase tracking-wide text-slate-400">
                      {lead.source}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
