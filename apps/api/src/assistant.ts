// The EV Assistant and the Help Center. Both use the same two things:
// - the topics below: rules the API enforces, numbers staff set and what this app does, filled with live numbers;
// - the guides in knowledge/: facts about EVs in Cambodia, each with its source and a date.
// When neither has an answer, the assistant says so. Never write a claim about batteries, brands or places here: it
// belongs in knowledge/, with a source the team has checked.
import { phrase } from './assistant-model.js';
import { findPlans, readWish, readWishWithAi, sayFound, type EvPlans, type Found, type Wish } from './finder.js';
import { daysCovered, type Records } from './records.js';
import { GUIDES, type Guide, type Source } from './knowledge.js';
import type { Ev, RepaymentProduct, DriverStage, VType } from './types.js';

export type Lang = 'en' | 'km';

interface Choice {
  model: string; price: number; range_km: number;
  savings: { fuel_month: number; ev_month: number; save_month: number };
  plan: { monthly: number; daily: number; months: number; cash_down: number; fits: boolean } | null;
}

export interface Facts {
  products: RepaymentProduct[]; // switched on
  evs: Ev[]; // in stock
  kwh: number;
  type: VType;
  km_day: number | null;
  cap: number;
  ev: Choice | null; // the one asked for, or the one that suits this driver
  paying: { monthly: number; months: number; next: { due: string; amount: number } | null } | null;
  trial_days: number;
  records: Records | null; // this driver's own working days
  status: { stage: DriverStage; offers: number; lowest: number | null };
  choosing: EvPlans[] | null; // every EV with its plans, while the driver can still choose one
}

interface Topic {
  id: string;
  q: Record<Lang, string>; // the question, as shown to the driver
  words: Record<Lang, string[]>; // what people may write. English matches from the start of a word.
  a: (f: Facts) => Record<Lang, string>;
  personal?: boolean; // holds this driver's numbers: an outside AI model gets them only with ASSISTANT_DRIVER_DATA=true
  records?: boolean; // comes from the driver's own working days
  detail?: (f: Facts) => string; // more for the AI model to read, in English
}

const usd = (n: number) => `$${n.toLocaleString('en-US', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const uniq = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
const list = (xs: (string | number)[], and: string) => (xs.length < 2 ? String(xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${and} ${xs.at(-1)}`);

const NO_RECORDS = { en: 'I have no record of your working days yet, so I cannot say.', km: 'ខ្ញុំមិនទាន់មានកំណត់ត្រាថ្ងៃធ្វើការរបស់អ្នកទេ ដូច្នេះខ្ញុំមិនអាចប្រាប់បានទេ។' };

