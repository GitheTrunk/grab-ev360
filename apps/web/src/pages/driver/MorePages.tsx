// Pages that are open at every step: help, inviting a driver and the free trial.
import { useState } from 'react';
import { REFERRAL_COINS, TRIAL_DAYS } from '@ev360/shared';
import { api, dateTime, type TrialView } from '@/api';
import { useT } from '@/app/providers/Language';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { OptionCard, OptionGroup } from '@/components/ui/option-card';
import { alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { LoadState } from '@/components/ui/LoadState';
import { MapPin, Sparkles } from '@/assets/icons';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { DoneScreen } from '@/components/common/DoneScreen';
import { HelpArticle, HelpCenter } from '@/features/help/HelpCenter';
import { AnswerView, Questions, useAnswers } from '@/features/help/Questions';
import { guideOf } from '@ev360/shared/assistant';
import { GuideArticle, GuideList } from '@/features/help/Guides';
import { TOPICS } from '@/features/help/topics';
import { InviteCard } from '@/features/referrals/InviteCard';
import { TrialCard } from '@/features/trials/TrialCard';
import { BringList, TimeSlots } from '@/features/visits/VisitPicker';
import { useAction } from '@/hooks/useAction';
import { useLive } from '@/hooks/useLive';
import { DriverPage, type DriverPageProps } from '@/layouts/DriverPage';

export function HelpPage({ back, go, v }: DriverPageProps) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const answers = useAnswers(v);
  const topic = TOPICS.find((x) => x.id === open);
  const answer = answers.find((x) => 'ask-' + x.id === open);
  const guide = open?.startsWith('guide-') ? guideOf(open.slice(6)) : null;
  const show = (id: string) => { setOpen(id); window.scrollTo(0, 0); };
  const phone = v.flow.request?.place?.phone;
  return (
    <DriverPage title={t('Help')} back={topic || answer || guide ? () => setOpen(null) : back} error={null}>
      {guide ? <GuideArticle guide={guide} onMap={() => go('map')} /> : topic ? <HelpArticle topic={topic} /> : answer ? <AnswerView answer={answer} onGo={(page) => go(page)} /> : <><LinkList><LinkRow icon={Sparkles} title={t('Ask the EV Assistant')} detail={t('In English or Khmer')} onClick={() => go('assistant')} /><LinkRow icon={MapPin} title={t('Charging map')} detail={t('Find public charging stations near you')} onClick={() => go('map')} /></LinkList><Questions answers={answers} onOpen={(id) => show('ask-' + id)} /><GuideList onOpen={(id) => show('guide-' + id)} /><HelpCenter onOpen={show} contact={phone ? { phone, hours: v.flow.request!.place!.name } : undefined} /></>}
    </DriverPage>
  );
}

export function InvitePage({ v, back }: DriverPageProps) {
  const t = useT();
  const live = useLive(api.trials, 0);
  const action = useAction();
  const [code, setCode] = useState('');
  const data = live.data;
  async function share() {
    const text = t('Trade in your vehicle for an EV with EV360. My code is {code}.', { code: data!.referralCode });
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); alert.success(t('Copied')); }
    } catch { /* The driver closed the share window. */ }
  }
  return (
    <DriverPage title={t('Invite a driver')} back={back} error={null} actions={data && <Button onClick={() => void share()}>{t('Share your code')}</Button>}>
      {!data ? <LoadState error={live.error} retry={live.refresh} /> : (
        <>
          <InviteCard code={data.referralCode} coins={REFERRAL_COINS} friends={[]} />
          {data.rewards > 0 && <Notice tone="info">{t('{n} drivers you invited have their EV. You get {coins} coins.', { n: data.rewards, coins: (data.rewards * REFERRAL_COINS).toLocaleString('en-US') })}</Notice>}
          {data.referred ? <Notice tone="info">{t('Referral code applied.')}</Notice> : v.driver.stage !== 'completed' && (
            <Card>
              <CardTitle>{t('Did a driver invite you?')}</CardTitle>
              <form className="flex flex-col gap-3" onSubmit={async (event) => { event.preventDefault(); const next = await action.run(() => api.refer(code.trim())); if (next) { live.setData(next); alert.success('The code is added'); } }}>
                <Field label={t('Code from another driver')}>{(control) => <Input {...control} required maxLength={32} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
                <Button block variant="secondary" type="submit" busy={action.busy} disabled={!code.trim()}>{t('Add this code')}</Button>
              </form>
            </Card>
          )}
        </>
      )}
    </DriverPage>
  );
}

