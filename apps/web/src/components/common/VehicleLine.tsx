import type { VType } from '@ev360/contracts';
import type { ReactNode } from 'react';
import { art } from '@/assets';

/** A small picture with a name. The picture shows the type of vehicle. */
export function VehicleLine({ type, ev = true, name, detail, aside }: { type: VType; ev?: boolean; name: string; detail?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <img src={(ev ? art.ev : art.old)[type]} alt="" loading="lazy" className="h-14 w-18 shrink-0 rounded-field bg-mint object-cover" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5"><p className="type-h3">{name}</p>{detail && <p className="type-body text-text-2">{detail}</p>}</div>
      {aside}
    </div>
  );
}