const RULES: Topic[] = [
  {
    id: 'myrange', personal: true, records: true,
    q: { en: 'Is the range enough for my days?', km: 'តើចម្ងាយ EV គ្រប់គ្រាន់សម្រាប់ថ្ងៃធ្វើការរបស់ខ្ញុំទេ?' },
    words: { en: ['enough for my', 'range enough', 'enough range', 'run out', 'busiest day', 'longest day', 'cover my', 'whole day', 'all day'], km: ['គ្រប់គ្រាន់', 'អស់ថ្ម', 'អស់ថ្មទេ', 'តើអស់ថ្ម', 'ពេញមួយថ្ងៃ', 'មួយថ្ងៃពេញ'] },
    a: ({ records: r, evs, type }) => {
      const mine = evs.filter((e) => e.type === type).sort((a, b) => a.range_km - b.range_km);
      if (!r || !mine.length) return NO_RECORDS;
      const each = mine.map((e) => ({ model: e.model, km: e.range_km, ok: daysCovered(r, e.range_km) }));
      return {
        en: `In your last ${r.n} working days you drove about ${r.avg.km} km a day, and ${r.top.km} km on the longest day. One full charge is enough for: ${each.map((e) => `${e.model} (${e.km} km), ${e.ok} of ${r.n} days`).join('; ')}. Real range can be lower than the maker says, so try the EV first.`,
        km: `ក្នុង ${r.n} ថ្ងៃធ្វើការចុងក្រោយ អ្នកបើកប្រហែល ${r.avg.km} គ.ម ក្នុងមួយថ្ងៃ ហើយ ${r.top.km} គ.ម នៅថ្ងៃដែលឆ្ងាយជាងគេ។ ការសាកពេញម្តងគ្រប់គ្រាន់សម្រាប់៖ ${each.map((e) => `${e.model} (${e.km} គ.ម) ${e.ok} ថ្ងៃ ក្នុងចំណោម ${r.n} ថ្ងៃ`).join('; ')}។ ចម្ងាយពិតអាចតិចជាងអ្វីដែលអ្នកផលិតប្រាប់ ដូច្នេះសូមសាកល្បង EV មុន។`,
      };
    },
  },
  {
    id: 'mydays', personal: true, records: true,
    q: { en: 'How much do I drive and earn?', km: 'តើខ្ញុំបើកបរ និងរកបានប៉ុន្មាន?' },
    words: { en: ['do i earn', 'did i earn', 'do i make', 'did i make', 'my earnings', 'my income', 'do i drive', 'did i drive', 'my trips', 'my best day', 'my records', 'last week', 'this week'], km: ['រកបានប៉ុន្មាន', 'ចំណូលរបស់ខ្ញុំ', 'ខ្ញុំរកបាន', 'ខ្ញុំបើកបានប៉ុន្មាន', 'សប្តាហ៍មុន', 'សប្តាហ៍នេះ'] },
    a: ({ records: r }) => (!r ? NO_RECORDS : {
      en: `In your last ${r.n} working days: about ${r.avg.trips} trips, ${r.avg.km} km and ${usd(r.avg.earnings)} a day before petrol. Your best day was ${usd(r.top.earnings)}. In the last ${r.week.n} working days you earned ${usd(r.week.earnings)} and drove ${r.week.km} km.`,
      km: `ក្នុង ${r.n} ថ្ងៃធ្វើការចុងក្រោយ៖ ប្រហែល ${r.avg.trips} ជើង ${r.avg.km} គ.ម និង ${usd(r.avg.earnings)} ក្នុងមួយថ្ងៃ មុនដកថ្លៃសាំង។ ថ្ងៃល្អបំផុតរបស់អ្នកគឺ ${usd(r.top.earnings)}។ ក្នុង ${r.week.n} ថ្ងៃធ្វើការចុងក្រោយ អ្នករកបាន ${usd(r.week.earnings)} និងបើក ${r.week.km} គ.ម។`,
    }),
    detail: ({ records: r }) => (r ? `Each working day, the latest first: ${r.days.map((x) => `day ${x.day}: ${x.trips} trips, ${x.km} km, earned ${usd(x.earnings)}, petrol ${usd(x.fuel)}`).join('; ')}` : ''),
  },
  {
    id: 'myfuel', personal: true, records: true,
    q: { en: 'How much do I spend on petrol?', km: 'តើខ្ញុំចំណាយលើសាំងប៉ុន្មាន?' },
    words: { en: ['spend on petrol', 'spend on fuel', 'spend on gas', 'spend for petrol', 'petrol do i', 'fuel do i', 'my petrol', 'my fuel'], km: ['ចំណាយលើសាំង', 'ចំណាយសាំង', 'ថ្លៃសាំងរបស់ខ្ញុំ', 'ចាក់សាំងអស់'] },
    a: ({ records: r, ev }) => (!r ? NO_RECORDS : {
      en: `About ${usd(r.avg.fuel)} a working day: ${usd(r.total.fuel)} in your last ${r.n} working days. That is an estimate from the kilometres you drove.${ev && ev.savings.save_month > 0 ? ` With the ${ev.model} you could save about ${usd(ev.savings.save_month)} a month, before any repayment.` : ''}`,
      km: `ប្រហែល ${usd(r.avg.fuel)} ក្នុងមួយថ្ងៃធ្វើការ៖ ${usd(r.total.fuel)} ក្នុង ${r.n} ថ្ងៃធ្វើការចុងក្រោយ។ នេះជាការប៉ាន់ស្មានពីចំនួនគីឡូម៉ែត្រដែលអ្នកបានបើក។${ev && ev.savings.save_month > 0 ? ` ជាមួយ ${ev.model} អ្នកអាចសន្សំប្រហែល ${usd(ev.savings.save_month)} ក្នុងមួយខែ មិនទាន់គិតការបង់រំលស់ទេ។` : ''}`,
    }),
  },
  {
    id: 'mystatus', personal: true,
    q: { en: 'Where am I in the process?', km: 'តើខ្ញុំដល់ជំហានណាហើយ?' },
    words: { en: ['where am i', 'my status', 'my request', 'my offer', 'any offer', 'offers do i', 'next step', 'what do i do now', 'what should i do now'], km: ['ដល់ជំហានណា', 'សំណើរបស់ខ្ញុំ', 'ការផ្តល់ជូនប៉ុន្មាន', 'ធ្វើអ្វីបន្ទាប់', 'ជំហានបន្ទាប់'] },
    a: ({ status: s }) => {
      if (s.stage === 'new') return { en: 'You have not asked for offers yet. Choose your EV and a repayment plan, then send your request to dealers.', km: 'អ្នកមិនទាន់បានស្នើសុំការផ្តល់ជូនទេ។ សូមជ្រើសរើស EV និងគម្រោងបង់រំលស់ រួចផ្ញើសំណើទៅអ្នកលក់។' };
      if (s.stage === 'requested') return s.offers
        ? { en: `Your request is with dealers. Offers so far: ${s.offers}.${s.lowest !== null ? ` The lowest is ${usd(s.lowest)} a month.` : ''} Compare them, then accept one.`, km: `សំណើរបស់អ្នកបានទៅដល់អ្នកលក់ហើយ។ ការផ្តល់ជូនដល់ពេលនេះ៖ ${s.offers}។${s.lowest !== null ? ` ទាបបំផុតគឺ ${usd(s.lowest)} ក្នុងមួយខែ។` : ''} សូមប្រៀបធៀប រួចទទួលយកមួយ។` }
        : { en: 'Your request is with dealers. There is no offer yet.', km: 'សំណើរបស់អ្នកបានទៅដល់អ្នកលក់ហើយ។ មិនទាន់មានការផ្តល់ជូនទេ។' };
      if (s.stage === 'completed') return { en: 'You have your EV. Your payments are on the page "My EV".', km: 'អ្នកបានទទួល EV ហើយ។ ការបង់ប្រាក់របស់អ្នកនៅលើទំព័រ «EV របស់ខ្ញុំ»។' };
      return { en: 'You accepted an offer. Next, agree with the dealer on the vehicle check, if you trade in, and on the handover. The app shows which one comes now.', km: 'អ្នកបានទទួលយកការផ្តល់ជូនហើយ។ បន្ទាប់ សូមព្រមព្រៀងជាមួយអ្នកលក់លើការពិនិត្យយានយន្ត បើអ្នកប្តូរយានយន្តចាស់ និងលើការប្រគល់។ កម្មវិធីបង្ហាញថាត្រូវធ្វើអ្វីឥឡូវនេះ។' };
    },
  },
  {
    id: 'saving', personal: true,
    q: { en: 'How much can I save with an EV?', km: 'តើខ្ញុំអាចសន្សំបានប៉ុន្មានជាមួយ EV?' },
    words: { en: ['save', 'saving', 'cheaper', 'petrol', 'gasoline', 'fuel', 'worth'], km: ['សន្សំ', 'ចំណេញ', 'សាំង', 'ថោកជាង', 'ប្រេង'] },
    a: ({ ev }) => (!ev
      ? { en: 'No EV of your type is in stock right now, so I cannot work out a saving.', km: 'ឥឡូវនេះ គ្មាន EV ប្រភេទរបស់អ្នកក្នុងស្តុកទេ ដូច្នេះខ្ញុំមិនអាចគណនាការសន្សំបានទេ។' }
      : ev.savings.save_month > 0
        ? { en: `With the ${ev.model}, about ${usd(ev.savings.save_month)} a month. You spend about ${usd(ev.savings.fuel_month)} a month on petrol and service now, and an EV would cost about ${usd(ev.savings.ev_month)}. This is an estimate, before any repayment.`, km: `ជាមួយ ${ev.model} ប្រហែល ${usd(ev.savings.save_month)} ក្នុងមួយខែ។ ឥឡូវអ្នកចំណាយប្រហែល ${usd(ev.savings.fuel_month)} ក្នុងមួយខែលើសាំង និងការថែទាំ ហើយ EV ចំណាយប្រហែល ${usd(ev.savings.ev_month)}។ នេះជាការប៉ាន់ស្មាន មិនទាន់គិតការបង់រំលស់ទេ។` }
        : { en: `The ${ev.model} would not save you money each month. Compare the other EVs under "Choose your EV".`, km: `${ev.model} មិនជួយអ្នកសន្សំប្រាក់ប្រចាំខែទេ។ សូមប្រៀបធៀប EV ផ្សេងទៀត។` }),
  },
  {
    id: 'plan', personal: true,
    q: { en: 'How much would I pay each month?', km: 'តើខ្ញុំត្រូវបង់ប៉ុន្មានក្នុងមួយខែ?' },
    words: { en: ['pay each', 'pay per', 'pay every', 'monthly', 'each month', 'per month', 'a month', 'repayment', 'installment', 'instalment', 'afford', 'how much would i pay'], km: ['បង់ប៉ុន្មាន', 'បង់រំលស់', 'ប្រចាំខែ', 'ក្នុងមួយខែ', 'បង់មួយខែ'] },
    a: ({ ev, paying, cap }) => {
      if (paying) return { en: `You pay ${usd(paying.monthly)} a month for ${paying.months} months.${paying.next ? ` Next: ${usd(paying.next.amount)}, due ${paying.next.due}.` : ''}`, km: `អ្នកបង់ ${usd(paying.monthly)} ក្នុងមួយខែ រយៈពេល ${paying.months} ខែ។${paying.next ? ` លើកបន្ទាប់៖ ${usd(paying.next.amount)} ត្រូវបង់ថ្ងៃ ${paying.next.due}។` : ''}` };
      const p = ev?.plan;
      if (!ev || !p) return { en: 'No repayment plan is open to you right now. The page "Your repayment plan" says what is missing.', km: 'ឥឡូវនេះ មិនទាន់មានគម្រោងបង់រំលស់សម្រាប់អ្នកទេ។ ទំព័រ «គម្រោងបង់រំលស់របស់អ្នក» ប្រាប់ពីអ្វីដែលខ្វះ។' };
      return p.fits
        ? { en: `For the ${ev.model}: about ${usd(p.monthly)} a month for ${p.months} months, which is ${usd(p.daily)} a working day. Your safe limit is ${usd(cap)} a day.${p.cash_down > 0 ? ` You also pay ${usd(p.cash_down)} at the start.` : ''} The dealer confirms the final numbers.`, km: `សម្រាប់ ${ev.model}៖ ប្រហែល ${usd(p.monthly)} ក្នុងមួយខែ រយៈពេល ${p.months} ខែ ស្មើនឹង ${usd(p.daily)} ក្នុងមួយថ្ងៃធ្វើការ។ កម្រិតសុវត្ថិភាពរបស់អ្នកគឺ ${usd(cap)} ក្នុងមួយថ្ងៃ។${p.cash_down > 0 ? ` អ្នកក៏ត្រូវបង់ ${usd(p.cash_down)} នៅពេលចាប់ផ្តើមដែរ។` : ''} អ្នកលក់នឹងបញ្ជាក់ចំនួនចុងក្រោយ។` }
        : { en: `The ${ev.model} would be ${usd(p.daily)} a day over ${p.months} months. That is above your safe limit of ${usd(cap)} a day, so a cheaper EV or a higher trade-in is safer.`, km: `${ev.model} ត្រូវបង់ ${usd(p.daily)} ក្នុងមួយថ្ងៃ រយៈពេល ${p.months} ខែ។ វាលើសកម្រិតសុវត្ថិភាពរបស់អ្នក ${usd(cap)} ក្នុងមួយថ្ងៃ។ EV ដែលថោកជាង ឬតម្លៃប្តូរខ្ពស់ជាង មានសុវត្ថិភាពជាង។` };
    },
  },
  {
    id: 'limit',
    q: { en: 'What is the 30% safe limit?', km: 'តើកម្រិតសុវត្ថិភាព 30% ជាអ្វី?' },
    words: { en: ['30%', '30 percent', 'limit', 'too much debt'], km: ['30%', 'កម្រិតសុវត្ថិភាព', 'កម្រិត'] },
    a: ({ products }) => { const pct = Math.max(0, ...products.map((p) => Math.min(30, p.share_pct))) || 30; return { en: `All your loan payments together may take at most ${pct}% of your average daily earnings. Loans you already pay count too. You cannot accept an offer above this limit, so you keep enough to live on.`, km: `ការបង់កម្ចីទាំងអស់រួមគ្នា មិនត្រូវលើស ${pct}% នៃចំណូលមធ្យមប្រចាំថ្ងៃរបស់អ្នកទេ។ កម្ចីដែលអ្នកកំពុងបង់ក៏រាប់បញ្ចូលដែរ។ អ្នកមិនអាចទទួលយកការផ្តល់ជូនដែលលើសកម្រិតនេះបានទេ ដើម្បីឱ្យអ្នកនៅសល់ប្រាក់គ្រប់គ្រាន់សម្រាប់ការរស់នៅ។` }; },
  },
  {
    id: 'interest',
    q: { en: 'How much is the interest?', km: 'តើការប្រាក់ប៉ុន្មាន?' },
    words: { en: ['interest', 'rate', 'how long do i pay', 'how long to pay', 'months', 'term', 'years'], km: ['ការប្រាក់', 'រយៈពេល', 'ប៉ុន្មានខែ', 'ប៉ុន្មានឆ្នាំ'] },
    a: ({ products }) => {
      if (!products.length) return { en: 'No repayment plan is switched on right now.', km: 'ឥឡូវនេះ មិនទាន់មានគម្រោងបង់រំលស់ទេ។' };
      const r = uniq(products.map((p) => p.fee_pct / 12)), m = uniq(products.flatMap((p) => p.terms));
      return { en: `${list(r.map((x) => `${x}%`), 'or')} a month, on what you still owe. You can repay over ${list(m, 'or')} months. A longer plan has smaller payments, but you pay more interest in total.`, km: `${list(r.map((x) => `${x}%`), 'ឬ')} ក្នុងមួយខែ លើប្រាក់ដែលនៅជំពាក់។ អ្នកអាចបង់ក្នុងរយៈពេល ${list(m, 'ឬ')} ខែ។ រយៈពេលវែងជាង បង់ម្តងៗតិចជាង ប៉ុន្តែការប្រាក់សរុបច្រើនជាង។` };
    },
  },
  {
    id: 'down',
    q: { en: 'Do I need cash at the start?', km: 'តើខ្ញុំត្រូវការប្រាក់សុទ្ធនៅពេលចាប់ផ្តើមទេ?' },
    words: { en: ['down payment', 'deposit', 'cash', 'upfront', 'up front', 'at the start', 'first payment'], km: ['ប្រាក់កក់', 'បង់មុន', 'ប្រាក់សុទ្ធ', 'កក់'] },
    a: ({ products }) => {
      const d = uniq(products.map((p) => p.min_down_pct)).reverse(); const ask = uniq(products.filter((p) => p.needs_approval).map((p) => p.min_down_pct)).reverse();
      return { en: `The down payment can be ${list(d.map((x) => `${x}%`), 'or')} of the price, depending on your earnings. The value of your old vehicle counts towards it, so you may need no cash.${ask.length ? ` ${list(ask.map((x) => `${x}%`), 'and')} down need approval from a finance partner.` : ''}`, km: `ប្រាក់កក់អាចជា ${list(d.map((x) => `${x}%`), 'ឬ')} នៃតម្លៃ អាស្រ័យលើចំណូលរបស់អ្នក។ តម្លៃយានយន្តចាស់របស់អ្នករាប់បញ្ចូលក្នុងប្រាក់កក់ ដូច្នេះអ្នកប្រហែលមិនត្រូវការប្រាក់សុទ្ធទេ។${ask.length ? ` ប្រាក់កក់ ${list(ask.map((x) => `${x}%`), 'និង')} ត្រូវការការអនុម័តពីដៃគូហិរញ្ញវត្ថុ។` : ''}` };
    },
  },
  {
    id: 'tradein',
    q: { en: 'How does the trade-in work?', km: 'តើការប្តូរយានយន្តចាស់ដំណើរការយ៉ាងណា?' },
    words: { en: ['check my', 'inspect', 'trade', 'old vehicle', 'old tuk', 'old moto', 'old car', 'sell my', 'exchange', 'value of my'], km: ['ពិនិត្យ', 'ប្តូរ', 'ដូរ', 'យានយន្តចាស់', 'កង់បីចាស់', 'ម៉ូតូចាស់', 'ឡានចាស់', 'លក់'] },
    a: () => ({ en: 'EV360 estimates what your old vehicle is worth. After you accept an offer, you book a day and the dealer checks the vehicle. The dealer then gives the final value, or tells you why you keep it. You see the final numbers and decide. You can also buy without a trade-in.', km: 'EV360 ប៉ាន់ស្មានតម្លៃយានយន្តចាស់របស់អ្នក។ បន្ទាប់ពីទទួលយកការផ្តល់ជូន អ្នកកក់ថ្ងៃឱ្យអ្នកលក់ពិនិត្យយានយន្ត។ អ្នកលក់ផ្តល់តម្លៃចុងក្រោយ ឬប្រាប់មូលហេតុដែលអ្នកត្រូវរក្សាវាទុក។ អ្នកឃើញចំនួនចុងក្រោយ ហើយជាអ្នកសម្រេច។ អ្នកក៏អាចទិញដោយមិនប្តូរយានយន្តចាស់បានដែរ។' }),
  },
  {
    id: 'oldloan',
    q: { en: 'I still owe money on my old vehicle. Can I trade it in?', km: 'ខ្ញុំនៅជំពាក់ប្រាក់លើយានយន្តចាស់។ តើអាចប្តូរបានទេ?' },
    words: { en: ['still owe', 'owe money', 'existing loan', 'have a loan', 'loan on', 'not paid off'], km: ['នៅជំពាក់', 'ជំពាក់', 'មានកម្ចី', 'កម្ចីលើ'] },
    a: () => ({ en: 'Yes. The trade-in value pays off that loan first, and the rest lowers the price of your EV. If you owe more than the vehicle is worth, you pay the difference in cash at the start.', km: 'បាន។ តម្លៃប្តូរនឹងសងកម្ចីនោះមុន ហើយនៅសល់ប៉ុន្មាន កាត់ចេញពីតម្លៃ EV។ បើអ្នកជំពាក់លើសតម្លៃយានយន្ត អ្នកបង់ចំនួនខុសគ្នាជាប្រាក់សុទ្ធនៅពេលចាប់ផ្តើម។' }),
  },
  {
    id: 'range',
    q: { en: 'How far can the EVs go on one charge?', km: 'តើ EV អាចបើកបានឆ្ងាយប៉ុណ្ណាក្នុងការសាកមួយលើក?' },
    words: { en: ['range', 'how far', 'distance', 'km', 'kilomet', 'one charge', 'full charge'], km: ['ចម្ងាយ', 'ឆ្ងាយប៉ុណ្ណា', 'គីឡូម៉ែត្រ', 'គ.ម'] },
    a: ({ evs, type }) => {
      const mine = evs.filter((e) => e.type === type).sort((a, b) => a.range_km - b.range_km);
      if (!mine.length) return { en: 'No EV of your type is in stock right now.', km: 'ឥឡូវនេះ គ្មាន EV ប្រភេទរបស់អ្នកក្នុងស្តុកទេ។' };
      return { en: `On a full charge: ${mine.map((e) => `${e.model} about ${e.range_km} km`).join(', ')}. "Choose your EV" warns you when an EV has less range than your usual day.`, km: `ពេលសាកពេញ៖ ${mine.map((e) => `${e.model} ប្រហែល ${e.range_km} គ.ម`).join(', ')}។ ទំព័រ «ជ្រើសរើស EV» នឹងប្រាប់អ្នក ពេល EV មានចម្ងាយតិចជាងការបើកបរធម្មតារបស់អ្នក។` };
    },
  },
  {
    id: 'chargecost',
    q: { en: 'How much does charging cost?', km: 'តើការសាកថ្មចំណាយប៉ុន្មាន?' },
    words: { en: ['charging cost', 'cost to charge', 'charge cost', 'cost of charging', 'electricity', 'kwh', 'price of charging', 'does charging cost', 'charging price'], km: ['សាកថ្មចំណាយ', 'សាកថ្មប៉ុន្មាន', 'ថ្លៃសាក', 'ថ្លៃភ្លើង', 'អគ្គិសនីប៉ុន្មាន'] },
    a: ({ evs, type, kwh }) => {
      const costs = evs.filter((e) => e.type === type).map((e) => Math.round(e.kwh_100km * kwh * 100) / 100);
      if (!costs.length) return { en: `We count ${usd(kwh)} for one kWh of electricity.`, km: `យើងគិត ${usd(kwh)} សម្រាប់អគ្គិសនី 1 kWh។` };
      const [lo, hi] = [Math.min(...costs), Math.max(...costs)];
      const span = lo === hi ? usd(lo) : `${usd(lo)} – ${usd(hi)}`;
      return { en: `About ${span} for every 100 km with the EVs of your type, counting ${usd(kwh)} for one kWh. This is an estimate: the price differs from one charging point to another.`, km: `ប្រហែល ${span} សម្រាប់រៀងរាល់ 100 គ.ម ជាមួយ EV ប្រភេទរបស់អ្នក ដោយគិត ${usd(kwh)} ក្នុង 1 kWh។ នេះជាការប៉ាន់ស្មាន៖ តម្លៃខុសគ្នាតាមកន្លែងសាកនីមួយៗ។` };
    },
  },
  {
    id: 'trial',
    q: { en: 'Can I try an EV first?', km: 'តើខ្ញុំអាចសាកល្បង EV មុនបានទេ?' },
    words: { en: ['try', 'trial', 'test drive', 'test ride', 'borrow'], km: ['សាកល្បង', 'សាកជិះ', 'ខ្ចី'] },
    a: ({ trial_days: n }) => ({ en: `Yes, free for ${n} days, and you do not have to buy it. Open "Choose your EV", tap the EV and then "Try it free". Pick a start day and wait for a dealer to confirm. You show a code when you collect it.`, km: `បាន ដោយឥតគិតថ្លៃរយៈពេល ${n} ថ្ងៃ ហើយអ្នកមិនចាំបាច់ទិញទេ។ បើកទំព័រ «ជ្រើសរើស EV» ចុចលើ EV រួចចុច «សាកល្បងដោយឥតគិតថ្លៃ»។ ជ្រើសថ្ងៃចាប់ផ្តើម ហើយរង់ចាំអ្នកលក់បញ្ជាក់។ អ្នកបង្ហាញលេខកូដនៅពេលទៅយក។` }),
  },
  {
    id: 'steps',
    q: { en: 'What happens after I send my request?', km: 'តើមានអ្វីកើតឡើងបន្ទាប់ពីខ្ញុំផ្ញើសំណើ?' },
    words: { en: ['after i send', 'what happens after', 'what happens next', 'what happens when i send', 'next step', 'steps', 'how does it work', 'how does ev360', 'process', 'request', 'offer'], km: ['បន្ទាប់ពី', 'ជំហាន', 'ដំណើរការ', 'សំណើ', 'ការផ្តល់ជូន'] },
    a: () => ({ en: 'Dealers send you offers, or decline and tell you why. You accept one offer. With a trade-in, the dealer checks your old vehicle and you agree to the final numbers. Then you pick a handover time and the dealer confirms it. Until you agree, you can stop and choose another dealer.', km: 'អ្នកលក់ផ្ញើការផ្តល់ជូនមកអ្នក ឬបដិសេធ ហើយប្រាប់មូលហេតុ។ អ្នកទទួលយកការផ្តល់ជូនមួយ។ បើអ្នកប្តូរយានយន្តចាស់ អ្នកលក់ពិនិត្យវា ហើយអ្នកយល់ព្រមលើចំនួនចុងក្រោយ។ បន្ទាប់មក អ្នកជ្រើសពេលប្រគល់ ហើយអ្នកលក់បញ្ជាក់។ មុនពេលយល់ព្រម អ្នកអាចឈប់ ហើយជ្រើសអ្នកលក់ផ្សេង។' }),
  },
  {
    id: 'privacy',
    q: { en: 'What can dealers see about me?', km: 'តើអ្នកលក់អាចឃើញអ្វីខ្លះអំពីខ្ញុំ?' },
    words: { en: ['privacy', 'private', 'my data', 'my name', 'phone number', 'dealers see', 'dealer see', 'see about me', 'share my'], km: ['ឯកជន', 'ទិន្នន័យរបស់ខ្ញុំ', 'ឈ្មោះរបស់ខ្ញុំ', 'លេខទូរស័ព្ទ', 'ឃើញអ្វី', 'អំពីខ្ញុំ'] },
    a: () => ({ en: 'Before you accept an offer, dealers see the vehicle you trade in, any loan on it, the EV you want and your safe limit. They do not see your name, phone number or earnings. After you accept, only that dealer sees your name.', km: 'មុនអ្នកទទួលយកការផ្តល់ជូន អ្នកលក់ឃើញតែយានយន្តដែលអ្នកប្តូរ កម្ចីលើវា EV ដែលអ្នកចង់បាន និងកម្រិតសុវត្ថិភាពរបស់អ្នក។ ពួកគេមិនឃើញឈ្មោះ លេខទូរស័ព្ទ ឬចំណូលរបស់អ្នកទេ។ បន្ទាប់ពីទទួលយក មានតែអ្នកលក់នោះទេដែលឃើញឈ្មោះអ្នក។' }),
  },
  {
    id: 'bring',
    q: { en: 'What do I bring to the handover?', km: 'តើខ្ញុំត្រូវយកអ្វីខ្លះទៅពេលប្រគល់?' },
    words: { en: ['bring', 'licence', 'license', 'documents', 'papers', 'handover', 'collect', 'pick up'], km: ['យកអ្វី', 'ឯកសារ', 'ពេលប្រគល់', 'ទៅយក', 'អត្តសញ្ញាណប័ណ្ណ'] },
    a: () => ({ en: 'Your ID and driving licence. If you trade in, bring your old vehicle and its papers, both to the vehicle check and to the handover. If your plan has cash at the start, bring that amount to the handover.', km: 'អត្តសញ្ញាណប័ណ្ណ និងប័ណ្ណបើកបរ។ បើអ្នកប្តូរយានយន្តចាស់ សូមយកយានយន្តចាស់ និងឯកសាររបស់វា ទាំងពេលពិនិត្យ និងពេលប្រគល់។ បើគម្រោងរបស់អ្នកមានប្រាក់បង់ដំបូង សូមយកប្រាក់នោះទៅពេលប្រគល់។' }),
  },
  {
    id: 'approval',
    q: { en: 'Will my repayment plan be approved?', km: 'តើគម្រោងបង់រំលស់របស់ខ្ញុំនឹងត្រូវបានអនុម័តទេ?' },
    words: { en: ['approve', 'approval', 'accepted for', 'reject', 'refuse', 'bank will', 'promise', 'guarantee the loan', 'credit'], km: ['អនុម័ត', 'បដិសេធ', 'ធានាថា', 'សន្យា'] },
    a: () => ({ en: 'I cannot promise that. EV360 only estimates a plan from your earnings and your loans. The dealer confirms the final numbers, and some plans need approval from a finance partner. Do not sell your old vehicle or stop working with it until you have agreed to the final numbers.', km: 'ខ្ញុំមិនអាចសន្យាបានទេ។ EV360 គ្រាន់តែប៉ាន់ស្មានគម្រោងពីចំណូល និងកម្ចីរបស់អ្នក។ អ្នកលក់បញ្ជាក់ចំនួនចុងក្រោយ ហើយគម្រោងខ្លះត្រូវការការអនុម័តពីដៃគូហិរញ្ញវត្ថុ។ សូមកុំលក់យានយន្តចាស់ ឬឈប់ប្រើវារកស៊ី រហូតដល់អ្នកយល់ព្រមលើចំនួនចុងក្រោយ។' }),
  },
  {
    id: 'cancel',
    q: { en: 'Can I change my mind?', km: 'តើខ្ញុំអាចប្តូរចិត្តបានទេ?' },
    words: { en: ['cancel', 'change my mind', 'take back', 'give it back', 'return the ev', 'stop with'], km: ['ប្តូរចិត្ត', 'បោះបង់', 'លែងចង់', 'ប្រគល់វិញ'] },
    a: () => ({ en: 'Yes, at the start. Before you accept an offer, you can take your request back. With a trade-in, you can still stop with the dealer until you agree to the final numbers. After that, talk to the dealer. You can cancel a free trial before you collect the EV.', km: 'បាន នៅដំណាក់កាលដំបូង។ មុនអ្នកទទួលយកការផ្តល់ជូន អ្នកអាចដកសំណើវិញបាន។ បើអ្នកប្តូរយានយន្តចាស់ អ្នកនៅតែអាចឈប់ជាមួយអ្នកលក់បាន រហូតដល់អ្នកយល់ព្រមលើចំនួនចុងក្រោយ។ បន្ទាប់ពីនោះ សូមនិយាយជាមួយអ្នកលក់។ អ្នកអាចបោះបង់ការសាកល្បងដោយឥតគិតថ្លៃ មុនពេលទៅយក EV។' }),
  },
  {
    id: 'chargetime',
    q: { en: 'How long does charging take?', km: 'តើការសាកថ្មចំណាយពេលប៉ុន្មាន?' },
    words: { en: ['how long to charge', 'how long does charging', 'how long does it take to charge', 'charging time', 'time to charge', 'hours to charge'], km: ['សាកថ្មយូរ', 'សាកយូរ', 'សាកប៉ុន្មានម៉ោង', 'សាកថ្មចំណាយពេល', 'សាកថ្មប៉ុន្មានម៉ោង'] },
    a: () => ({ en: 'I have no checked charging times for the EVs here. Ask the dealer how many hours a full charge takes on a normal socket, and if you can swap the battery instead.', km: 'ខ្ញុំមិនមានទិន្នន័យដែលបានផ្ទៀងផ្ទាត់អំពីរយៈពេលសាកថ្មរបស់ EV នៅទីនេះទេ។ សូមសួរអ្នកលក់ថា ការសាកពេញពីព្រីភ្លើងធម្មតាចំណាយប៉ុន្មានម៉ោង និងតើអាចប្តូរថ្មជំនួសបានឬទេ។' }),
  },
  {
    id: 'insurance',
    q: { en: 'Is insurance included?', km: 'តើមានធានារ៉ាប់រងទេ?' },
    words: { en: ['insurance', 'insured', 'accident', 'stolen', 'theft', 'crash'], km: ['ធានារ៉ាប់រង', 'គ្រោះថ្នាក់ចរាចរណ៍', 'បាត់', 'គេលួច'] },
    a: () => ({ en: 'EV360 has no insurance, and I have no data on prices. Before the handover, ask the dealer or finance partner: is the EV insured, who pays for it, and do you still owe the loan after an accident or theft?', km: 'EV360 មិនមានធានារ៉ាប់រងទេ ហើយខ្ញុំមិនមានទិន្នន័យអំពីតម្លៃទេ។ មុនពេលប្រគល់ សូមសួរអ្នកលក់ ឬដៃគូហិរញ្ញវត្ថុ៖ តើ EV មានធានារ៉ាប់រងទេ អ្នកណាបង់ប្រាក់ ហើយបើមានគ្រោះថ្នាក់ ឬបាត់ តើអ្នកនៅជំពាក់កម្ចីទេ?' }),
  },
  {
    id: 'late',
    q: { en: 'What if I pay late?', km: 'ចុះបើខ្ញុំបង់យឺត?' },
    words: { en: ['pay late', 'late pay', 'paying late', 'late fee', 'month late', 'days late', 'overdue', 'miss a payment', 'cannot pay', "can't pay", 'penalty'], km: ['បង់យឺត', 'យឺត', 'ហួសកំណត់', 'មិនអាចបង់', 'ពិន័យ'] },
    a: () => ({ en: 'My EV shows an unpaid payment as overdue. EV360 adds no late fee itself, and I have no data on what your dealer or finance partner does. Ask them before you accept, and call your dealer early if you cannot pay.', km: 'ទំព័រ «EV របស់ខ្ញុំ» បង្ហាញការបង់ដែលហួសកំណត់។ EV360 មិនបន្ថែមប្រាក់ពិន័យទេ ហើយខ្ញុំគ្មានទិន្នន័យអំពីអ្វីដែលអ្នកលក់ ឬដៃគូហិរញ្ញវត្ថុធ្វើ។ សូមសួរពួកគេមុនទទួលយក ហើយទាក់ទងអ្នកលក់ឱ្យបានឆាប់ បើអ្នកមិនអាចបង់បាន។' }),
  },
  {
    id: 'who',
    q: { en: 'Who runs EV360?', km: 'តើអ្នកណាជាអ្នកដំណើរការ EV360?' },
    words: { en: ['who runs', 'who made', 'who are you', 'official', 'from grab', 'by grab', 'real'], km: ['អ្នកណា', 'ផ្លូវការ', 'របស់ Grab'] },
    a: () => ({ en: 'EV360 is a team concept for Grab × DICHI Techpreneur 2.0. It is not an official Grab product. The people, prices and dealers you see are test data.', km: 'EV360 ជាគំនិតរបស់ក្រុមសម្រាប់ Grab × DICHI Techpreneur 2.0។ វាមិនមែនជាផលិតផលផ្លូវការរបស់ Grab ទេ។ មនុស្ស តម្លៃ និងអ្នកលក់ដែលអ្នកឃើញ ជាទិន្នន័យសាកល្បង។' }),
  },
];

