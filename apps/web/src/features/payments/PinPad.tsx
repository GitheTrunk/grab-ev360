import { Delete } from '@/assets/icons';
import { useState } from 'react';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const LENGTH = 6;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

/**
 * Takes the PIN on our own keypad, or from a keyboard. The digits never show and are cleared after every try.
 * The API decides if a PIN is right; this only collects it.
 */
export function PinPad({ label, busy, onSubmit }: { label: string; busy?: boolean; onSubmit: (pin: string) => void }) {
  const t = useT();
  const [pin, setPin] = useState('');
  const press = (key: string) => {
    if (busy) return;
    if (key === 'back') setPin(pin.slice(0, -1));
    else if (pin.length < LENGTH) setPin(pin + key);
  };
  const send = () => {
    if (pin.length < LENGTH || busy) return;
    setPin('');
    onSubmit(pin);
  };
  return (
    <div className="flex flex-col gap-4" onKeyDown={(event) => {
      if (/^[0-9]$/.test(event.key)) press(event.key);
      else if (event.key === 'Backspace') press('back');
    }}>
      <p className="text-center type-body-strong">{t('Enter your {n}-digit PIN', { n: LENGTH })}</p>
      <div role="status" aria-label={t('{n} of {total} digits entered', { n: pin.length, total: LENGTH })} className="flex justify-center gap-4">
        {Array.from({ length: LENGTH }, (_, i) => <span key={i} className={cn('size-4 rounded-full border-2', i < pin.length ? 'border-primary-text bg-primary-text' : 'border-border-strong')} />)}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((key) => key === ''
          ? <span key="gap" />
          : <button key={key} type="button" disabled={busy} aria-label={key === 'back' ? t('Delete the last digit') : undefined} onClick={() => press(key)} className="grid min-h-14 place-items-center rounded-button bg-bubble type-h2 hover:bg-border">{key === 'back' ? <Delete aria-hidden className="size-6" /> : key}</button>)}
      </div>
      <Button block busy={busy} disabled={pin.length < LENGTH} onClick={send}>{label}</Button>
    </div>
  );
}