/** The next four mornings, at nine in Cambodia. Not on Sunday, because the dealers are closed. */
const mornings = () => Array.from({ length: 5 }, (_, i) => new Date(Date.now() + 7 * 3600_000 + (i + 1) * 86_400_000))
  .filter((date) => date.getUTCDay() !== 0).slice(0, 4)
  .map((date) => { const day = date.toISOString().slice(0, 10); return { id: day, at: new Date(`${day}T09:00:00+07:00`).toISOString() }; });

/** Every trial the driver booked, whatever EV it is for. */
function Booked({ data, v }: { data: TrialView; v: DriverPageProps['v'] }) {
  const t = useT();
  if (!data.bookings.length) return null;
  return (
    <>
      <DoneScreen title={t('Your free trial is booked.')} text={t('You pay for charging or battery swaps. You keep your own vehicle during the trial.')} />
      {data.bookings.map((b) => {
        const unit = data.units.find((u) => u.id === b.unitId);
        return <TrialCard key={b.id} type={v.evs.find((e) => e.id === unit?.evId)?.type ?? v.driver.type} model={unit?.model ?? 'EV'} start={b.start} end={b.end} place={unit?.dealer ?? ''} />;
      })}
      <BringList kind="trial" />
    </>
  );
}

function TrialForm({ data, ev, onDone }: { data: TrialView; ev: NonNullable<DriverPageProps['ev']>; onDone: (next: TrialView) => void }) {
  const t = useT();
  const action = useAction();
  const [slots] = useState(mornings);
  const [slot, setSlot] = useState(slots[0].id);
  const units = data.units.filter((x) => x.evId === ev.id);
  const unit = units[0];
  if (!unit) return <Notice>{t('No vehicles are available for a test drive yet.')}</Notice>;
  const start = slots.find((s) => s.id === slot)!.at;
  const cancelled = data.cancelled.find((b) => units.some((u) => u.id === b.unitId));
  const end = new Date(Date.parse(start) + TRIAL_DAYS * 86_400_000).toISOString();
  return (
    <>
      {cancelled && <Notice tone="warning">{t('The dealer cancelled your trial on {time}. You can book another day.', { time: dateTime(cancelled.start) })}</Notice>}
      <TrialCard type={ev.type} model={ev.model} start={start} end={end} place={unit.dealer} />
      <TimeSlots slots={slots} value={slot} onChange={setSlot} label={t('Start')} />
      <BringList kind="trial" />
      <Button block busy={action.busy} onClick={async () => { const next = await action.run(() => api.bookTrial(unit.id, start, end)); if (next) { onDone(next); window.scrollTo(0, 0); alert.success('Your trial is booked', 'Bring your ID card and your driving licence.'); } }}>{t('Book my free trial')}</Button>
    </>
  );
}

/** One trial at a time. The driver picks the EV here, or comes from the page of one EV. */
export function TrialPage({ v, ev, go, back }: DriverPageProps) {
  const t = useT();
  const live = useLive(api.trials, 0);
  const data = live.data;
  const choices = v.evs.filter((e) => data?.units.some((u) => u.evId === e.id) && (e.type === v.driver.type || e.id === ev?.id));
  const chosen = choices.find((e) => e.id === ev?.id) ?? choices[0];
  const late = v.driver.stage === 'accepted' || v.driver.stage === 'handover';
  return (
    <DriverPage title={t('Free trial')} back={back} error={null}>
      {!data ? <LoadState error={live.error} retry={live.refresh} /> : data.bookings.length ? <Booked data={data} v={v} />
        : late ? <Notice>{t('You already chose your EV. The dealer shows you how to drive it when you collect it.')}</Notice>
        : !chosen ? <Notice>{t('No vehicles are available for a test drive yet.')}</Notice> : (
          <>
            {choices.length > 1 && <OptionGroup aria-label={t('Which EV do you want to try?')} value={chosen.id} onValueChange={(id) => go('trial', { ev: id })}>{choices.map((e) => <OptionCard key={e.id} value={e.id} title={e.model} detail={t('{km} km on one battery', { km: e.range_km })} />)}</OptionGroup>}
            <TrialForm key={chosen.id} data={data} ev={chosen} onDone={live.setData} />
          </>
        )}
    </DriverPage>
  );
}
