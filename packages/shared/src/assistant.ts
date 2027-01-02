// What the EV Assistant can answer without an AI: the guides in knowledge/, a few fixed answers, and a search in the
// driver's own repayment plans. The website and the API both use it. The plans always come from the API: nothing here
// works out a price, and a plan above the driver's safe limit is never offered.
import { GUIDES, type Guide } from './guides.js';
export { GUIDES, type Guide, type Source } from './guides.js';

type VType = '2W' | '3W' | '4W';
type Lang = 'en' | 'km';

/** Small letters, 0-9 for Khmer digits, and no invisible marks. */
export const clean = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u200b-\u200d]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/[០-៩]/g, (d) => String(d.charCodeAt(0) - 0x17e0))
    .replace(/\s+/g, ' ');

/** Questions about EV360 itself. The text is the whole answer. */
export const ANSWERS: {
  id: string;
  q: Record<Lang, string>;
  words: Record<Lang, string[]>;
  a: Record<Lang, string>;
}[] = [
  {
    id: 'approval',
    q: { en: 'Will my repayment plan be approved?', km: 'តើគម្រោងបង់រំលស់របស់ខ្ញុំនឹងត្រូវបានអនុម័តទេ?' },
    words: {
      en: [
        'approve',
        'approval',
        'accepted for',
        'reject',
        'refuse',
        'bank will',
        'promise',
        'guarantee the loan',
        'credit',
      ],
      km: ['អនុម័ត', 'បដិសេធ', 'ធានាថា', 'សន្យា'],
    },
    a: {
      en: 'I cannot promise that. EV360 only estimates a plan from your earnings and your loans. The dealer confirms the final numbers, and some plans need approval from a finance partner. Do not sell your old vehicle or stop working with it until you have agreed to the final numbers.',
      km: 'ខ្ញុំមិនអាចសន្យាបានទេ។ EV360 គ្រាន់តែប៉ាន់ស្មានគម្រោងពីចំណូល និងកម្ចីរបស់អ្នក។ អ្នកលក់បញ្ជាក់ចំនួនចុងក្រោយ ហើយគម្រោងខ្លះត្រូវការការអនុម័តពីដៃគូហិរញ្ញវត្ថុ។ សូមកុំលក់យានយន្តចាស់ ឬឈប់ប្រើវារកស៊ី រហូតដល់អ្នកយល់ព្រមលើចំនួនចុងក្រោយ។',
    },
  },
  {
    id: 'oldloan',
    q: {
      en: 'I still owe money on my old vehicle. Can I trade it in?',
      km: 'ខ្ញុំនៅជំពាក់ប្រាក់លើយានយន្តចាស់។ តើអាចប្តូរបានទេ?',
    },
    words: {
      en: ['still owe', 'owe money', 'existing loan', 'have a loan', 'loan on', 'not paid off'],
      km: ['នៅជំពាក់', 'ជំពាក់', 'មានកម្ចី', 'កម្ចីលើ'],
    },
    a: {
      en: 'Yes. The trade-in value pays off that loan first, and the rest lowers the price of your EV. If you owe more than the vehicle is worth, you pay the difference in cash at the start.',
      km: 'បាន។ តម្លៃប្តូរនឹងសងកម្ចីនោះមុន ហើយនៅសល់ប៉ុន្មាន កាត់ចេញពីតម្លៃ EV។ បើអ្នកជំពាក់លើសតម្លៃយានយន្ត អ្នកបង់ចំនួនខុសគ្នាជាប្រាក់សុទ្ធនៅពេលចាប់ផ្តើម។',
    },
  },
  {
    id: 'insurance',
    q: { en: 'Is insurance included?', km: 'តើមានធានារ៉ាប់រងទេ?' },
    words: {
      en: ['insurance', 'insured', 'accident', 'stolen', 'theft', 'crash'],
      km: ['ធានារ៉ាប់រង', 'គ្រោះថ្នាក់ចរាចរណ៍', 'បាត់', 'គេលួច'],
    },
    a: {
      en: 'EV360 has no insurance, and I have no data on prices. Before the handover, ask the dealer or finance partner: is the EV insured, who pays for it, and do you still owe the loan after an accident or theft?',
      km: 'EV360 មិនមានធានារ៉ាប់រងទេ ហើយខ្ញុំមិនមានទិន្នន័យអំពីតម្លៃទេ។ មុនពេលប្រគល់ សូមសួរអ្នកលក់ ឬដៃគូហិរញ្ញវត្ថុ៖ តើ EV មានធានារ៉ាប់រងទេ អ្នកណាបង់ប្រាក់ ហើយបើមានគ្រោះថ្នាក់ ឬបាត់ តើអ្នកនៅជំពាក់កម្ចីទេ?',
    },
  },
  {
    id: 'chargetime',
    q: { en: 'How long does charging take?', km: 'តើការសាកថ្មចំណាយពេលប៉ុន្មាន?' },
    words: {
      en: [
        'how long to charge',
        'how long does charging',
        'how long does it take to charge',
        'charging time',
        'time to charge',
        'hours to charge',
      ],
      km: ['សាកថ្មយូរ', 'សាកយូរ', 'សាកប៉ុន្មានម៉ោង', 'សាកថ្មចំណាយពេល', 'សាកថ្មប៉ុន្មានម៉ោង'],
    },
    a: {
      en: 'I have no checked charging times for the EVs here. Ask the dealer how many hours a full charge takes on a normal socket, and if you can swap the battery instead.',
      km: 'ខ្ញុំមិនមានទិន្នន័យដែលបានផ្ទៀងផ្ទាត់អំពីរយៈពេលសាកថ្មរបស់ EV នៅទីនេះទេ។ សូមសួរអ្នកលក់ថា ការសាកពេញពីព្រីភ្លើងធម្មតាចំណាយប៉ុន្មានម៉ោង និងតើអាចប្តូរថ្មជំនួសបានឬទេ។',
    },
  },
  {
    id: 'privacy',
    q: { en: 'What can dealers see about me?', km: 'តើអ្នកលក់អាចឃើញអ្វីខ្លះអំពីខ្ញុំ?' },
    words: {
      en: [
        'privacy',
        'private',
        'my data',
        'my name',
        'phone number',
        'dealers see',
        'dealer see',
        'see about me',
        'share my',
      ],
      km: ['ឯកជន', 'ទិន្នន័យរបស់ខ្ញុំ', 'ឈ្មោះរបស់ខ្ញុំ', 'លេខទូរស័ព្ទ', 'ឃើញអ្វី', 'អំពីខ្ញុំ'],
    },
    a: {
      en: 'Before you accept an offer, dealers see the vehicle you trade in, any loan on it, the EV you want and your safe limit. They do not see your name, phone number or earnings. After you accept, only that dealer sees your name.',
      km: 'មុនអ្នកទទួលយកការផ្តល់ជូន អ្នកលក់ឃើញតែយានយន្តដែលអ្នកប្តូរ កម្ចីលើវា EV ដែលអ្នកចង់បាន និងកម្រិតសុវត្ថិភាពរបស់អ្នក។ ពួកគេមិនឃើញឈ្មោះ លេខទូរស័ព្ទ ឬចំណូលរបស់អ្នកទេ។ បន្ទាប់ពីទទួលយក មានតែអ្នកលក់នោះទេដែលឃើញឈ្មោះអ្នក។',
    },
  },
  {
    id: 'who',
    q: { en: 'Who runs EV360?', km: 'តើអ្នកណាជាអ្នកដំណើរការ EV360?' },
    words: {
      en: ['who runs', 'who made', 'who are you', 'official', 'from grab', 'by grab', 'real'],
      km: ['អ្នកណា', 'ផ្លូវការ', 'របស់ Grab'],
    },
    a: {
      en: 'EV360 is a concept made by a student team. It is not an official Grab product.',
      km: 'EV360 ជាគំនិតរបស់ក្រុមនិស្សិត។ វាមិនមែនជាផលិតផលផ្លូវការរបស់ Grab ទេ។',
    },
  },
];

