import { CreditCard, Gauge, RefreshCw, Repeat, ShieldCheck, Wallet, type LucideIcon, Calendar, CloudRain } from '@/assets/icons';

export interface Topic { id: string; group: 'ev' | 'money'; icon: LucideIcon; title: string; detail: string; steps: [string, string][]; warning?: string }

/** The EV guide and the help texts. English is the key; the Khmer lines are in locales/i18n.km.ts. */
export const TOPICS: Topic[] = [
  { id: 'swap', group: 'ev', icon: RefreshCw, title: 'Swap a battery', detail: 'Five steps, a few minutes', warning: 'Do not use a battery that is wet, hot, swollen or broken.', steps: [
    ['Find a station', 'Go before the battery is almost empty.'],
    ['Turn off the vehicle', 'Put on the brake and take out the key.'],
    ['Put in the empty battery', 'Use an open slot until it clicks.'],
    ['Take a full battery', 'Hold it with two hands. It is heavy.'],
    ['Check the screen', 'Drive only when it shows a full battery.'],
  ] },
  { id: 'range', group: 'ev', icon: Gauge, title: 'Go further on one battery', detail: 'Plan your working day', steps: [
    ['Start with a full battery', 'Charge or swap in the evening or before work.'],
    ['Use your lunch break', 'Do not wait until the battery is almost empty.'],
    ['Drive smoothly', 'Fast starts and high speed use more power.'],
    ['Check your tyres', 'Soft tyres use more power.'],
    ['Plan for heavy loads', 'Bags, hills and passengers shorten your range.'],
  ] },
  { id: 'safe', group: 'ev', icon: ShieldCheck, title: 'Stay safe', detail: 'If you see smoke or smell burning', warning: 'Use only the charger or the station that your dealer approves.', steps: [
    ['Stop and turn it off', 'Move away from cars and buildings.'],
    ['Get everyone out', 'Stay far from the vehicle.'],
    ['Call the fire service, 118', 'Tell them it is a battery fire.'],
    ['Do not touch the battery', 'It can start to burn again later.'],
    ['Call your dealer', 'Do not drive it before they check it.'],
  ] },
  { id: 'rain', group: 'ev', icon: CloudRain, title: 'Rain and floods', detail: 'When to stop driving', warning: 'Do not turn on an EV that was under water.', steps: [
    ['Slow down', 'Wet roads need more space to stop.'],
    ['Do not drive in deep water', 'Turn around if you cannot see the road.'],
    ['Keep the plug dry', 'Never charge or swap with wet hands.'],
    ['After a flood', 'Turn it off and call your dealer before you use it.'],
  ] },
  { id: 'visit', group: 'money', icon: Calendar, title: 'Your dealer visit', detail: 'What to bring and what we check', steps: [
    ['Book a time', 'Choose a time that the dealer opened.'],
    ['Bring your things', 'Your vehicle, all keys, vehicle card, ID card and loan paper.'],
    ['The dealer checks it', 'Papers, loan, engine, body and wheels.'],
    ['You get a final offer', 'You can say no and pay nothing.'],
    ['Come back for your EV', 'Leave your old vehicle and take the new one.'],
  ] },
  { id: 'words', group: 'money', icon: Repeat, title: 'Trade-in or resell?', detail: 'What the words mean', steps: [
    ['Trade-in', 'The value of your old vehicle goes to your new EV. You do not get cash.'],
    ['Resell', 'You sell a vehicle and get money. You do not buy an EV.'],
    ['In EV360 now', 'We do trade-in only.'],
  ] },
  { id: 'repayments', group: 'money', icon: Wallet, title: 'Repayments', detail: 'Pay early, late or each day', warning: 'EV360 never asks for your PIN by phone or message.', steps: [
    ['Principal and interest', 'Principal lowers what you owe. Interest is the cost of borrowing.'],
    ['Pay a little each day', 'A part of your day goes to this month’s payment.'],
    ['Pay early', 'Pay more or pay everything. You save interest.'],
    ['Need more time?', 'Ask before the payment day.'],
    ['Keep your receipts', 'Every payment has a receipt number.'],
  ] },
  { id: 'khqr', group: 'money', icon: CreditCard, title: 'Pay with KHQR', detail: 'Use any bank app safely', warning: 'If the code stops working, get a new one. Never pay the same code twice.', steps: [
    ['Show the code', 'Choose KHQR when you pay.'],
    ['Open your bank app', 'Use the button, or scan with another phone.'],
    ['Check the name and amount', 'They must be the same as in EV360.'],
    ['Confirm in your bank app', 'EV360 shows your receipt.'],
  ] },
];
