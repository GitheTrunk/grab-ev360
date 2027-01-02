import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

/** Figma "Referral card": the driver's own code and the reward for both drivers. */
export function ReferralCard({ code, text }: { code: string; text: string }) {
  const t = useT();
  return (
    <section data-slot="referral-card" className="flex flex-col items-center gap-2 rounded-card bg-mint p-5 text-center">
      <h2 className="type-body">{t('Your code')}</h2>
      <p className={cn(code.length > 12 ? 'type-h1' : 'type-figure', 'text-forest')}>{code}</p>
      <p className="type-body">{text}</p>
    </section>
  );
}