const SURE = 8; // letters matched
const ALL = [
  ...GUIDES.map((g) => ({ id: g.id, words: g.words, urgent: g.urgent })),
  ...ANSWERS.map((a) => ({ id: a.id, words: a.words, urgent: false })),
];

/** The guide or answer whose words appear in the question. A longer match says more, so it counts for more.
 * sure: enough words matched, and clearly more than for any other. */
export function matchGuide(question: string): { id: string; sure: boolean; urgent: boolean } | null {
  // Starting an engine is written with the word for burning, and is no fire.
  const q = clean(question).replace(/បញ្ឆេះ(មិនឆេះ)?/g, '');
  const score = (x: (typeof ALL)[number]) => {
    const en = x.words.en.filter((w) =>
      new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(q),
    );
    // Khmer has no spaces between words, so any place counts.
    const hits = [...en, ...x.words.km.filter((w) => q.includes(clean(w)))];
    return hits.reduce((n, w) => n + w.length, 0) + (x.urgent && hits.length ? 500 : 0);
  };
  const [best, next] = ALL.map((x) => ({ x, n: score(x) })).sort((a, b) => b.n - a.n);
  return best.n > 1
    ? { id: best.x.id, urgent: best.x.urgent, sure: best.n >= SURE && best.n >= next.n * 1.5 }
    : null;
}

