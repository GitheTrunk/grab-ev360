import type { DealerRole } from '@/api';
import { useT } from '@/app/providers/Language';
import { Field, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/field';

export const roleLabel: Record<DealerRole, string> = {
  viewer: 'Viewer',
  inspector: 'Inspector',
  manager: 'Dealer manager',
};

export const dealerRoles: DealerRole[] = ['viewer', 'inspector', 'manager'];

export const permissions: Record<DealerRole, string> = {
  viewer: 'Can look at requests, bookings and EVs.',
  inspector: 'Can look, check vehicles and add photos.',
  manager: 'Can change everything: EVs, offers, plans, times and payments.',
};

export function DealerRoleField({ value, onChange }: { value: DealerRole; onChange: (role: DealerRole) => void }) {
  const t = useT();
  return (
    <Field label={t('Dealer role')} help={t(permissions[value])}>
      {(control) => (
        <Select value={value} onValueChange={(next) => onChange(next as DealerRole)}>
          <SelectTrigger {...control}><SelectValue /></SelectTrigger>
          <SelectContent>{dealerRoles.map((role) => <SelectItem key={role} value={role}>{t(roleLabel[role])}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </Field>
  );
}
