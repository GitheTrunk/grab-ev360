import { Redirect } from 'expo-router';
import { DetailsForm } from '@/features/DetailsForm';
import { useDriver } from '@/services/DriverProvider';

export default function TradeIn() {
  const { view } = useDriver();
  return view.driver.stage === 'new' ? <DetailsForm /> : <Redirect href="/applications" />;
}