const text = (g: Guide, lang: Lang) => g[lang].short;
export const TOPICS: (Topic & { guide?: Guide })[] = [
  ...RULES,
  ...GUIDES.map((g) => ({ id: g.id, q: { en: g.en.title, km: g.km.title }, words: g.words, a: () => ({ en: text(g, 'en'), km: text(g, 'km') }), guide: g })),
];

const FIRST = ['myrange', 'saving', 'plan', 'trial', 'chargecost', 'limit', 'tradein'];
// What fits after an answer about EVs themselves.
const NEXT: Record<string, string[]> = {
  chargeplace: ['chargesafe', 'chargecost', 'swap'], chargesafe: ['chargeplace', 'danger', 'chargecost'], danger: ['chargesafe', 'battery', 'trialweek'],
  swap: ['fuelprice', 'chargeplace', 'battery'], battery: ['danger', 'chargesafe', 'trialweek'], market: ['range', 'trial', 'register'],
  fuelprice: ['saving', 'chargecost', 'swap'], trial: ['trialweek', 'range', 'chargeplace'], trialweek: ['trial', 'range', 'chargesafe'],
  myrange: ['trial', 'chargeplace', 'saving'], mydays: ['myfuel', 'myrange', 'saving'], myfuel: ['saving', 'chargecost', 'myrange'], mystatus: ['steps', 'bring', 'cancel'],
  range: ['myrange', 'trialweek', 'chargeplace', 'chargecost'], chargecost: ['fuelprice', 'chargeplace', 'chargesafe'], saving: ['fuelprice', 'plan', 'trial'],
};
const UNKNOWN: Record<Lang, string> = {
  en: 'I do not have an answer to that in our data, so I will not guess. Try one of these questions, or ask the dealer.',
  km: 'ខ្ញុំមិនមានចម្លើយសម្រាប់សំណួរនេះក្នុងទិន្នន័យរបស់យើងទេ ដូច្នេះខ្ញុំនឹងមិនទាយទេ។ សូមសាកសួរសំណួរខាងក្រោម ឬសួរអ្នកលក់។',
};

