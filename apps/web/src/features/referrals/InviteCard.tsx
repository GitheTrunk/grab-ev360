import { Coins, Repeat, Share2 } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { Card } from '@/components/ui/card';
import { CoinEntry } from '@/components/ui/coin-entry';
import { ReferralCard } from '@/components/ui/referral-card';
import { SectionHeader } from '@/components/ui/section-header';

/** Coins come from one place only: inviting a driver who completes a trade-in. */
export function InviteCard({ code, coins, friends }: { code: string; coins: number; friends: { name: string; done: boolean }[] }) {
  const t = useT();
  const reward = coins.toLocaleString('en-US');
  return (
    <div className="flex flex-col gap-4">
      <ReferralCard code={code} text={t('You both get {n} GrabCoins when your friend completes an EV trade-in.', { n: reward })} />
      <SectionHeader>{t('How it works')}</SectionHeader>
      <LinkList>
        <LinkRow icon={Share2} title={t('Share your code')} detail={t('With a driver you know')} />
        <LinkRow icon={Repeat} title={t('They trade in for an EV')} detail={t('They add your code in EV360')} />
        <LinkRow icon={Coins} title={t('You both get coins')} detail={t('After they receive the EV')} />
      </LinkList>
      {friends.length > 0 && (
        <>
          <SectionHeader>{t('Drivers you invited')}</SectionHeader>
          <Card className="gap-0 divide-y divide-border py-1">{friends.map((f) => <CoinEntry key={f.name} type={f.done ? 'earned' : 'waiting'} title={f.name} note={t(f.done ? 'Has the EV' : 'Trade-in sent')} amount={f.done ? '+' + reward : t('Waiting')} />)}</Card>
        </>
      )}
      <p className="type-caption text-text-2">{t('The amount of the reward is not approved yet.')}</p>
    </div>
  );
}
