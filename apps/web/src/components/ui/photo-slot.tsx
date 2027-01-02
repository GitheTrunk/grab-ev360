import { Camera, CircleAlert, LoaderCircle } from '@/assets/icons';
import { useId } from 'react';
import { cn } from '@/lib/utils';

export type PhotoState = 'empty' | 'uploading' | 'uploaded' | 'error';
const ICON = { empty: Camera, uploading: LoaderCircle, error: CircleAlert } as const;

/** Figma "Photo slot": one vehicle photo. Tap it to choose or replace the picture. */
export function PhotoSlot({ label, state = 'empty', src, accept = 'image/jpeg,image/png', onFile, className }: { label: string; state?: PhotoState; src?: string; accept?: string; onFile?: (file: File) => void; className?: string }) {
  const id = useId();
  const Icon = state === 'uploaded' ? null : ICON[state];
  return (
    <label data-slot="photo-slot" htmlFor={id} className={cn('flex w-full cursor-pointer flex-col gap-2', !onFile && 'cursor-default', className)}>
      {Icon ? (
        <span className={cn('grid h-28 place-items-center rounded-button has-[+input:focus-visible]:outline-2', { empty: 'bg-surface text-primary-text outline outline-dashed -outline-offset-1 outline-border-strong', uploading: 'bg-disabled text-text-2 inset-ring inset-ring-border-strong', error: 'bg-error-soft text-error inset-ring inset-ring-error' }[state as keyof typeof ICON])}>
          <Icon aria-hidden className={cn('size-6', state === 'uploading' && 'motion-safe:animate-spin')} />
        </span>
      ) : <img src={src} alt="" className="h-28 w-full rounded-button object-cover" />}
      <input id={id} type="file" accept={accept} disabled={!onFile || state === 'uploading'} className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) onFile?.(file); event.target.value = ''; }} />
      <span className={cn('type-caption-medium', state === 'error' && 'text-error-text')}>{label}</span>
    </label>
  );
}
