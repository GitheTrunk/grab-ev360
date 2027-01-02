// The Figma page "1 Start here and Design System" in code: every component, every state, in the same groups and with the same names.
// It is for the team, so its own headings are only in English. The server opens it in the demo only.
import { useState, type ReactNode } from 'react';
import { Banknote, Calendar, Car, ClipboardCheck, Coins, House, KeyRound, LayoutDashboard, MessageCircle, Package, ReceiptText, Repeat, Settings, Sparkles, Store } from '@/assets/icons';
import { colors } from '@ev360/design-tokens';
import { art, drawnIcon } from '@/assets';
import { figmaIcons } from '@/assets/icons';
import { BottomNavigation } from '@/components/ui/bottom-navigation';
import { Button, type ButtonProps } from '@/components/ui/button';
import { CalendarDay } from '@/components/ui/calendar-day';
import { ChatBubble } from '@/components/ui/chat-bubble';
import { Checkbox } from '@/components/ui/checkbox';
import { Chip, FilterChips } from '@/components/ui/chip';
import { CoinEntry } from '@/components/ui/coin-entry';
import { EmptyState } from '@/components/ui/empty-state';
import { EvProductCard } from '@/components/ui/ev-product-card';
import { Field, Input, PhoneInput, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Textarea } from '@/components/ui/field';
import { GrabCoinsCard } from '@/components/ui/grabcoins-card';
import { InfoTile } from '@/components/ui/info-tile';
import { KhqrCard } from '@/components/ui/khqr-card';
import { KpiCard } from '@/components/ui/kpi-card';
import { ThemeSwitch } from '@/components/ui/theme-switch';
import { LanguageMenu, LanguageToggle } from '@/components/ui/language-switch';
import { MobileHeader } from '@/components/ui/mobile-header';
import { alert, AlertSign, ConfirmDialog, type AlertTone } from '@/components/ui/alert';
import { Notice } from '@/components/ui/notice';
import { CategoryCard, OptionCard, OptionGroup } from '@/components/ui/option-card';
import { Pagination } from '@/components/ui/table-pagination';
import { PaymentPreference, type Preference } from '@/components/ui/payment-preference';
import { PhotoSlot, type PhotoState } from '@/components/ui/photo-slot';
import { ReferralCard } from '@/components/ui/referral-card';
import { SavingsChart } from '@/components/ui/savings-chart';
import { SearchField } from '@/components/ui/search-field';
import { SectionHeader } from '@/components/ui/section-header';
import { ServiceTile } from '@/components/ui/service-tile';
import { Sidebar } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { StatusBar } from '@/components/ui/status-bar';
import { StepIndicator } from '@/components/ui/step-indicator';
import { Suggestion } from '@/components/ui/suggestion';
import { SummaryRow } from '@/components/ui/summary-row';
import { TimelineItem } from '@/components/ui/timeline-item';
import { Toast } from '@/components/ui/toast';
import { Toggle } from '@/components/ui/toggle';
import { TopBar } from '@/components/ui/top-bar';
import { cn } from '@/lib/utils';

const none = () => {};
const low = (word: string) => word.toLowerCase() as never;

/** One component with its states. of is the Figma name. */
function Part({ of, text, children, dark }: { of: string; text: string; children: ReactNode; dark?: boolean }) {
  return (
    <article id={of.toLowerCase().replaceAll(' ', '-')} className="flex scroll-mt-20 flex-col gap-4 rounded-card bg-surface p-5 border border-border">
      <div className="flex flex-col gap-1"><h3 className="type-h2">{of}</h3><p className="type-body text-text-2">{text}</p></div>
      <div className={cn('flex flex-wrap items-start gap-6', dark && 'rounded-button bg-header p-4')}>{children}</div>
    </article>
  );
}

/** One state. The name below it is the Figma variant. w is the width in Figma; without it the part is as wide as its text. */
function State({ of, v = {}, w, children }: { of: string; v?: Record<string, string>; w?: number; children: ReactNode }) {
  return (
    <div className="flex max-w-full flex-col gap-2">
      <div data-figma={of} data-variant={JSON.stringify(v)} style={{ width: w }} className={cn('max-w-full', !w && 'w-fit')}>{children}</div>
      {Object.keys(v).length > 0 && <p className="type-caption text-text-2">{Object.values(v).join(', ')}</p>}
    </div>
  );
}

