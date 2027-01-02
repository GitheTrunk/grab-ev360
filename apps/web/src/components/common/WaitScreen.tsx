import { LoaderCircle } from '@/assets/icons';
import { Card } from '@/components/ui/card';
import { CheckList, type Check } from './CheckList';

export function WaitScreen({ title, text, checks }: { title: string; text: string; checks?: Check[] }) {
  return (
    <section role="status" className="flex flex-col items-center gap-4 py-16 text-center">
      <LoaderCircle aria-hidden className="size-9 text-primary-text motion-safe:animate-spin" />
      <div className="flex flex-col gap-2"><h2 className="type-h1">{title}</h2><p className="type-body-large text-text-2">{text}</p></div>
      {checks && <Card className="w-full text-left"><CheckList items={checks} /></Card>}
    </section>
  );
}