export const guideOf = (id: string): Guide | null => GUIDES.find((g) => g.id === id) ?? null;

// ---------- Plans for a wish, such as "at most $50 a month" or "which EV suits me?" ----------

export interface Wish {
  max_month: number | null;
  max_day: number | null;
  max_start: number | null;
  km_day: number | null;
  type: VType | null;
  sort: 'monthly' | 'suit';
}
interface Option {
  product_id: string | null;
  monthly: number;
  months: number;
  daily: number;
  cash_down: number;
  fits: boolean;
  needs_approval: boolean;
}
export interface EvPlans {
  id: string;
  type: VType;
  model: string;
  price: number;
  range_km: number;
  covers_day: boolean | null;
  savings: { save_month: number };
  options: Option[];
}

const NOTHING: Wish = {
  max_month: null,
  max_day: null,
  max_start: null,
  km_day: null,
  type: null,
  sort: 'suit',
};
const has = (q: string, words: string[]) => words.some((w) => q.includes(w));

const LESS = [
  'cheapest',
  'lowest',
  'pay less',
  'smaller payment',
  'lower payment',
  'less each month',
  'less per month',
  'less every month',
  'បង់តិច',
  'បង់ទាប',
  'ថោកជាងគេ',
  'ថោកបំផុត',
  'ទាបបំផុត',
  'តិចបំផុត',
];
const SUIT = [
  'which ev should',
  'which ev is best',
  'which ev suits',
  'best ev',
  'suits me',
  'suit me',
  'recommend',
  'good for me',
  'right for me',
  'ណែនាំ',
  'គួរជ្រើស',
  'គួរទិញ',
  'សមនឹងខ្ញុំ',
  'សមស្របនឹងខ្ញុំ',
  'ល្អសម្រាប់ខ្ញុំ',
  'ណាល្អ',
];
const NO_START = [
  'no down',
  'zero down',
  'without a down',
  'without down',
  'no deposit',
  'without a deposit',
  'no money for a deposit',
  'nothing at the start',
  'no money at the start',
  'without paying first',
  'គ្មានលុយកក់',
  'គ្មានប្រាក់កក់',
  'មិនបង់ប្រាក់កក់',
  'មិនបង់លុយកក់',
  'មិនបង់ដំបូង',
  'គ្មានលុយដំបូង',
  'គ្មានប្រាក់ដំបូង',
];
// The amount in such a question is what they earn, spend or owe, not what they want to pay.
const OTHER_MONEY = [
  'i earn',
  'i make',
  'income',
  'i spend',
  'i owe',
  'my loan',
  'my debt',
  'interest',
  'រកបាន',
  'ចំណូល',
  'ចំណាយ',
  'ជំពាក់',
  'កម្ចីរបស់ខ្ញុំ',
  'ការប្រាក់',
];
// The cheapest petrol or charging is no wish for an EV.
const OTHER_PRICE = ['petrol', 'fuel', ' gas', 'charg', 'battery', 'សាំង', 'ហ្គាស', 'សាកថ្ម'];
const TYPES: [VType, string[]][] = [
  ['3W', ['tuk', 'three-wheel', 'កង់បី', 'តុកតុក']],
  ['2W', ['motorbike', 'motorcycle', 'scooter', 'moto', 'ម៉ូតូ']],
  ['4W', ['e-car', 'electric car', ' car', 'ឡាន', 'រថយន្ត']],
];