const VARIANT: Record<string, ButtonProps['variant']> = { Primary: 'primary', Secondary: 'secondary', Ghost: 'ghost', Danger: 'danger', Destructive: 'destructive' };

function Buttons() {
  const [text, setText] = useState('Search');
  const [chips, setChips] = useState(['Chip']);
  const fields = ['Filled', 'Placeholder', 'Focused', 'Error', 'Disabled', 'Loading'];
  return (
    <>
      <Part of="Button" text="One Primary on a page. L for the driver pages, M for the portals. Destructive is only for a last step that cannot be undone.">
        {Object.entries(VARIANT).flatMap(([Type, variant]) => ['L', 'M'].flatMap((Size) => ['Default', 'Hover', 'Focused', 'Disabled', 'Loading'].map((State_) => (
          <State key={Type + Size + State_} of="Button" v={{ Type, State: State_, Size }}>
            <Button variant={variant} size={low(Size)} disabled={State_ === 'Disabled'} busy={State_ === 'Loading'} data-look={{ Hover: 'hover', Focused: 'focus' }[State_]}>Button</Button>
          </State>
        ))))}
      </Part>
      <Part of="Field" text="Text, dropdown, phone and long text. The error stands under the field.">
        {['Text', 'Dropdown', 'Phone', 'Long text'].flatMap((Kind) => fields.map((State_) => {
          const empty = State_ === 'Placeholder';
          const look = { disabled: State_ === 'Disabled', 'data-look': State_ === 'Focused' ? 'focus' : undefined };
          const value = empty ? { placeholder: 'Value' } : { defaultValue: 'Value' };
          return (
            <State key={Kind + State_} of="Field" v={{ Kind, State: State_ }} w={342}>
              <Field label="Label" error={State_ === 'Error' ? 'Helper text' : undefined}>
                {(control) => Kind === 'Phone' ? <PhoneInput {...control} {...look} {...value} />
                  : Kind === 'Long text' ? <Textarea {...control} {...look} {...value} rows={1} />
                  : Kind === 'Dropdown' ? <Select defaultValue={empty ? undefined : 'a'} disabled={look.disabled}><SelectTrigger {...control} {...look}><SelectValue placeholder="Value" /></SelectTrigger><SelectContent><SelectItem value="a">Value</SelectItem><SelectItem value="b">Other value</SelectItem></SelectContent></Select>
                  : <Input {...control} {...look} {...value} busy={State_ === 'Loading'} />}
              </Field>
            </State>
          );
        }))}
      </Part>
      <Part of="Search field" text="For the market and the tables.">
        <State of="Search field" v={{ State: 'Default' }} w={280}><SearchField value="" onChange={none} placeholder="Search" /></State>
        <State of="Search field" v={{ State: 'Filled' }} w={280}><SearchField value={text} onChange={setText} placeholder="Search" /></State>
      </Part>
      <Part of="Checkbox" text="To agree, or to choose several.">
        <State of="Checkbox" v={{ State: 'Off' }}><Checkbox aria-label="Off" /></State>
        <State of="Checkbox" v={{ State: 'On' }}><Checkbox aria-label="On" defaultChecked /></State>
        <State of="Checkbox" v={{ State: 'Error' }}><Checkbox aria-label="Error" aria-invalid /></State>
      </Part>
      <Part of="Toggle" text="A setting that is on or off at once.">
        <State of="Toggle" v={{ State: 'Off' }}><Toggle aria-label="Off" /></State>
        <State of="Toggle" v={{ State: 'On' }}><Toggle aria-label="On" defaultChecked /></State>
      </Part>
      <Part of="Chip" text="A filter, a tab or one short choice.">
        <State of="Chip" v={{ Selected: 'No' }}><Chip>Chip</Chip></State>
        <State of="Chip" v={{ Selected: 'Yes' }}><Chip selected>Chip</Chip></State>
      </Part>
      <Part of="Filter chip" text="Several can be on. Tap one.">
        <FilterChips label="Example" value={chips} onChange={setChips} options={['Chip', 'Second', 'Third'].map((value) => ({ value, label: value }))} />
      </Part>
      <Part of="Language switch" text="The switch is for the driver app, the list for the dealer and staff websites. Both change every component here.">
        <State of="Language switch" v={{ Language: 'English' }}><LanguageToggle /></State>
        <State of="Language switch" v={{ Language: 'List' }}><LanguageMenu /></State>
      </Part>
      <Part of="Dark mode" text="Only on the dealer and staff websites, so nothing changes here.">
        <State of="Dark mode" v={{ Theme: 'Switch' }}><ThemeSwitch /></State>
      </Part>
    </>
  );
}

