import { Coins } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import type { ReactNode } from 'react';

/** Figma "GrabCoins card": the balance and what it is worth. */
export function GrabCoinsCard({ balance, worth }: { balance: number; worth?: ReactNode }) {
  const t = useT();
  return (
    <section data-slot="grabcoins-card" className="flex flex-col gap-1 rounded-card bg-linear-to-b from-header to-header-2 p-5 text-surface">
      <h2 className="type-body-medium flex items-center gap-2"><Coins aria-hidden className="size-5" />{t('GrabCoins')}</h2>
      <p className="type-display">{balance.toLocaleString('en-US')}</p>
      {worth && <p className="type-body">{worth}</p>}
    </section>
  );
}