const AMOUNT = /(?:\$|usd) ?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?) ?(?:\$|usd|dollar|ដុល្លារ|ដុល)/g;

/** What the driver wants, from plain rules, or null when this is another kind of question. `q` is cleaned: lower case, 0-9. */
export function readWish(q: string): Wish | null {
  if (has(q, OTHER_MONEY)) return null;
  const w: Wish = { ...NOTHING };
  let asked = false;
  for (const m of q.matchAll(AMOUNT)) {
    const n = Number((m[1] ?? m[2])!.replace(/,/g, ''));
    const after = q.slice(m.index + m[0].length, m.index + m[0].length + 22);
    const around = q.slice(Math.max(0, m.index - 30), m.index + m[0].length + 22);
    if (/month|ខែ/.test(after)) w.max_month = n;
    else if (/day|ថ្ងៃ/.test(after)) w.max_day = n;
    else if (/start|down|deposit|upfront|first|cash|i have|ដំបូង|កក់|ខ្ញុំមាន/.test(around)) w.max_start = n;
    else continue;
    asked = true;
  }
  if (has(q, NO_START)) {
    w.max_start = 0;
    asked = true;
  }
  if (has(q, LESS) && !has(q, OTHER_PRICE)) {
    w.sort = 'monthly';
    asked = true;
  }
  if (has(q, SUIT)) asked = true;
  if (!asked) return null;
  const km = q.match(/(\d{2,3}) ?(?:km|kilomet|គីឡូ|គ\.ម)/);
  if (km) w.km_day = Number(km[1]);
  return withType(w, q);
}

/** The type comes from the words, never from the AI: "my old tuk-tuk" is no wish for a tuk-tuk. */
const withType = (w: Wish, q: string): Wish => ({
  ...w,
  type: /(my|old|ចាស់|របស់ខ្ញុំ)/.test(q) ? null : (TYPES.find(([, words]) => has(q, words))?.[0] ?? null),
});

/** The same, from what the AI model read in the question. Anything odd in its answer means: no wish. */
export function checkWish(x: Record<string, unknown> | null, cleaned: string): Wish | null {
  if (!x || x.find !== true) return null;
  const num = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
  return withType(
    {
      ...NOTHING,
      max_month: num(x.max_month, 1, 5000),
      max_day: num(x.max_day, 0.5, 500),
      max_start: num(x.max_start, 0, 50000),
      km_day: num(x.km_day, 10, 500),
      sort: x.sort === 'monthly' ? 'monthly' : 'suit',
    },
    cleaned,
  );
}

export interface Found {
  ev_id: string;
  product_id: string | null;
  type: VType;
  model: string;
  price: number;
  range_km: number;
  covers_day: boolean | null;
  monthly: number;
  months: number;
  daily: number;
  cash_down: number;
  save_month: number;
  needs_approval: boolean;
  /** Of the driver's last `of` working days, how many one full charge would have covered. */
  days: { ok: number; of: number } | null;
}

/** Up to three EVs, each with its best plan for this wish. `exact` is false when these are only the closest ones. */
export function findPlans(
  w: Wish,
  evs: EvPlans[],
  own: VType,
  km_days: number[] | null,
): { exact: boolean; plans: Found[] } {
  const all = evs
    .filter((e) => e.type === (w.type ?? own))
    .flatMap((e) =>
      e.options
        .filter((o) => o.fits)
        .map((o): Found => ({
          ev_id: e.id,
          product_id: o.product_id,
          type: e.type,
          model: e.model,
          price: e.price,
          range_km: e.range_km,
          covers_day: e.covers_day,
          monthly: o.monthly,
          months: o.months,
          daily: o.daily,
          cash_down: o.cash_down,
          save_month: e.savings.save_month,
          needs_approval: o.needs_approval,
          days: km_days?.length
            ? { ok: km_days.filter((km) => km <= e.range_km).length, of: km_days.length }
            : null,
        })),
    );
  const over = (value: number, max: number | null) =>
    max === null ? 0 : Math.max(0, value - max) / Math.max(max, 1);
  // How far a plan is from the wish. 0 means it is what they asked for.
  const miss = (x: Found) =>
    over(x.monthly, w.max_month) +
    over(x.daily, w.max_day) +
    over(x.cash_down, w.max_start) +
    (w.km_day ? Math.max(0, w.km_day - x.range_km) / w.km_day : 0);
  const short = (x: Found) => Number(x.covers_day === false);
  const better = (a: Found, b: Found) =>
    w.sort === 'monthly'
      ? a.monthly - b.monthly || short(a) - short(b)
      : short(a) - short(b) || a.cash_down - b.cash_down || a.monthly - b.monthly;
  const exact = all.some((x) => miss(x) === 0);
  const good = all.filter((x) => miss(x) === 0);
  // An EV with too little range for the usual day is only suggested when nothing else is left, or when they ask for the lowest payment.
  const enough = good.filter((x) => !short(x));
  const sorted = exact
    ? (w.sort === 'suit' && enough.length ? enough : good).sort(better)
    : [...all].sort((a, b) => miss(a) - miss(b) || better(a, b));
  return {
    exact,
    plans: sorted
      .filter((x, i) => sorted.findIndex((y) => y.ev_id === x.ev_id) === i)
      .slice(0, exact ? 3 : 2),
  };
}

