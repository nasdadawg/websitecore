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
  { key: 'new',       label: 'New',       color: 'bg-blue-500',    ring: 'ring-blue-500/30',    text: 'text-blue-400',    header: 'border-blue-500/40' },
  { key: 'qualified', label: 'Qualified',  color: 'bg-violet-500',  ring: 'ring-violet-500/30',  text: 'text-violet-400',  header: 'border-violet-500/40' },
  { key: 'contacted', label: 'Contacted',  color: 'bg-amber-500',   ring: 'ring-amber-500/30',   text: 'text-amber-400',   header: 'border-amber-500/40' },
  { key: 'won',       label: 'Won',        color: 'bg-emerald-500', ring: 'ring-emerald-500/30', text: 'text-emerald-400', header: 'border-emerald-500/40' },
  { key: 'lost',      label: 'Lost',       color: 'bg-zinc-500',    ring: 'ring-zinc-500/30',    text: 'text-zinc-500',    header: 'border-zinc-700' },
];

function Initials({ name }: { name: string }) {
  const parts = name.trim().split(' ');
  const initials = parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase();
  return (
    <div className="w-7 h-7 rounded-full bg-zinc-700 flex items-center justify-center shrink-0">
      <span className="text-[10px] font-bold text-zinc-300">{initials}</span>
    </div>
  );
}

export default function PipelinePage() {
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const dragRef = useRef<string | null>(null);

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
    dragRef.current = leadId;
    setDragging(leadId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    setDragOverCol(colKey);
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    const id = dragRef.current;
    if (id) await updateStatus(id, colKey);
    setDragging(null);
    setDragOverCol(null);
    dragRef.current = null;
  };

  const handleDragEnd = () => {
    setDragging(null);
    setDragOverCol(null);
  };

  const byStatus = (key: string) => leads.filter(l => l.status === key);
  const totalValue = (key: string) => byStatus(key).reduce((s, l) => s + (l.dealValue ?? 0), 0);
  const totalPipeline = leads.reduce((s, l) => s + (l.dealValue ?? 0), 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-zinc-500 text-sm">Loading pipeline...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 h-screen flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 shrink-0">
        <div>
          <p className="text-xs font-semibold text-zinc-600 uppercase tracking-widest mb-1">Pipeline</p>
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold text-white">Lead Board</h1>
            {totalPipeline > 0 && (
              <span className="text-sm font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-3 py-1">
                ${totalPipeline.toLocaleString()} pipeline
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-600 mt-1">{leads.length} leads · drag cards to change stage</p>
        </div>
        <button
          onClick={() => router.push('/portal')}
          className="text-sm font-medium text-zinc-600 hover:text-zinc-300 transition-colors flex items-center gap-1"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
          </svg>
          Dashboard
        </button>
      </div>

      {/* Kanban board */}
      <div className="flex gap-3 overflow-x-auto pb-4 flex-1 min-h-0">
        {COLUMNS.map(col => {
          const colLeads = byStatus(col.key);
          const colValue = totalValue(col.key);
          const isOver = dragOverCol === col.key;
          return (
            <div
              key={col.key}
              className="flex-1 min-w-[220px] max-w-[260px] flex flex-col"
              onDragOver={e => handleDragOver(e, col.key)}
              onDrop={e => handleDrop(e, col.key)}
              onDragLeave={() => setDragOverCol(null)}
            >
              {/* Column header */}
              <div className={`flex items-center gap-2 mb-3 pb-3 border-b ${col.header}`}>
                <span className={`w-2.5 h-2.5 rounded-full ${col.color}`} />
                <span className={`text-sm font-bold ${col.text}`}>{col.label}</span>
                <span className="ml-auto text-xs font-bold text-zinc-500 tabular-nums bg-zinc-800 px-2 py-0.5 rounded-full">
                  {colLeads.length}
                </span>
              </div>
              {colValue > 0 && (
                <p className="text-xs font-semibold text-emerald-500 mb-2 tabular-nums">
                  ${colValue.toLocaleString()}
                </p>
              )}

              {/* Drop zone */}
              <div
                className={`flex-1 space-y-2 min-h-[120px] rounded-xl transition-all duration-150 p-1 ${
                  isOver ? 'bg-zinc-800/50 ring-1 ring-inset ring-zinc-700' : ''
                }`}
              >
                {colLeads.length === 0 && !isOver && (
                  <div className="flex items-center justify-center h-20 rounded-lg border border-dashed border-zinc-800">
                    <p className="text-xs text-zinc-700">Drop here</p>
                  </div>
                )}
                {colLeads.map(lead => (
                  <div
                    key={lead.id}
                    draggable
                    onDragStart={e => handleDragStart(e, lead.id)}
                    onDragEnd={handleDragEnd}
                    onClick={() => router.push(`/portal/leads/${lead.id}`)}
                    className={`bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 cursor-grab active:cursor-grabbing hover:border-zinc-700 hover:bg-zinc-800/80 transition-all select-none ${
                      dragging === lead.id ? 'opacity-30 scale-95' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <Initials name={lead.name} />
                      <p className="text-sm font-semibold text-zinc-200 truncate">{lead.name}</p>
                    </div>
                    <p className="text-xs text-zinc-600 truncate mb-2">{lead.phone}</p>
                    {lead.dealValue && lead.dealValue > 0 && (
                      <span className="inline-flex items-center text-xs font-bold text-emerald-400 bg-emerald-500/10 rounded-md px-1.5 py-0.5">
                        ${lead.dealValue.toLocaleString()}
                      </span>
                    )}
                    {lead.source && (
                      <span className="ml-1 inline-flex items-center text-[10px] uppercase tracking-wider text-zinc-600">
                        {lead.source}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
