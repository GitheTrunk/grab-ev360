// Made from knowledge/*.md by `pnpm knowledge`. Do not edit: change the files there.
export interface Source { name: string; date: string; url: string } // date: YYYY, YYYY-MM, YYYY-MM-DD or empty when the page has none
interface Text { title: string; short: string; points: string[] }
export interface Guide { id: string; checked: string; urgent: boolean; sources: Source[]; words: { en: string[]; km: string[] }; en: Text; km: Text }

export const GUIDES: Guide[] = [
  {
    "id": "trialweek",
    "checked": "2026-12-30",
    "urgent": false,
    "sources": [
      {
        "name": "EV360 team checklist",
        "date": "2026-12-30",
        "url": ""
      }
    ],
    "words": {
      "en": [
        "what should i check",
        "what to check",
        "during the trial",
        "trial week",
        "use the trial",
        "test during",
        "first day",
        "how to use an ev",
        "how do i use"
      ],
      "km": [
        "ពិនិត្យអ្វី",
        "ក្នុងពេលសាកល្បង",
        "ពេលសាកល្បង",
        "ថ្ងៃដំបូង",
        "របៀបប្រើ"
      ]
    },
    "en": {
      "title": "What should I check during the free trial?",
      "short": "Drive it like a normal working day. Each evening, write down how many kilometres you drove, how much battery was left and what charging cost. Then compare that with what you spend on fuel now.",
      "points": [
        "Before you leave: ask the dealer to show you how to start, charge and lock it, and who to call if it stops.",
        "Day 1: stay close to home until you know how fast the battery goes down.",
        "Carry the passengers and goods you normally carry.",
        "Charge or swap where you really would after you buy it.",
        "Every evening, write down: km driven, battery left, charging cost.",
        "On the last day: was the range enough on your busiest day?"
      ]
    },
    "km": {
      "title": "តើខ្ញុំគួរពិនិត្យអ្វីខ្លះក្នុងពេលសាកល្បងដោយឥតគិតថ្លៃ?",
      "short": "បើកវាដូចថ្ងៃធ្វើការធម្មតា។ រៀងរាល់ល្ងាច សូមកត់ត្រាថាអ្នកបើកបានប៉ុន្មានគីឡូម៉ែត្រ ថ្មនៅសល់ប៉ុន្មាន និងការសាកចំណាយប៉ុន្មាន។ បន្ទាប់មក ប្រៀបធៀបវាជាមួយប្រាក់ដែលអ្នកចំណាយលើសាំង ឬហ្គាសឥឡូវនេះ។",
      "points": [
        "មុនចេញដំណើរ៖ សុំឱ្យអ្នកលក់បង្ហាញរបៀបបើក សាកថ្ម និងចាក់សោ ហើយត្រូវទូរស័ព្ទទៅអ្នកណាបើវារលត់។",
        "ថ្ងៃទី 1៖ បើកនៅជិតផ្ទះសិន រហូតដល់អ្នកដឹងថាថ្មចុះលឿនប៉ុណ្ណា។",
        "ដឹកអ្នកដំណើរ និងទំនិញដូចធម្មតា។",
        "សាក ឬប្តូរថ្មនៅកន្លែងដែលអ្នកនឹងប្រើពិតប្រាកដបន្ទាប់ពីទិញ។",
        "រៀងរាល់ល្ងាច សូមកត់ត្រា៖ គ.ម ដែលបានបើក ថ្មនៅសល់ ថ្លៃសាក។",
        "ថ្ងៃចុងក្រោយ៖ តើចម្ងាយគ្រប់គ្រាន់សម្រាប់ថ្ងៃដែលរវល់បំផុតរបស់អ្នកទេ?"
      ]
    }
  },
  {
    "id": "chargeplace",
    "checked": "2026-12-30",
    "urgent": false,
    "sources": [
      {
        "name": "Ministry of Economy and Finance and Open Development Cambodia",
        "date": "2025-07-01",
        "url": "https://data.opendevelopmentcambodia.net/dataset/electric-vehicle-ev-station-in-cambodia-2024"
      },
      {
        "name": "EV Cambodia, a charging software company",
        "date": "2026-11-26",
        "url": "https://www.ev-cambodia.com/blog/where-to-charge-ev-in-cambodia"
      },
      {
        "name": "Khmer Times",
        "date": "2025-07-07",
        "url": "https://www.khmertimeskh.com/501714035/cambodia-introduces-electricity-tariffs-for-ev-charging-stations/"
      }
    ],
    "words": {
      "en": [
        "map",
        "nearest",
        "near me",
        "where can i charge",
        "where to charge",
        "where do i charge",
        "where is the charg",
        "charging station",
        "charging point",
        "public charg",
        "charger near",
        "charge near",
        "unifycharge",
        "charge"
      ],
      "km": [
        "ផែនទី",
        "នៅជិតខ្ញុំ",
        "សាកនៅ",
        "សាកថ្មនៅ",
        "ស្ថានីយ៍សាក",
        "កន្លែងសាក",
        "សាកថ្ម"
      ]
    },
    "en": {
      "title": "Where can I charge?",
      "short": "Open the charging map here to see public stations near you. It uses an official list from 2025, so newer stations may be missing. The UnifyCharge app is newer. It is made by the Ministry of Mines and Energy, EDC and EAC, and listed 460 public charging machines on 15 September 2026, most of them in Phnom Penh. Many electric motorbikes also charge from a normal socket at home. Before you accept an offer, ask the dealer which plug your EV needs.",
      "points": [
        "UnifyCharge shows chargers from several companies in one place.",
        "Most are in Phnom Penh. Siem Reap and Sihanoukville have fewer.",
        "Price limit at public chargers: 1,050 riel per kWh for slow (AC) and 1,350 riel per kWh for fast (DC).",
        "The plugs our source names are for cars (CCS2 and GB/T). It does not say if a tuk-tuk or motorbike can use them, so ask first.",
        "Our charging map shows 103 stations from the official list of July 2025."
      ]
    },
    "km": {
      "title": "តើខ្ញុំអាចសាកថ្មនៅទីណា?",
      "short": "បើកផែនទីកន្លែងសាកថ្មនៅទីនេះ ដើម្បីមើលស្ថានីយ៍សាធារណៈនៅជិតអ្នក។ វាប្រើបញ្ជីផ្លូវការឆ្នាំ 2025 ដូច្នេះស្ថានីយ៍ថ្មីៗអាចមិនទាន់មាន។ កម្មវិធី UnifyCharge ថ្មីជាង ហើយបង្កើតដោយក្រសួងរ៉ែ និងថាមពល EDC និង EAC។ នៅថ្ងៃទី 15 ខែកញ្ញា ឆ្នាំ 2026 វាមានម៉ាស៊ីនសាកសាធារណៈ 460 ហើយភាគច្រើននៅភ្នំពេញ។ ម៉ូតូអគ្គិសនីជាច្រើនក៏អាចសាកពីព្រីភ្លើងធម្មតានៅផ្ទះដែរ។ មុនទទួលយកការផ្តល់ជូន សូមសួរអ្នកលក់ថា EV របស់អ្នកត្រូវការឌុយប្រភេទណា។",
      "points": [
        "UnifyCharge បង្ហាញកន្លែងសាករបស់ក្រុមហ៊ុនជាច្រើនក្នុងកន្លែងតែមួយ។",
        "ភាគច្រើននៅភ្នំពេញ។ សៀមរាប និងព្រះសីហនុ មានតិចជាង។",
        "តម្លៃអតិបរមានៅកន្លែងសាកសាធារណៈ៖ 1,050 រៀល ក្នុង 1 kWh សម្រាប់សាកយឺត (AC) និង 1,350 រៀល ក្នុង 1 kWh សម្រាប់សាកលឿន (DC)។",
        "ឌុយដែលប្រភពរបស់យើងរៀបរាប់ គឺសម្រាប់រថយន្ត (CCS2 និង GB/T)។ វាមិនបានប្រាប់ថា កង់បី ឬម៉ូតូអាចប្រើបានឬទេ ដូច្នេះសូមសួរមុន។",
        "ផែនទីរបស់យើងបង្ហាញស្ថានីយ៍ 103 ពីបញ្ជីផ្លូវការខែកក្កដា ឆ្នាំ 2025។"
      ]
    }
  },
  {
    "id": "chargesafe",
    "checked": "2026-12-30",
    "urgent": false,
    "sources": [
      {
        "name": "London Fire Brigade",
        "date": "",
        "url": "https://www.london-fire.gov.uk/safety/e-bikes-and-e-scooters/how-to-charge-e-bikes-and-e-scooters-safely/"
      },
      {
        "name": "Fire and Rescue NSW, Australia",
        "date": "",
        "url": "https://www.fire.nsw.gov.au/escooter"
      },
      {
        "name": "Cheshire Fire and Rescue Service",
        "date": "",
        "url": "https://www.cheshirefire.gov.uk/your-safety/home-safety/fire-safety-in-the-home/e-bikes/"
      }
    ],
    "words": {
      "en": [
        "charge at home",
        "charge it at home",
        "charging at home",
        "home charging",
        "charge safely",
        "safe to charge",
        "charge overnight",
        "overnight",
        "while i sleep",
        "extension",
        "socket",
        "another charger",
        "other charger",
        "cheap charger"
      ],
      "km": [
        "នៅផ្ទះពេលយប់",
        "សាកថ្មនៅផ្ទះពេលយប់",
        "សាកថ្មពេលយប់",
        "សាកនៅផ្ទះ",
        "សាកថ្មនៅផ្ទះ",
        "សាកពេលយប់",
        "សាកពេញមួយយប់",
        "ពេលគេង",
        "ពេលដេក",
        "ព្រីភ្លើង",
        "ឆ្នាំងសាក",
        "សាកដោយសុវត្ថិភាព"
      ]
    },
    "en": {
      "title": "How do I charge safely at home?",
      "short": "Use the charger that came with the EV, on a hard floor, away from your bed and the way out. Do not charge while you sleep, and unplug when it is full. Ask the dealer first if your EV can charge at home: some use battery swapping instead.",
      "points": [
        "Use only the charger the maker supplied. A plug that fits can still be the wrong charger.",
        "Let the battery cool down after driving before you charge it.",
        "Do not cover the battery or the charger.",
        "Do not use an extension lead.",
        "Do not charge while you sleep or are away, and unplug when it is full.",
        "Keep it away from the door and stairs, so you can get out if something goes wrong."
      ]
    },
    "km": {
      "title": "តើខ្ញុំសាកថ្មនៅផ្ទះដោយសុវត្ថិភាពយ៉ាងណា?",
      "short": "ប្រើឆ្នាំងសាកដែលមកជាមួយ EV ដាក់លើកម្រាលរឹង ឆ្ងាយពីគ្រែ និងផ្លូវចេញ។ កុំសាកពេលអ្នកគេង ហើយដកឌុយចេញពេលថ្មពេញ។ សូមសួរអ្នកលក់មុនថា EV របស់អ្នកអាចសាកនៅផ្ទះបានឬទេ ព្រោះខ្លះប្រើការប្តូរថ្មជំនួស។",
      "points": [
        "ប្រើតែឆ្នាំងសាកដែលអ្នកផលិតផ្តល់ឱ្យ។ ឌុយដែលដោតចូល អាចនៅតែជាឆ្នាំងសាកខុស។",
        "ទុកឱ្យថ្មត្រជាក់សិនបន្ទាប់ពីបើកបរ មុននឹងសាក។",
        "កុំគ្របថ្ម ឬឆ្នាំងសាក។",
        "កុំប្រើខ្សែភ្លើងបន្ត។",
        "កុំសាកពេលអ្នកគេង ឬមិននៅផ្ទះ ហើយដកឌុយចេញពេលថ្មពេញ។",
        "ដាក់ឱ្យឆ្ងាយពីទ្វារ និងជណ្តើរ ដើម្បីអ្នកអាចចេញបានបើមានបញ្ហា។"
      ]
    }
  },
  {
    "id": "danger",
    "checked": "2026-12-30",
    "urgent": true,
    "sources": [
      {
        "name": "Fire and Rescue NSW, Australia",
        "date": "",
        "url": "https://www.fire.nsw.gov.au/escooter"
      },
      {
        "name": "South Yorkshire Fire and Rescue",
        "date": "",
        "url": "https://www.syfire.gov.uk/safety-advice/safety-in-the-home/batteries"
      },
      {
        "name": "UK Foreign Office, emergency numbers in Cambodia",
        "date": "",
        "url": "https://www.gov.uk/foreign-travel-advice/cambodia/getting-help"
      }
    ],
    "words": {
      "en": [
        "in the rain",
        "when it rains",
        "rainy",
        "rain damage",
        "flood",
        "water",
        "wet",
        "fire",
        "smok",
        "burn",
        "explode",
        "swollen",
        "swelling",
        "leaking",
        "overheat",
        "too hot",
        "hot battery",
        "battery is hot",
        "battery gets hot",
        "danger",
        "dangerous"
      ],
      "km": [
        "ពេលភ្លៀង",
        "ត្រូវភ្លៀង",
        "ទឹកភ្លៀង",
        "រដូវវស្សា",
        "ទឹកជំនន់",
        "លិចទឹក",
        "ចូលទឹក",
        "សើម",
        "ឆេះ",
        "ផ្សែង",
        "ផ្ទុះ",
        "ប៉ោង",
        "ថ្មក្តៅ",
        "ថ្មគ្រោះថ្នាក់"
      ]
    },
    "en": {
      "title": "What if the battery gets wet, hot or damaged?",
      "short": "Stop using it and do not charge it. A battery that was under water, or that is swollen, leaking, cracked, smoking or too hot, can catch fire. If there is smoke or fire, get everyone away and call the fire service on 118. If not, call the dealer. For normal rain, ask the dealer what your model can take: I have no data on that.",
      "points": [
        "Danger signs: swollen, leaking, cracked or dented, very hot, smoke, or it was under water.",
        "Do not use it and do not charge it, even if it still works.",
        "If there is no smoke or heat, keep it outside, at least 3 metres from buildings and things that burn.",
        "Smoke or fire: move away and call 118.",
        "Ask the dealer how deep the water may be for your model, and if rain damage is covered."
      ]
    },
    "km": {
      "title": "ចុះបើថ្មសើម ក្តៅ ឬខូច?",
      "short": "ឈប់ប្រើ ហើយកុំសាកវា។ ថ្មដែលលិចទឹក ឬប៉ោង លេចធ្លាយ ប្រេះ មានផ្សែង ឬក្តៅខ្លាំង អាចឆេះបាន។ បើមានផ្សែង ឬភ្លើង សូមនាំមនុស្សទាំងអស់ចេញឱ្យឆ្ងាយ ហើយហៅអគ្គិភ័យលេខ 118។ បើគ្មានទេ សូមទូរស័ព្ទទៅអ្នកលក់។ ចំពោះភ្លៀងធម្មតា សូមសួរអ្នកលក់ថាម៉ូដែលរបស់អ្នកធន់បានប៉ុណ្ណា ព្រោះខ្ញុំមិនមានទិន្នន័យទេ។",
      "points": [
        "សញ្ញាគ្រោះថ្នាក់៖ ប៉ោង លេចធ្លាយ ប្រេះ ឬបុប ក្តៅខ្លាំង មានផ្សែង ឬធ្លាប់លិចទឹក។",
        "កុំប្រើ និងកុំសាកវា ទោះបីវានៅដំណើរការក៏ដោយ។",
        "បើគ្មានផ្សែង ឬកម្តៅ សូមទុកវានៅខាងក្រៅ យ៉ាងតិច 3 ម៉ែត្រពីអគារ និងរបស់ដែលងាយឆេះ។",
        "មានផ្សែង ឬភ្លើង៖ ចេញឱ្យឆ្ងាយ ហើយហៅលេខ 118។",
        "សួរអ្នកលក់ថា ម៉ូដែលរបស់អ្នកអាចឆ្លងទឹកជម្រៅប៉ុណ្ណា និងតើការខូចដោយសារភ្លៀងមានធានាឬទេ។"
      ]
    }
  },
  {
    "id": "swap",
    "checked": "2026-12-30",
    "urgent": false,
    "sources": [
      {
        "name": "ONiON, the maker",
        "date": "",
        "url": "https://en.onionev.com/T1Aplus"
      },
      {
        "name": "ONiON EV app",
        "date": "",
        "url": "https://play.google.com/store/apps/details?id=com.onionev.userapp"
      },
      {
        "name": "World Bank, roadmap for electric mobility in Cambodia",
        "date": "2024",
        "url": "https://documents1.worldbank.org/curated/en/099031924073537111/pdf/P17690614457da0e71a4501e8dcdea2d59d.pdf"
      }
    ],
    "words": {
      "en": [
        "swap",
        "swap the battery",
        "swap a battery",
        "swap my battery",
        "swapping",
        "change the battery",
        "exchange the battery",
        "exchange battery",
        "onion station"
      ],
      "km": [
        "ប្តូរថ្ម",
        "ដូរថ្ម",
        "ស្ថានីយ៍ប្តូរ"
      ]
    },
    "en": {
      "title": "What is battery swapping?",
      "short": "You give an empty battery to a station and drive away with a full one. ONiON says it takes less than 5 minutes for its tuk-tuks. A World Bank study counted $3 for one swap in 2024, so check today's price in the ONiON app. Swapping is fast, but charging at home is usually cheaper for each kilometre.",
      "points": [
        "It works only for EVs made for it, and only at that company's stations.",
        "The ONiON app shows its stations, how many batteries they have and the swap price.",
        "The World Bank counted about $0.03 per km with swapping in 2024. LPG was about $0.017 per km.",
        "Ask the dealer: can this EV swap, charge at home, or both?"
      ]
    },
    "km": {
      "title": "តើការប្តូរថ្មជាអ្វី?",
      "short": "អ្នកឱ្យថ្មអស់ទៅស្ថានីយ៍ ហើយយកថ្មពេញបន្តដំណើរ។ ONiON និយាយថា វាចំណាយពេលតិចជាង 5 នាទីសម្រាប់កង់បីរបស់ខ្លួន។ ការសិក្សារបស់ធនាគារពិភពលោកឆ្នាំ 2024 គិត $3 សម្រាប់ការប្តូរម្តង ដូច្នេះសូមមើលតម្លៃថ្ងៃនេះក្នុងកម្មវិធី ONiON។ ការប្តូរថ្មលឿន ប៉ុន្តែការសាកនៅផ្ទះជាធម្មតាថោកជាងសម្រាប់មួយគីឡូម៉ែត្រ។",
      "points": [
        "វាប្រើបានតែជាមួយ EV ដែលផលិតសម្រាប់វា និងនៅស្ថានីយ៍របស់ក្រុមហ៊ុននោះប៉ុណ្ណោះ។",
        "កម្មវិធី ONiON បង្ហាញស្ថានីយ៍ ចំនួនថ្មដែលមាន និងតម្លៃប្តូរ។",
        "ធនាគារពិភពលោកគិតប្រហែល $0.03 ក្នុង 1 គ.ម សម្រាប់ការប្តូរថ្ម ក្នុងឆ្នាំ 2024។ ហ្គាស LPG គឺប្រហែល $0.017 ក្នុង 1 គ.ម។",
        "សួរអ្នកលក់៖ តើ EV នេះអាចប្តូរថ្ម សាកនៅផ្ទះ ឬទាំងពីរ?"
      ]
    }
  },
  {
    "id": "battery",
    "checked": "2026-12-30",
    "urgent": false,
    "sources": [
      {
        "name": "World Bank, roadmap for electric mobility in Cambodia",
        "date": "2024",
        "url": "https://documents1.worldbank.org/curated/en/099031924073537111/pdf/P17690614457da0e71a4501e8dcdea2d59d.pdf"
      }
    ],
    "words": {
      "en": [
        "battery",
        "batteries",
        "warranty",
        "guarantee",
        "repair",
        "break down",
        "breaks down",
        "broke",
        "broken",
        "service"
      ],
      "km": [
        "ថ្ម",
        "អាគុយ",
        "ការធានា",
        "ធានា",
        "ជួសជុល",
        "ខូច",
        "ថែទាំ"
      ]
    },
    "en": {
      "title": "How long does the battery last?",
      "short": "It depends on the model. For electric motorbikes, a World Bank study counted one new battery at about $500 in year 5 of 8. That is a planning number, not a promise. I have no warranty data for the EVs here, so ask the dealer how many years or kilometres the battery is covered.",
      "points": [
        "Ask the dealer how many years or kilometres the battery is covered, and what is not covered.",
        "Ask what a new battery costs today, and who repairs it.",
        "For motorbikes, the World Bank counted one new battery at about $500 over 8 years.",
        "With battery swapping, the study counted no new battery for the driver."
      ]
    },
    "km": {
      "title": "តើថ្មប្រើបានយូរប៉ុណ្ណា?",
      "short": "វាអាស្រ័យលើម៉ូដែល។ សម្រាប់ម៉ូតូអគ្គិសនី ការសិក្សារបស់ធនាគារពិភពលោកគិតថ្មថ្មីមួយ តម្លៃប្រហែល $500 នៅឆ្នាំទី 5 ក្នុងរយៈពេល 8 ឆ្នាំ។ នេះជាចំនួនសម្រាប់គណនា មិនមែនជាការសន្យាទេ។ ខ្ញុំមិនមានទិន្នន័យអំពីការធានារបស់ EV នៅទីនេះទេ ដូច្នេះសូមសួរអ្នកលក់ថា ថ្មធានាប៉ុន្មានឆ្នាំ ឬប៉ុន្មានគីឡូម៉ែត្រ។",
      "points": [
        "សួរអ្នកលក់ថា ថ្មធានាប៉ុន្មានឆ្នាំ ឬប៉ុន្មានគីឡូម៉ែត្រ និងអ្វីដែលមិនធានា។",
        "សួរថា ថ្មថ្មីថ្លៃប៉ុន្មានថ្ងៃនេះ និងអ្នកណាជួសជុល។",
        "សម្រាប់ម៉ូតូ ធនាគារពិភពលោកគិតថ្មថ្មីមួយ តម្លៃប្រហែល $500 ក្នុងរយៈពេល 8 ឆ្នាំ។",
        "បើប្រើការប្តូរថ្ម ការសិក្សាមិនគិតថ្មថ្មីសម្រាប់អ្នកបើកបរទេ។"
      ]
    }
  },
  {
    "id": "fuelprice",
    "checked": "2026-12-30",
    "urgent": false,
    "sources": [
      {
        "name": "Cambodia Dispatch, prices set by the Ministry of Commerce",
        "date": "2026-12",
        "url": "https://cambodiadispatch.com/trade/cambodia-fuel-imports-supply-singapore-malaysia/"
      },
      {
        "name": "World Bank, roadmap for electric mobility in Cambodia",
        "date": "2024",
        "url": "https://documents1.worldbank.org/curated/en/099031924073537111/pdf/P17690614457da0e71a4501e8dcdea2d59d.pdf"
      }
    ],
    "words": {
      "en": [
        "petrol price",
        "price of petrol",
        "petrol today",
        "fuel price",
        "price of fuel",
        "gasoline price",
        "litre",
        "liter",
        "lpg",
        "gas tuk",
        "on gas",
        "use gas",
        "diesel",
        "always cheaper",
        "really cheaper",
        "is an ev cheaper"
      ],
      "km": [
        "តម្លៃសាំង",
        "សាំងថ្ងៃនេះ",
        "សាំងមួយលីត្រ",
        "លីត្រ",
        "ហ្គាស",
        "ម៉ាស៊ូត",
        "ថោកជាងពិត"
      ]
    },
    "en": {
      "title": "Is an EV always cheaper than petrol or LPG?",
      "short": "Not always. Petrol was set at 3,900 riel a litre for 21 December 2026 to 1 January 2027. If your tuk-tuk runs on LPG and the EV uses battery swapping, a World Bank study found the EV costs more over 8 years. Charging at home is much cheaper than swapping. Check your own numbers under \"Your savings\".",
      "points": [
        "Petrol (regular): 3,900 riel a litre from 21 December 2026 to 1 January 2027. The Ministry of Commerce changes it often.",
        "The World Bank compared tuk-tuks in 2024: LPG cost about $487 a year and battery swapping about $930, for 31,000 km.",
        "The same study counted less service for the EV: $75 a year instead of $120.",
        "Charging at home can cost a little over $0.01 per km, the study says, for a tuk-tuk with an 8 kWh battery.",
        "So ask yourself: do you use petrol or LPG now, and can you charge at home?"
      ]
    },
    "km": {
      "title": "តើ EV ថោកជាងសាំង ឬហ្គាសជានិច្ចទេ?",
      "short": "មិនមែនជានិច្ចទេ។ សាំងត្រូវបានកំណត់ 3,900 រៀលក្នុងមួយលីត្រ ពីថ្ងៃទី 21 ខែធ្នូ ឆ្នាំ 2026 ដល់ថ្ងៃទី 1 ខែមករា ឆ្នាំ 2027។ បើកង់បីរបស់អ្នកប្រើហ្គាស LPG ហើយ EV ប្រើការប្តូរថ្ម ការសិក្សារបស់ធនាគារពិភពលោកបានរកឃើញថា EV ចំណាយច្រើនជាងក្នុងរយៈពេល 8 ឆ្នាំ។ ការសាកនៅផ្ទះថោកជាងការប្តូរថ្មច្រើន។ សូមមើលចំនួនផ្ទាល់របស់អ្នកក្នុង «ការសន្សំរបស់អ្នក»។",
      "points": [
        "សាំងធម្មតា៖ 3,900 រៀលក្នុងមួយលីត្រ ពីថ្ងៃទី 21 ខែធ្នូ ឆ្នាំ 2026 ដល់ថ្ងៃទី 1 ខែមករា ឆ្នាំ 2027។ ក្រសួងពាណិជ្ជកម្មផ្លាស់ប្តូរវាញឹកញាប់។",
        "ធនាគារពិភពលោកប្រៀបធៀបកង់បីក្នុងឆ្នាំ 2024៖ ហ្គាស LPG ប្រហែល $487 ក្នុងមួយឆ្នាំ និងការប្តូរថ្មប្រហែល $930 សម្រាប់ 31,000 គ.ម។",
        "ការសិក្សាដដែលគិតថ្លៃថែទាំ EV តិចជាង៖ $75 ក្នុងមួយឆ្នាំ ជំនួសឱ្យ $120។",
        "ការសាកនៅផ្ទះអាចចំណាយលើស $0.01 បន្តិចក្នុង 1 គ.ម សម្រាប់កង់បីដែលមានថ្ម 8 kWh នេះបើតាមការសិក្សា។",
        "ដូច្នេះ សូមសួរខ្លួនឯង៖ ឥឡូវអ្នកប្រើសាំង ឬហ្គាស ហើយតើអ្នកអាចសាកនៅផ្ទះបានទេ?"
      ]
    }
  },
  {
    "id": "market",
    "checked": "2026-12-30",
    "urgent": false,
    "sources": [
      {
        "name": "ONiON, the maker",
        "date": "",
        "url": "https://en.onionev.com/T1Aplus"
      },
      {
        "name": "VOD English",
        "date": "2022",
        "url": "https://vodenglish.news/cambodia-built-onion-electric-tuk-tuks-hit-speed-bumps/"
      },
      {
        "name": "Cambodianess, numbers from the Ministry of Public Works and Transport",
        "date": "2026",
        "url": "https://www.cambodianess.com/index.php/article/growing-ev-market-highlights-need-for-chargers-and-longer-ranges"
      }
    ],
    "words": {
      "en": [
        "onion",
        "t1",
        "real ev",
        "real tuk",
        "which ev can i buy",
        "sold in cambodia",
        "on the market",
        "market price",
        "brand",
        "how many ev",
        "how many people",
        "other drivers use",
        "popular"
      ],
      "km": [
        "ONiON",
        "លក់នៅកម្ពុជា",
        "លើទីផ្សារ",
        "តម្លៃទីផ្សារ",
        "ម៉ាក",
        "មាន EV ប៉ុន្មាន",
        "អ្នកផ្សេងប្រើ"
      ]
    },
    "en": {
      "title": "Which electric tuk-tuks are sold in Cambodia?",
      "short": "One example is the ONiON T1A+. Its maker lists $4,899, up to 110 km on a full charge, 52 km/h and seats for 4 passengers. In 2022, drivers of its older model said the real range was clearly lower than promised. It is not in EV360: the EVs you see here are test data.",
      "points": [
        "ONiON T1A+, numbers from the maker: $4,899, up to 110 km, 52 km/h, battery 8.2 kWh, 4 passengers.",
        "It can charge at home or swap its battery. The maker says a full charge at home costs about 10,500 riel.",
        "Real range is often lower than the maker's number. Try the EV on your normal day before you decide.",
        "In May 2026 Cambodia had 741 registered electric three-wheelers and 4,232 electric motorbikes.",
        "We have checked only this one model so far. Ask dealers about others."
      ]
    },
    "km": {
      "title": "តើកង់បីអគ្គិសនីម៉ាកណាខ្លះដែលមានលក់នៅកម្ពុជា?",
      "short": "ឧទាហរណ៍មួយគឺ ONiON T1A+។ អ្នកផលិតដាក់តម្លៃ $4,899 បើកបានរហូតដល់ 110 គ.ម ពេលសាកពេញ ល្បឿន 52 គ.ម/ម៉ោង និងកន្លែងអង្គុយសម្រាប់អ្នកដំណើរ 4 នាក់។ នៅឆ្នាំ 2022 អ្នកបើកបរម៉ូដែលចាស់របស់វានិយាយថា ចម្ងាយពិតតិចជាងការសន្យាច្រើន។ វាមិនមានក្នុង EV360 ទេ៖ EV ដែលអ្នកឃើញនៅទីនេះជាទិន្នន័យសាកល្បង។",
      "points": [
        "ONiON T1A+ តាមអ្នកផលិត៖ $4,899 រហូតដល់ 110 គ.ម ល្បឿន 52 គ.ម/ម៉ោង ថ្ម 8.2 kWh អ្នកដំណើរ 4 នាក់។",
        "វាអាចសាកនៅផ្ទះ ឬប្តូរថ្ម។ អ្នកផលិតនិយាយថា ការសាកពេញម្តងនៅផ្ទះចំណាយប្រហែល 10,500 រៀល។",
        "ចម្ងាយពិតជារឿយៗតិចជាងចំនួនរបស់អ្នកផលិត។ សូមសាកល្បង EV ក្នុងថ្ងៃធ្វើការធម្មតារបស់អ្នក មុនពេលសម្រេចចិត្ត។",
        "នៅខែឧសភា ឆ្នាំ 2026 កម្ពុជាមានយានយន្តកង់បីអគ្គិសនីចុះបញ្ជី 741 និងម៉ូតូអគ្គិសនី 4,232។",
        "រហូតមកដល់ពេលនេះ យើងបានផ្ទៀងផ្ទាត់តែម៉ូដែលមួយនេះទេ។ សូមសួរអ្នកលក់អំពីម៉ូដែលផ្សេង។"
      ]
    }
  },
  {
    "id": "register",
    "checked": "2026-12-30",
    "urgent": false,
    "sources": [
      {
        "name": "Ministry of Public Works and Transport",
        "date": "",
        "url": "https://mpwt.gov.kh/en/public-services/vehicle-registration"
      }
    ],
    "words": {
      "en": [
        "register",
        "registration",
        "number plate",
        "plate number",
        "licence plate",
        "license plate"
      ],
      "km": [
        "ចុះបញ្ជី",
        "ស្លាកលេខ",
        "ផ្លាកលេខ"
      ]
    },
    "en": {
      "title": "Do I have to register the EV?",
      "short": "Yes. In Cambodia all vehicles must be registered. For motorbikes and tuk-tuks the fee is 40,000 riel, and you can do it at a motor dealer, the provincial transport department or a district One Window office. For cars it is 125,000 riel, online. Ask the dealer if they do this for you.",
      "points": [
        "Motorbikes and three-wheelers: 40,000 riel. You get the number plate at once.",
        "Cars: 125,000 riel at vehicle.mpwt.gov.kh, and more if you choose your own number.",
        "EV360 does not register the EV. Agree with the dealer who does it and who pays."
      ]
    },
    "km": {
      "title": "តើខ្ញុំត្រូវចុះបញ្ជី EV ទេ?",
      "short": "ត្រូវ។ នៅកម្ពុជា យានយន្តទាំងអស់ត្រូវចុះបញ្ជី។ សម្រាប់ម៉ូតូ និងកង់បី ថ្លៃសេវាគឺ 40,000 រៀល ហើយអ្នកអាចធ្វើនៅកន្លែងលក់យានយន្ត មន្ទីរសាធារណការ និងដឹកជញ្ជូនខេត្ត ឬការិយាល័យច្រកចេញចូលតែមួយនៅខណ្ឌ ឬស្រុក។ សម្រាប់រថយន្តគឺ 125,000 រៀល តាមអនឡាញ។ សូមសួរអ្នកលក់ថាតើគេធ្វើជូនអ្នកឬទេ។",
      "points": [
        "ម៉ូតូ និងយានយន្តកង់បី៖ 40,000 រៀល។ អ្នកទទួលបានស្លាកលេខភ្លាមៗ។",
        "រថយន្ត៖ 125,000 រៀល នៅ vehicle.mpwt.gov.kh ហើយថ្លៃជាងនេះបើអ្នកជ្រើសលេខខ្លួនឯង។",
        "EV360 មិនចុះបញ្ជី EV ទេ។ សូមព្រមព្រៀងជាមួយអ្នកលក់ថា អ្នកណាធ្វើ និងអ្នកណាបង់ប្រាក់។"
      ]
    }
  }
];