function Cards() {
  const [pay, setPay] = useState<Preference>('monthly');
  const ev = { name: 'Yadea GT80', price: '$2,700', meta: '170 km', tag: '2W', ribbon: '7-day free trial', image: art.ev['2W'] };
  return (
    <>
      <Part of="EV product card" text="Picture, tag, ribbon, name, price and range change for each vehicle.">
        <State of="EV product card" v={{ Layout: 'Tile' }} w={169}><EvProductCard {...ev} /></State>
        <State of="EV product card" v={{ Layout: 'List' }} w={350}><EvProductCard {...ev} layout="list" /></State>
      </Part>
      <Part of="Service tile" text="A shortcut on the home page with a drawn picture.">
        <State of="Service tile"><ServiceTile label="Trade in" image={drawnIcon('trade')} onClick={none} /></State>
        {['tuk', 'moto', 'car', 'trial', 'plug', 'save', 'sell', 'gift', 'check', 'help', 'ai'].map((name) => <ServiceTile key={name} label={name} image={drawnIcon(name)} onClick={none} />)}
      </Part>
      <Part of="Info tile" text="A small card with a label, a value and an icon.">
        <State of="Info tile" v={{ Icon: 'car' }} w={169}><InfoTile label="My vehicle" value="Honda Dream 125" icon={Car} /></State>
        <State of="Info tile" v={{ Icon: 'coins' }} w={169}><InfoTile label="My vehicle" value="Honda Dream 125" icon={Coins} /></State>
      </Part>
      <Part of="GrabCoins card" text="The balance and what it is worth."><State of="GrabCoins card" w={350}><GrabCoinsCard balance={11250} worth="About 66,000 riel" /></State></Part>
      <Part of="KHQR card" text="The amount is inside the code and the code stops after 10 minutes. This code is a sample and cannot be paid.">
        <State of="KHQR card" v={{ State: 'Active' }} w={280}><KhqrCard name="EV360 Payments" amount="$204.95" reference="EV-PAY-2026-0301" /></State>
        <State of="KHQR card" v={{ State: 'Expired' }} w={280}><KhqrCard name="EV360 Payments" amount="$204.95" reference="EV-PAY-2026-0301" expired /></State>
      </Part>
      <Part of="Referral card" text="The driver's own code and the reward."><State of="Referral card" w={350}><ReferralCard code="DARA-EV25" text="You both get 10,000 GrabCoins when your friend completes an EV trade-in." /></State></Part>
      <Part of="Coin entry" text="One line in the GrabCoins history.">
        {['Earned', 'Used', 'Waiting'].map((Type) => <State key={Type} of="Coin entry" v={{ Type }} w={350}><CoinEntry type={low(Type)} title="Referral reward" note="Phan Rith, 19 Dec" amount="+10,000" /></State>)}
      </Part>
      <Part of="Category card" text="The type of vehicle.">
        {['No', 'Yes'].map((Selected) => <State key={Selected} of="Category card" v={{ Selected }} w={342}><OptionGroup aria-label="Example" defaultValue={Selected}><CategoryCard value="Yes" title="Motorcycle" detail="2W" image={art.ev['2W']} /></OptionGroup></State>)}
      </Part>
      <Part of="Option card" text="One choice with a title and a line of detail.">
        {['Default', 'Error'].flatMap((State_) => ['No', 'Yes'].map((Selected) => <State key={State_ + Selected} of="Option card" v={{ Selected, State: State_ }} w={342}><OptionGroup aria-label="Example" defaultValue={Selected}><OptionCard value="Yes" invalid={State_ === 'Error'} title="Option" detail="Short explanation" /></OptionGroup></State>))}
      </Part>
      <Part of="Payment preference" text="Tap to choose."><State of="Payment preference" v={{ Choice: 'Monthly' }} w={342}><PaymentPreference value={pay} onChange={setPay} /></State></Part>
      <Part of="Photo slot" text="One photo of the vehicle.">
        {['Empty', 'Uploading', 'Uploaded', 'Error'].map((State_) => <State key={State_} of="Photo slot" v={{ State: State_ }} w={163}><PhotoSlot label="Front" state={low(State_) as PhotoState} src={art.old['2W']} onFile={none} /></State>)}
      </Part>
      <Part of="Calendar day" text="In range shows the days of a free trial.">
        {[['Default', 'default'], ['Selected', 'selected'], ['In range', 'range'], ['Unavailable', 'unavailable']].map(([State_, state]) => <State key={State_} of="Calendar day" v={{ State: State_ }}><CalendarDay state={state as never}>28</CalendarDay></State>)}
      </Part>
      <Part of="Skeleton" text="Holds the place while a card loads."><State of="Skeleton" w={342}><Skeleton /></State></Part>
    </>
  );
}