const SURE = 8; // letters matched
const clean = (s: string) => s.normalize('NFC').toLowerCase().replace(/[\u200b-\u200d]/g, '').replace(/[’‘]/g, "'").replace(/[០-៩]/g, (d) => String(d.charCodeAt(0) - 0x17e0)).replace(/\s+/g, ' ');

/** The topic whose words appear in the question. A longer match says more, so it counts for more.
 * `sure`: enough words matched, and clearly more than for any other topic. Then our own text is the best answer. */
export function match(question: string): { topic: (typeof TOPICS)[number] | null; sure: boolean } {
  // Starting an engine is written with the word for burning, and is no fire.
  const q = clean(question).replace(/បញ្ឆេះ(មិនឆេះ)?/g, '');
  const score = (t: (typeof TOPICS)[number]) => {
    const en = t.words.en.filter((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(q));
    // Khmer has no spaces between words, so any place counts.
    const km = t.words.km.filter((w) => q.includes(clean(w)));
    const hits = [...en, ...km];
    // Danger to people comes before any other subject in the same question.
    return hits.reduce((n, w) => n + w.length, 0) + (t.guide?.urgent && hits.length ? 500 : 0) + (clean(t.q.en) === q || clean(t.q.km) === q ? 1000 : 0);
  };
  const [best, next] = TOPICS.map((t) => ({ t, n: score(t) })).sort((a, b) => b.n - a.n);
  return { topic: best!.n > 1 ? best!.t : null, sure: best!.n >= SURE && best!.n >= next!.n * 1.5 };
}
export const find = (question: string) => match(question).topic;

/** Where an answer comes from: the sources of the guides used, and `app` when it uses EV360's own rules and numbers. */
const from = (used: (typeof TOPICS)[number][]) => {
  const seen = new Map<string, Source>();
  for (const t of used) for (const x of t.guide?.sources ?? []) seen.set(x.url || x.name, x);
  return { app: used.some((t) => !t.guide && !t.records), mine: used.some((t) => t.records), sources: [...seen.values()], guide: used.find((t) => t.guide)?.id ?? null };
};

/** Questions that find plans. The web app shows them too, so each must be understood without an AI model. */
export const FIND: Record<Lang, string>[] = [
  { en: 'Which EV suits me best?', km: 'តើ EV ណាល្អសម្រាប់ខ្ញុំ?' },
  { en: 'What is the lowest monthly payment?', km: 'តើការបង់ប្រចាំខែទាបបំផុតប៉ុន្មាន?' },
  { en: 'Can I start with no down payment?', km: 'តើខ្ញុំអាចចាប់ផ្តើមដោយមិនបង់ប្រាក់កក់បានទេ?' },
];

export async function answer(question: string, lang: Lang, facts: Facts) {
  const { topic, sure } = match(question);
  const suggest = (id?: string) => [...(NEXT[id ?? ''] ?? []), ...FIRST].filter((x, i, all) => x !== id && all.indexOf(x) === i).slice(0, 3).map((x) => TOPICS.find((t) => t.id === x)!.q[lang]);
  const none = { app: false, mine: false, sources: [] as Source[], guide: null as string | null, plans: [] as Found[] };
  // A question from our own list or about danger gets our own text, never an AI model's.
  const listed = topic && [topic.q.en, topic.q.km].some((x) => clean(x) === clean(question));
  const own = !!listed || !!topic?.guide?.urgent;

  const show = (wish: Wish, ai: boolean) => {
    const found = findPlans(wish, facts.choosing!, facts.type, facts.records);
    return { answer: sayFound(wish, found, facts.cap)[lang], topic: 'find', known: true, ai, ...none, app: true, mine: !!facts.records, plans: found.plans, suggestions: [...FIND.map((x) => x[lang]).filter((x) => clean(x) !== clean(question)), TOPICS.find((t) => t.id === 'trial')!.q[lang]].slice(0, 3) };
  };
  const wish = own || !facts.choosing ? null : readWish(clean(question));
  if (wish) return show(wish, false);

  // When we are sure, our own text is complete and comes at once. Only a wish for another plan can hide in such a
  // question, as in "I cannot afford that every month".
  const mayWish = !!facts.choosing && (!sure || topic?.id === 'plan' || topic?.id === 'down');
  if (!own && (!sure || mayWish)) {
    // With this setting the model may also read this driver's numbers, looked up for this one question. Never the name,
    // the id or a dealer. Off unless the host says so: real drivers must agree to it first.
    const theirs = process.env.ASSISTANT_DRIVER_DATA === 'true';
    const open = TOPICS.filter((t) => theirs || !t.personal);
    const [said, wanted] = await Promise.all([
      // Without the driver's numbers it cannot answer about them.
      sure || (topic?.personal && !theirs) ? null : phrase(question, lang, open.map((t) => [t.q[lang], t.a(facts)[lang], ...(t.guide?.[lang].points ?? []), t.detail?.(facts) ?? ''].join('\n'))),
      mayWish ? readWishWithAi(question, clean(question)) : null,
    ]);
    if (wanted) return show(wanted, true);
    if (said) {
      const used = said.used.map((i) => open[i]!);
      return { answer: said.text, topic: used[0]!.id, known: true, ai: true, ...none, ...from(used), suggestions: suggest(used[0]!.id) };
    }
  }
  if (!topic) return { answer: UNKNOWN[lang], topic: null, known: false, ai: false, ...none, suggestions: suggest() };
  return { answer: topic.a(facts)[lang], topic: topic.id, known: true, ai: false, ...none, ...from([topic]), suggestions: suggest(topic.id) };
}

const FAQ_ORDER = ['trial', 'oldloan', 'myrange', 'tradein', 'limit', 'plan', 'saving'];
/** Everything the Help Center shows, in both languages. */
export function help(facts: Facts) {
  const at = (id: string) => { const i = FAQ_ORDER.indexOf(id); return i < 0 ? FAQ_ORDER.length : i; };
  return {
    guides: GUIDES.map(({ words: _, ...g }) => g),
    faqs: [...RULES].sort((a, b) => at(a.id) - at(b.id)).map((t) => ({ id: t.id, q: t.q, a: t.a(facts) })),
  };
}
