import { useT } from '@/app/providers/Language';
import { OptionCard, OptionGroup } from './option-card';

export type Preference = 'monthly' | 'full';

/** Figma "Payment preference". */
export function PaymentPreference({ value, onChange }: { value: Preference; onChange: (next: Preference) => void }) {
  const t = useT();
  return (
    <OptionGroup aria-label={t('How do you want to pay?')} value={value} onValueChange={(next) => onChange(next as Preference)}>
      <OptionCard value="monthly" title={t('Monthly payments')} detail={t('Spread the cost with the dealer')} />
      <OptionCard value="full" title={t('Pay in full')} detail={t('Pay the balance at handover')} />
    </OptionGroup>
  );
}