function ChartAndChat() {
  return (
    <>
      <Part of="Savings chart" text="Petrol now and electricity after the change. Tap Month or Year.">
        {([['2W', 'Yadea GT80', 57.2, 14.04], ['3W', 'ONiON T1', 130, 58.5], ['4W', 'BYD Seagull', 182, 60.06]] as const).flatMap(([Vehicle, ev, petrol, electric]) => ['Year', 'Month'].map((View) => (
          <State key={`${Vehicle}${View}`} of="Savings chart" v={{ Vehicle, View }} w={350}><SavingsChart ev={ev} petrol={petrol} electric={electric} swap={Vehicle === '3W'} defaultView={low(View)} note="Estimate from your profile and December 2026 prices." /></State>
        )))}
      </Part>
      <Part of="Chat bubble" text="Assistant, driver and dealer.">
        {['Assistant', 'Driver', 'Dealer'].map((From) => <State key={From} of="Chat bubble" v={{ From }} w={350}><ChatBubble from={low(From)}>How can I help?</ChatBubble></State>)}
      </Part>
      <Part of="Suggestion" text="A question the driver can tap."><State of="Suggestion" w={350}><Suggestion onClick={none}>How much can I save?</Suggestion></State></Part>
      <Part of="Section header" text="With an arrow when there is more to see.">
        <State of="Section header" v={{ More: 'Yes' }} w={350}><SectionHeader onMore={none}>Trending in Cambodia</SectionHeader></State>
        <State of="Section header" v={{ More: 'No' }} w={350}><SectionHeader>Trending in Cambodia</SectionHeader></State>
      </Part>
      <Part of="Summary row" text="Total is for the one number that matters most.">
        <State of="Summary row" v={{ Type: 'Default' }} w={310}><dl><SummaryRow label="Label" value="Value" /></dl></State>
        <State of="Summary row" v={{ Type: 'Total' }} w={310}><dl><SummaryRow total label="Label" value="Value" /></dl></State>
      </Part>
    </>
  );
}

const TABS = [{ key: 'Home', icon: House }, { key: 'Market', icon: Store }, { key: 'Assistant', icon: Sparkles }, { key: 'Activity', icon: ReceiptText }, { key: 'Messages', icon: MessageCircle }].map((x) => ({ ...x, label: x.key }));
const MENUS = {
  'Trade-in Dealer': [['Overview', LayoutDashboard], ['Applications', Repeat], ['Inspections', ClipboardCheck], ['Valuations', Banknote], ['Settings', Settings]],
  'EV Dealer': [['Overview', LayoutDashboard], ['EV Inventory', Package], ['Trade-in Offers', Repeat], ['Free Trials', KeyRound], ['Appointments', Calendar], ['Settings', Settings]],
} as const;

function Navigation() {
  return (
    <>
      <Part of="Status bar" text="Only for pictures. A real phone draws its own." >
        <State of="Status bar" v={{ On: 'Light' }} w={390}><StatusBar /></State>
      </Part>
      <Part of="Mobile header" text="The title of a page with the way back."><State of="Mobile header" w={390}><MobileHeader title="Title" onBack={none} /></State></Part>
      <Part of="Bottom navigation" text="The five places of the driver app.">
        {[...TABS.map((x) => x.key), 'None'].map((Active) => <State key={Active} of="Bottom navigation" v={{ Active }} w={390}><BottomNavigation items={TABS} active={Active} onNavigate={none} /></State>)}
      </Part>
      <Part of="Sidebar" text="Open from 1280 px, Rail from 768 to 1279 px, and behind the menu button on a phone.">
        {Object.entries(MENUS).flatMap(([Portal, menu]) => ['Open', 'Rail'].map((Menu) => (
          <State key={Portal + Menu} of="Sidebar" v={{ Portal, Active: 'Overview', Menu }} w={Menu === 'Open' ? 248 : 72}>
            <div className="h-160"><Sidebar portal={Portal + ' Portal'} menu={low(Menu)} items={menu.map(([label, icon]) => ({ key: label, label, icon }))} active="Overview" onNavigate={none} onLogOut={none} /></div>
          </State>
        )))}
      </Part>
      <Part of="Top bar" text="The page title and the account. On a phone it has the menu button."><div className="w-full overflow-x-auto"><State of="Top bar" v={{ Portal: 'EV Dealer', Size: 'Desktop' }}><div className="w-298"><TopBar title="Overview" name="Chan Sreyleak" detail="Mekong EV Motors" onMenu={none} /></div></State></div></Part>
      <Part of="Pagination" text="Under every table."><State of="Pagination" w={600}><Pagination page={0} pages={1} size={6} count={6} setPage={none} /></State></Part>
    </>
  );
}

