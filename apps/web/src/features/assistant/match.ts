// Finds the prepared answer for a typed question, in English or Khmer. No AI: it looks for words.
// Only when it is not sure does the page ask the AI, so most answers come at once and cost nothing.
import { matchGuide } from '@ev360/shared/assistant';

type Words = { id: string; words: RegExp };

/** The first line that fits wins, so danger comes first and the general words come last. */
const WORDS: Words[] = [
  { id: 'safe', words: /fire|smok|burn|explo|overheat|ភ្លើងឆេះ|ឆេះ|ផ្សែង|ក្លិនខ្លោច|ផ្ទុះ/ },
  { id: 'person', words: /\bcall\b|phone number|talk to|speak to|ទូរស័ព្ទទៅ|លេខទូរស័ព្ទ|ខលទៅ|និយាយជាមួយ/ },
  { id: 'rain', words: /\brain|flood|\bwet\b|under ?water|ភ្លៀង|ទឹកជំនន់|លិចទឹក|ទឹក(?!ប្រាក់)/ },
  { id: 'daily', words: /(each|every|per|a) day.*(pay|payment)|(pay|payment).*(each|every|per|a) day|daily pay|បង់.*(រាល់ថ្ងៃ|ប្រចាំថ្ងៃ|មួយថ្ងៃ)/ },
  { id: 'time', words: /more time|\blate\b|can ?not pay|can'?t pay|cannot pay|delay|postpone|move (the|my) payment|ពេលបន្ថែម|បង់យឺត|បង់មិន|មិនអាចបង់|ពន្យារ|យឺត/ },
  // Before there is a loan, the guide says what to do when a payment is hard.
  { id: 'repayments', words: /\blate\b|can ?not pay|can'?t pay|បង់យឺត|មិនអាចបង់|បង់មិន/ },
  { id: 'early', words: /early|pay (everything|all|it off)|finish (the|my) loan|settle|បង់មុន|បង់ទាំងអស់|បង់ផ្តាច់|បង់ឱ្យអស់|មុនកំណត់/ },
  { id: 'khqr', words: /khqr|\bqr\b|scan|bank app|\baba\b|acleda|\bwing\b|ស្កេន|ធនាគារ/ },
  { id: 'next', words: /next payment|when .*(pay|payment|due)|\bdue\b|ត្រូវបង់នៅពេលណា|បង់នៅពេលណា|ពេលណា.*បង់|ថ្ងៃបង់|បង់បន្ទាប់|លើកក្រោយ/ },
  { id: 'owe', words: /\bowe\b|still .*pay|left to pay|outstanding|balance|remaining|នៅជំពាក់|ជំពាក់|នៅសល់/ },
  { id: 'months', words: /why .*(month|plan|choose)|missing|6 months|safe limit|ហេតុអ្វី.*(ខែ|ផែនការ)|កម្រិតសុវត្ថិភាព/ },
  { id: 'save', words: /\bsav(e|es|ing|ings)\b|cheaper|petrol|gasoline|\bfuel|សន្សំ|សាំង|ប្រេង/ },
  { id: 'swap', words: /swap|change (the|a|my) battery|ប្តូរថ្ម|ដូរថ្ម/ },
  { id: 'enough', words: /run out|(range|battery|charge) enough|enough (range|battery|for my)|(whole|all|busiest|longest) day|អស់ថ្ម|គ្រប់គ្រាន់|ពេញមួយថ្ងៃ/ },
  { id: 'trial', words: /trial|\btry\b|test drive|សាកល្បង|ជិះសាក/ },
  { id: 'charge', words: /charg|electric(ity)? (cost|price|bill)|plug|kwh|សាក|ភ្លើងអគ្គិសនី|ថ្លៃភ្លើង/ },
  { id: 'range', words: /\brange|how far|kilomet|\bkm\b|one battery|distance|ចម្ងាយ|គីឡូ|គ\.ម|បានឆ្ងាយ/ },
  { id: 'invite', words: /invit|refer|friend|coin|reward|អញ្ជើញ|មិត្ត|កាក់|រង្វាន់|coins/ },
  { id: 'repair', words: /repair|broken|brake|tyre|tire|\bfix\b|ជួសជុល|ខូច|ហ្វ្រាំង|កង់/ },
  { id: 'bring', words: /bring|paper|document|id card|licen|យកអ្វី|ឯកសារ|អត្តសញ្ញាណ|ត្រូវយក/ },
  { id: 'visit', words: /visit|appointment|where .*(go|dealer)|address|dealer|inspect|ណាត់|អាសយដ្ឋាន|អ្នកលក់|ពិនិត្យ|ទៅណា/ },
  { id: 'value', words: /worth|value|old (vehicle|tuk|moto|car|bike)|my (tuk|moto|car|bike)|តម្លៃ.*ចាស់|ចាស់|បានថ្លៃប៉ុន្មាន/ },
  { id: 'words', words: /trade.?in|resell|sell|ដូរយាន|លក់/ },
  { id: 'pay', words: /\bpay|payment|month|loan|interest|borrow|plan|cost|price|how much|បង់|ខែ|កម្ចី|ការប្រាក់|ខ្ចី|ផែនការ|តម្លៃ|ប៉ុន្មាន/ },
  { id: 'ev', words: /which|best|fit|recommend|\bev\b|electric|suit|មួយណា|ល្អ|សម|អគ្គិសនី/ },
  { id: 'person', words: /call|phone|talk|human|person|contact|help|លេខទូរស័ព្ទ|ទូរស័ព្ទ|និយាយ|ជំនួយ|ជួយ/ },
];

/** A code of six digits can be a PIN, so it never leaves the phone. */
export const looksLikePin = (text: string) => /(?<![\d០-៩$]|\d[.,])[\d០-៩]{6}(?![.,]?[\d០-៩])/.test(text);
export const isGreeting = (text: string) => /^(hi|hello|hey|good (morning|afternoon|evening)|thanks?( you)?|សួស្តី|ជំរាបសួរ|អរគុណ)[\s!.។]*$/i.test(text.trim());

/** Starting an engine is written with the Khmer word for burning, and is no fire. */
const plain = (text: string) => text.toLowerCase().replace(/បញ្ឆេះ(មិនឆេះ)?/g, '');

/** The prepared answer that fits, out of the ones this driver has today. */
export function matchTopic(text: string, open: string[]) {
  const line = plain(text);
  return WORDS.find((x) => open.includes(x.id) && x.words.test(line))?.id ?? null;
}

/** The name of a guide or a fixed answer in the list of prepared answers. */
export const guideTopic = (id: string) => 'guide-' + id;
/** These words are in many questions, so they say little about what the driver means. */
const GENERAL = ['pay', 'ev', 'person', 'words', 'value', 'visit', 'save'];
const SHORT = 45; // letters

/** The prepared answer for a question, and whether it is surely the right one. */
export function route(text: string, open: string[]): { topic: string | null; sure: boolean } {
  const topic = matchTopic(text, open);
  const guide = matchGuide(text);
  const found = guide && open.includes(guideTopic(guide.id)) ? guideTopic(guide.id) : null;
  // Danger to people comes first and never waits for a network. Driving in the rain has its own guide.
  if (topic === 'safe') return { topic, sure: true };
  if (found && guide!.urgent && (topic !== 'rain' || /batter|ថ្ម/i.test(text))) return { topic: found, sure: true };
  if (topic === 'rain') return { topic, sure: true };
  // Only the driver's own records can say this, and we have them.
  if (topic === 'enough') return { topic, sure: true };
  if (found && guide!.sure) return { topic: found, sure: true };
  if (!topic || (found && GENERAL.includes(topic))) return { topic: found, sure: false };
  const line = plain(text);
  const special = new Set(WORDS.filter((x) => open.includes(x.id) && !GENERAL.includes(x.id) && x.words.test(line)).map((x) => x.id));
  // "Charge" alone can also mean where, how or how long.
  const clear = topic !== 'charge' || /cost|price|how much|ប៉ុន្មាន|ថ្លៃ/.test(line);
  return { topic, sure: clear && text.trim().length <= SHORT && !GENERAL.includes(topic) && special.size === 1 && (!found || guide!.id === 'chargeplace') };
}