const usd = (n: number) =>
  `$${n.toLocaleString('en-US', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The words above the plans. They repeat the wish, so a driver sees it when they were misunderstood. */
export function sayFound(w: Wish, r: ReturnType<typeof findPlans>, cap: number): Record<Lang, string> {
  const en: string[] = [],
    km: string[] = [];
  const add = (a: string, b: string) => {
    en.push(a);
    km.push(b);
  };
  if (w.max_month !== null) add(`at most ${usd(w.max_month)} a month`, `មិនលើស ${usd(w.max_month)} ក្នុងមួយខែ`);
  if (w.max_day !== null)
    add(`at most ${usd(w.max_day)} a working day`, `មិនលើស ${usd(w.max_day)} ក្នុងមួយថ្ងៃធ្វើការ`);
  if (w.max_start === 0) add('nothing to pay at the start', 'មិនបង់ប្រាក់នៅពេលចាប់ផ្តើម');
  else if (w.max_start !== null)
    add(`at most ${usd(w.max_start)} at the start`, `មិនលើស ${usd(w.max_start)} នៅពេលចាប់ផ្តើម`);
  if (w.km_day !== null) add(`at least ${w.km_day} km on one charge`, `យ៉ាងតិច ${w.km_day} គ.ម ក្នុងការសាកម្តង`);
  if (w.sort === 'monthly') add('the lowest monthly payment first', 'ការបង់ប្រចាំខែទាបជាងគេមុន');
  const wish = en.length
    ? { en: `You want: ${en.join(', ')}. `, km: `អ្នកចង់បាន៖ ${km.join(', ')}។ ` }
    : { en: '', km: '' };
  if (!r.plans.length)
    return {
      en: `${wish.en}No plan is within your safe limit of ${usd(cap)} a day right now, so I will not suggest one. A higher trade-in, or paying off a loan first, can change that.`,
      km: `${wish.km}ឥឡូវនេះ គ្មានគម្រោងណាស្ថិតក្នុងកម្រិតសុវត្ថិភាពរបស់អ្នក ${usd(cap)} ក្នុងមួយថ្ងៃទេ ដូច្នេះខ្ញុំនឹងមិនណែនាំទេ។ តម្លៃប្តូរខ្ពស់ជាង ឬការសងកម្ចីឱ្យអស់មុន អាចផ្លាស់ប្តូរចំណុចនេះបាន។`,
    };
  const limit = {
    en: `within your safe limit of ${usd(cap)} a day`,
    km: `ក្នុងកម្រិតសុវត្ថិភាពរបស់អ្នក ${usd(cap)} ក្នុងមួយថ្ងៃ`,
  };
  return r.exact
    ? {
        en: `${wish.en}${r.plans.length === 1 ? 'This plan fits' : 'These plans fit'}, ${limit.en}:`,
        km: `${wish.km}គម្រោងទាំងនេះសមនឹងអ្នក ${limit.km}៖`,
      }
    : {
        en: `${wish.en}No plan fits that. The closest, ${limit.en}:`,
        km: `${wish.km}គ្មានគម្រោងណាសមនឹងតម្រូវការនេះទេ។ គម្រោងជិតបំផុត ${limit.km}៖`,
      };
}
