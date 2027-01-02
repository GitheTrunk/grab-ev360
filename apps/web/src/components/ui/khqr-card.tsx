import type { ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

/** The sample code of the Figma card. It holds no payment data, so a bank app cannot pay it. */
const SAMPLE = 'M0 0h28v4h-28zM40 0h24v4h-24zM72 0h28v4h-28zM0 4h4v4h-4zM24 4h4v4h-4zM32 4h12v4h-12zM52 4h12v4h-12zM72 4h4v4h-4zM96 4h4v4h-4zM0 8h4v4h-4zM8 8h12v4h-12zM24 8h4v4h-4zM40 8h12v4h-12zM60 8h4v4h-4zM72 8h4v4h-4zM80 8h12v4h-12zM96 8h4v4h-4zM0 12h4v4h-4zM8 12h12v4h-12zM24 12h4v4h-4zM36 12h8v4h-8zM64 12h4v4h-4zM72 12h4v4h-4zM80 12h12v4h-12zM96 12h4v4h-4zM0 16h4v4h-4zM8 16h12v4h-12zM24 16h4v4h-4zM32 16h8v4h-8zM48 16h8v4h-8zM60 16h8v4h-8zM72 16h4v4h-4zM80 16h12v4h-12zM96 16h4v4h-4zM0 20h4v4h-4zM24 20h4v4h-4zM44 20h4v4h-4zM52 20h8v4h-8zM72 20h4v4h-4zM96 20h4v4h-4zM0 24h28v4h-28zM32 24h4v4h-4zM40 24h4v4h-4zM48 24h4v4h-4zM56 24h4v4h-4zM64 24h4v4h-4zM72 24h28v4h-28zM36 28h4v4h-4zM48 28h4v4h-4zM64 28h4v4h-4zM0 32h4v4h-4zM8 32h4v4h-4zM16 32h4v4h-4zM24 32h4v4h-4zM36 32h8v4h-8zM48 32h4v4h-4zM56 32h12v4h-12zM80 32h4v4h-4zM92 32h4v4h-4zM4 36h20v4h-20zM40 36h4v4h-4zM60 36h8v4h-8zM76 36h4v4h-4zM84 36h8v4h-8zM4 40h12v4h-12zM24 40h8v4h-8zM36 40h4v4h-4zM44 40h4v4h-4zM52 40h4v4h-4zM96 40h4v4h-4zM0 44h8v4h-8zM12 44h4v4h-4zM28 44h16v4h-16zM48 44h4v4h-4zM56 44h4v4h-4zM68 44h8v4h-8zM80 44h8v4h-8zM0 48h28v4h-28zM36 48h4v4h-4zM48 48h12v4h-12zM72 48h8v4h-8zM88 48h4v4h-4zM96 48h4v4h-4zM4 52h16v4h-16zM28 52h4v4h-4zM44 52h16v4h-16zM80 52h12v4h-12zM0 56h4v4h-4zM8 56h4v4h-4zM24 56h8v4h-8zM40 56h20v4h-20zM72 56h8v4h-8zM84 56h16v4h-16zM4 60h8v4h-8zM16 60h4v4h-4zM28 60h12v4h-12zM48 60h8v4h-8zM60 60h8v4h-8zM84 60h4v4h-4zM0 64h4v4h-4zM8 64h20v4h-20zM36 64h4v4h-4zM44 64h4v4h-4zM56 64h28v4h-28zM32 68h8v4h-8zM44 68h4v4h-4zM52 68h16v4h-16zM80 68h4v4h-4zM92 68h8v4h-8zM0 72h28v4h-28zM64 72h4v4h-4zM72 72h4v4h-4zM80 72h8v4h-8zM0 76h4v4h-4zM24 76h4v4h-4zM36 76h12v4h-12zM52 76h4v4h-4zM64 76h4v4h-4zM80 76h16v4h-16zM0 80h4v4h-4zM8 80h12v4h-12zM24 80h4v4h-4zM32 80h8v4h-8zM48 80h4v4h-4zM60 80h28v4h-28zM96 80h4v4h-4zM0 84h4v4h-4zM8 84h12v4h-12zM24 84h4v4h-4zM40 84h20v4h-20zM64 84h4v4h-4zM72 84h4v4h-4zM80 84h8v4h-8zM0 88h4v4h-4zM8 88h12v4h-12zM24 88h4v4h-4zM32 88h4v4h-4zM44 88h8v4h-8zM64 88h24v4h-24zM96 88h4v4h-4zM0 92h4v4h-4zM24 92h4v4h-4zM36 92h8v4h-8zM48 92h8v4h-8zM68 92h4v4h-4zM80 92h4v4h-4zM88 92h12v4h-12zM0 96h28v4h-28zM32 96h4v4h-4zM44 96h8v4h-8zM56 96h8v4h-8zM68 96h4v4h-4zM76 96h12v4h-12zM96 96h4v4h-4z';

/**
 * Figma "KHQR card". The amount is inside the code and the code stops working after some minutes.
 * code is the picture the payment provider returns. Without one the card shows the sample and says so.
 * The card follows our own design, not the KHQR brand art.
 */
export function KhqrCard({ name, amount, reference, expired, code }: { name: string; amount: string; reference: string; expired?: boolean; code?: ReactNode }) {
  const t = useT();
  return (
    <section data-slot="khqr-card" aria-label="KHQR" className="w-70 max-w-full overflow-hidden rounded-card border border-border bg-surface">
      <p className={cn('type-h3 grid h-11 place-items-center text-surface', expired ? 'bg-text-2' : 'bg-header')}>KHQR</p>
      <div className="flex flex-col gap-0.5 px-6 pt-4 pb-3"><p className="type-body-medium">{name}</p><p className={cn('type-display', expired && 'text-text-2')}>{amount}</p></div>
      <div className="mb-px h-px bg-[repeating-linear-gradient(90deg,var(--color-border-strong)_0_4px,transparent_4px_8px)]" />
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        {code ?? <svg aria-hidden viewBox="0 0 100 100" className={cn('size-46', expired ? 'text-[#d1d5db]' : 'text-text')}><path d={SAMPLE} fill="currentColor" /></svg>}
        <p className="type-caption-medium px-4 break-all text-text-2">{reference}</p>
        {expired ? <p className="type-caption text-error-text">{t('This code has expired')}</p> : !code && <p className="type-caption text-text-2">{t('This code cannot be paid yet')}</p>}
      </div>
    </section>
  );
}
