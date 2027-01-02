import { Sparkles, Store } from '@/assets/icons';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Figma "Chat bubble": the assistant, the dealer, or the driver on the right. */
export function ChatBubble({ from, children }: { from: 'assistant' | 'driver' | 'dealer'; children: ReactNode }) {
  if (from === 'driver') return <div data-slot="chat-bubble" className="flex justify-end pl-14"><p className="type-body-medium min-w-0 rounded-card rounded-tr-sm bg-forest px-4 py-3 break-words text-surface">{children}</p></div>;
  const Icon = from === 'dealer' ? Store : Sparkles;
  return (
    <div data-slot="chat-bubble" className="flex gap-2">
      <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full', from === 'dealer' ? 'bg-mint text-forest' : 'bg-primary text-surface')}><Icon className="size-4.5" /></span>
      <p className="type-body min-w-0 flex-1 rounded-card rounded-tl-sm bg-bubble px-4 py-3 break-words whitespace-pre-line">{children}</p>
    </div>
  );
}
