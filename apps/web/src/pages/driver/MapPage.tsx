import { lazy, Suspense } from 'react';
import { useT } from '@/app/providers/Language';
import { LoadState } from '@/components/ui/LoadState';
import { DriverPage, type DriverPageProps } from '@/layouts/DriverPage';

// The map is only loaded when a driver opens it.
const ChargeMap = lazy(() => import('@/features/map/ChargeMap'));

export function MapPage({ v, back }: DriverPageProps) {
  const t = useT();
  return (
    <DriverPage title={t('Charging map')} back={back} error={null}>
      <Suspense fallback={<LoadState error={null} retry={() => {}} />}><ChargeMap type={v.accepted?.type ?? v.driver.type} /></Suspense>
    </DriverPage>
  );
}