const TONES: AlertTone[] = ['success', 'error', 'warning', 'info', 'question'];

function Status() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Part of="Status badge" text="One status, one color, everywhere. It always has a word.">
        {['Neutral', 'Brand', 'Warning', 'Success', 'Error'].map((Tone) => <State key={Tone} of="Status badge" v={{ Tone }}><StatusBadge tone={low(Tone) as BadgeTone}>Status</StatusBadge></State>)}
      </Part>
      <Part of="Step indicator" text="Where the driver is in the form.">
        {['4', '3'].flatMap((Total) => ['1', '2', '3', '4'].filter((Step) => +Step <= +Total).map((Step) => <State key={Total + Step} of="Step indicator" v={{ Step, Total }} w={342}><StepIndicator step={+Step} total={+Total} title="Step title" /></State>))}
      </Part>
      <Part of="Timeline item" text="One step of the trade-in.">
        {['Done', 'Current', 'Upcoming', 'Stopped'].map((State_) => <State key={State_} of="Timeline item" v={{ State: State_ }} w={342}><ol><TimelineItem state={low(State_)} title="Status" note="Date and note" /></ol></State>)}
      </Part>
      <Part of="Alert" text="The one alert of the app, for drivers, dealers and staff. Tap a button to see it.">
        {TONES.map((tone) => <State key={tone} of="Alert" v={{ Tone: tone }} w={160}><AlertSign tone={tone} /></State>)}
        <div className="flex flex-wrap gap-2">
          <Button size="m" onClick={() => alert.success('Offer sent')}>Success</Button>
          <Button size="m" onClick={() => alert.error('This time is not open any more. Choose another one')}>Error</Button>
          <Button size="m" onClick={() => alert.warning('Check the vehicle first')}>Warning</Button>
          <Button size="m" onClick={() => alert.info('Waiting for the dealer')}>Info</Button>
          <Button size="m" onClick={() => setAsking(true)}>Question</Button>
        </div>
        <ConfirmDialog open={asking} onOpenChange={setAsking} title="Send the offer?" text="The driver gets your offer. You cannot change it after this." confirm="Send" onConfirm={() => { setAsking(false); alert.success('Offer sent'); }} />
      </Part>
      <Part of="Toast" text="The Figma toast. The app uses the alert above instead.">
        {['Success', 'Error'].map((Tone) => <State key={Tone} of="Toast" v={{ Tone }} w={342}><Toast tone={low(Tone)}>Offer sent to the driver</Toast></State>)}
      </Part>
      <Part of="Notice" text="Information, a warning or an error inside the page.">
        {['Info', 'Warning', 'Error'].map((Tone) => <State key={Tone} of="Notice" v={{ Tone }} w={342}><Notice tone={low(Tone)}>Message</Notice></State>)}
      </Part>
      <Part of="Empty state" text="A list with nothing in it, or a page that did not load.">
        {['Empty', 'Error'].map((Type) => <State key={Type} of="Empty state" v={{ Type }} w={342}><EmptyState type={low(Type)} title="No applications yet" text="Start a trade-in or book a free trial." action="Browse EVs" /></State>)}
      </Part>
      <Part of="KPI card" text="One number on a dealer or staff page."><State of="KPI card" w={216}><KpiCard label="New applications" value="5" note="3 today" /></State></Part>
    </>
  );
}

