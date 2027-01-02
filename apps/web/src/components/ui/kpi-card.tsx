import type { ReactNode } from 'react';

/** Figma "KPI card": one number on a dealer or staff page. */
export function KpiCard({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div data-slot="kpi-card" className="flex flex-col gap-1 rounded-button bg-surface p-4 border border-border">
      <p className="type-body text-text-2">{label}</p>
      <p className="type-figure">{value}</p>
      {note && <p className="type-caption text-text-2">{note}</p>}
    </div>
  );
}
