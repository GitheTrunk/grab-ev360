import { art } from '@/assets';
import { cn } from '@/lib/utils';

/** The wide logo. In dark mode the letters "EV360" are white. */
export function Logo({ className }: { className?: string }) {
  return (
    <>
      <img src={art.logo} alt="Grab EV360" className={cn('dark:hidden', className)} />
      <img src={art.logoDark} alt="Grab EV360" className={cn('hidden dark:block', className)} />
    </>
  );
}