const COLORS: [string, keyof typeof colors][] = [
  ['primary', 'brand'], ['primary-hover', 'brandHover'], ['primary-text', 'brandDark'], ['primary-soft', 'brandLight'], ['forest', 'forest'], ['header', 'header'], ['header-2', 'headerEnd'], ['mint', 'mint'],
  ['text', 'ink'], ['text-2', 'muted'], ['text-disabled', 'inkDisabled'], ['bg', 'canvas'], ['surface', 'white'], ['bubble', 'paper'], ['disabled', 'disabled'], ['border', 'line'], ['border-strong', 'lineStrong'],
  ['tag', 'tag'], ['ribbon', 'petrol'], ['chart', 'chart'], ['link', 'link'], ['success', 'success'], ['success-soft', 'successSoft'], ['success-text', 'successInk'],
  ['warning', 'warning'], ['warning-soft', 'warningSoft'], ['warning-text', 'warningInk'], ['error', 'danger'], ['error-soft', 'dangerSoft'], ['error-text', 'dangerInk'],
];
const TYPE = ['display', 'h1', 'h2', 'h3', 'figure', 'body-large', 'body', 'body-medium', 'body-strong', 'caption', 'caption-medium', 'caption-strong', 'button', 'button-small'];
// Written out, so Tailwind sees every class.
const TYPE_CLASS: Record<string, string> = { display: 'type-display', h1: 'type-h1', h2: 'type-h2', h3: 'type-h3', figure: 'type-figure', 'body-large': 'type-body-large', body: 'type-body', 'body-medium': 'type-body-medium', 'body-strong': 'type-body-strong', caption: 'type-caption', 'caption-medium': 'type-caption-medium', 'caption-strong': 'type-caption-strong', button: 'type-button', 'button-small': 'type-button-small' };

function Foundations() {
  return (
    <>
      <Part of="Logo" text="The logo the owner sent. The short one is for the browser tab, the phone icon and the narrow menu.">
        <img src={art.logo} alt="Grab EV360" className="h-16 w-auto" /><img src={art.mark} alt="" className="size-16" />
      </Part>
      <Part of="Colors" text="The name in Figma, its value, and the name in packages/design-tokens. The class is bg- or text- and the Figma name.">
        {COLORS.map(([name, token]) => <div key={name} className="w-28"><div className="h-14 rounded-field border border-border" style={{ background: colors[token] }} /><p className="type-caption-strong pt-1">{name}</p><p className="type-caption text-text-2">{colors[token]}<br />{token}</p></div>)}
      </Part>
      <Part of="Text styles" text="Inter for English and Hanuman for Khmer. The class is type- and the name.">
        <div className="flex w-full flex-col gap-3">{TYPE.map((name) => <div key={name} className="grid items-baseline gap-x-6 sm:grid-cols-[9rem_1fr_1fr]"><span className="type-caption text-text-2">{name}</span><span className={TYPE_CLASS[name]}>Trade in for an EV</span><span lang="km" className={TYPE_CLASS[name]}>ប្តូរមកយានយន្តអគ្គិសនី</span></div>)}</div>
      </Part>
      <Part of="Icons" text="The icons of the Figma file. Import them from @/assets/icons.">
        {Object.entries(figmaIcons).map(([name, Icon]) => <div key={name} className="flex w-20 flex-col items-center gap-1 text-center"><Icon aria-hidden data-icon-name={name} className="size-6" /><span className="type-caption text-text-2">{name}</span></div>)}
      </Part>
    </>
  );
}

const GROUPS = [['Foundations', Foundations], ['Buttons and fields', Buttons], ['Cards and choices', Cards], ['Savings chart and assistant', ChartAndChat], ['Navigation', Navigation], ['Status and messages', Status]] as const;

export default function ComponentsPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 bg-surface px-4 py-2 border-b border-border md:px-8">
        <h1 className="type-h2">Components</h1>
        <nav aria-label="Groups" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">{GROUPS.map(([name]) => <a key={name} href={'#' + name.toLowerCase().replaceAll(' ', '-')} className="type-body-medium shrink-0 rounded-full px-3 py-2.5 text-primary-text hover:bg-primary-soft">{name}</a>)}</nav>
        <LanguageMenu />
      </header>
      <main className="mx-auto flex max-w-[1440px] flex-col gap-10 px-4 py-8 md:px-8">
        {GROUPS.map(([name, Group]) => <section key={name} id={name.toLowerCase().replaceAll(' ', '-')} className="flex scroll-mt-20 flex-col gap-4"><h2 className="type-display">{name}</h2><Group /></section>)}
        <p className="type-caption text-center text-text-2">Not an official Grab product.</p>
      </main>
    </div>
  );
}
