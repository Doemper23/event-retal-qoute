// ETELE Cinema – alapértelmezett adatkészlet.
// MINDEN érték szerkeszthető az alkalmazás „Adatok” fülén; ez csak a kiinduló állapot.
//
// Koordináták: méterben, felülnézetből (x = kelet, y = dél), a 6. emeleti alaprajz keretében.
// A körvonalak az alaprajzi PDF-ek vektoros adataiból származnak (lásd geometry.js).
import { GEO } from './geometry.js';

// Ülésrend-jelölések: '.' üres hely, S normál, L kanapé/páros (világoskék),
// W kerekesszékes, P prémium (lila), R prémium első sor (piros), X zárolt / nem értékesíthető (fekete)
export const DEFAULT_SEAT_TYPES = [
  { code: 'S', name: 'Normál ülőhely', color: '#2563b0', counts: true },
  { code: 'L', name: 'Páros / kanapé ülőhely', color: '#7099cc', counts: true },
  { code: 'W', name: 'Kerekesszékes hely', color: '#f2f2f2', counts: true },
  { code: 'P', name: 'Prémium fotel', color: '#7e60a0', counts: true },
  { code: 'R', name: 'Prémium első sor', color: '#c0504d', counts: true },
  { code: 'X', name: 'Zárolt / más teremrészhez tartozik', color: '#1a1a1a', counts: false },
];

const rep = (s, n) => Array(n).fill(s);

// Hall 1 (5.jpg) – sorok 1–10; a 11–13. sor a 11-es galéria (14.jpg)
const MAP_H1 = [
  '..SSSSSSSLLSLLSSSSWW...',
  '..SSSSSSSSSSSLLSSSSSS..',
  '..SSSSSSLLSSSSSSSSSSS..',
  '..SSSSSSSSSSSSSLLSSSS..',
  '..SSSSLLSSSSSSSSSSSSS..',
  '..SSSSSSSSSSSSSSSLLSS..',
  '..SSLLSSSSSSSSSSSSSSS..',
  '..SSSSSSSSSSSSSSSSSLL..',
  '..LLSSSSSSSSSSSSSSSSS..',
  'LLSSSSLLSSSSSSSSSSSSSLL',
];
const MAP_G11 = [
  'SSSS...LLSSSSLL....SSSS',
  'SSSS...SSSSSSSS....SSSS',
  'LLSS...............WWLL',
];
// Hall 2 (6.jpg) – sorok 1–13; a 14–16. sor a 12-es galéria (15.jpg)
const MAP_H2 = [
  '..SSSSSSSSSSSSSSSSSWW.........',
  ...rep('..SSSSSSSSSSSSSSSSSSSS........', 6),
  '..SSSSSSSSSSSSSSSSSSSS....XXXX',
  ...rep('..SSSSSSSSSSSSSSSSSSSS....LLLL', 4),
  'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
];
const MAP_G12 = [
  '..SSSSS....SSSSSSSSLL..SSSS...',
  '..LLSSSSSSS........LLSSSSSS...',
];
const MAP_H3 = ['...WWSSSSSSS..', ...rep('..SSSSSSSSSS..', 5), 'LLSSSSSSSSSSLL'];
const MAP_H4 = [
  '..WWSSSSSSSSSSSS.....',
  '..SSSSSSLLSSSSSSSS...',
  '..SSSSSSSSSSSSSSSS...',
  '.SSSSSSSLLSSSSSSSS...',
  '.SSSSSSSSSSSSSSSSS...',
  'LLSSSSSSLLSSSSSSSS...',
  'SSSSSSSSSSSSSSSSSS...',
  'SSSSLLSSSSSSSLLSSSS..',
  'SSLLSSSSSSSSSSSLLSS..',
  ...rep('LLSSSSSSSSSSSSSSSLL..', 3),
  'SSSSSSSSSSSSSSSSSSSSS',
];
const MAP_H5 = [
  '..SSLLSSSWWSSSLL.....',
  '..SSSSSSSSLLSSSSSS...',
  '..SSSSLLSSSSLLSSSS...',
  '..SSSSLLSSSSSLLSSSS..',
  '..SSSSSSSSLLSSSSSSSS.',
  '..SSSSLLSSSSSSLLSSSS.',
  '..SSLLSSSSSSSSSSSLLSS',
  '..SSLLSSSSSSSSSSSLLSS',
  ...rep('..LLSSSSSSSSSSSSSSSLL', 3),
  'SSLLSSSSSSSSSSSSSSSLL',
];
const MAP_H6 = ['.WWLLSSSSSLL.', ...rep('.LLSSSSSSSSLL', 3), '.LLSSSSSSLL..', 'SSSSSSSSSSSS.'];
const MAP_H7 = ['..LLSSSSSWW.', ...rep('..SSSSSSSSSS', 4), 'LLSSSSSSSSLL'];
const MAP_H8 = ['WWSSSSSLL...', ...rep('SSSSSSSSSS..', 5), 'LLSSSSSSSSLL'];
// 9-es terem: nem volt hozzá teremkép -> HELYŐRZŐ ülésrend, pontosítandó
const MAP_H9 = ['..WWSSSSSSSS..', ...rep('..SSSSSSSSSS..', 5), 'SSSSSSSSSSSSSS'];
const MAP_H13 = [
  'RRRRRR..........',
  'LLPPPPP..PPPPPLL',
  'LLPPPPP..PPPPPLL',
  'LLLLLPP..PPLLLLL',
  'LLLPPLL..LLPPLLL',
  '.LLLLLP..PLLLLL.',
  '..XXXXXXXXXXXX..',
];
const MAP_H16 = [...rep('.SSSSSSSSS...', 2), '.SSSSSSSSSLL.', 'SSSSSSSSLL...'];
const MAP_H17 = [...rep('..SSSSSSSS..', 4), 'LLSSSSSSSSLL'];
const MAP_H18 = [...rep('.SSSSSSSS', 4), 'LLSSSSSLL'];
const MAP_H19 = [...rep('..SSSSSSSSSSS..', 4), 'LLSSSSLLSSSSSLL'];

const D = (id) => GEO.doors[id] || [];
const svc = (id, name, level, area, polys, noWalls = false) => ({
  id, name, type: 'service', level, area, polys, noWalls, height: 2.6, standing: 0, seated: 0,
  pricing: { hourly: 0, dayRate: 0, minHours: 0 }, notes: 'Nem bérelhető kiszolgáló tér.',
});

const hall = (o) => ({
  type: 'hall',
  height: 4.2,
  rake: 0.32,
  screen: 'N',
  standing: 0,
  seated: 0,
  pricing: { hourly: 150000, dayRate: 0, minHours: 2 },
  notes: '',
  ...o,
});

export const DEFAULT_DATA = {
  version: 2,
  settings: {
    venueName: 'ETELE Cinema',
    companyName: 'ETELE Cinema – Rendezvények',
    address: '1119 Budapest, Etele tér (Etele Plaza)',
    contactName: '',
    email: '',
    phone: '',
    website: '',
    currency: 'Ft',
    vatPct: 27,
    quotePrefix: 'ETC',
    validityDays: 14,
    dayThresholdHours: 8,
    prepRatePct: 50,
    defaultSetupHours: 2,
    priceNote: 'FIGYELEM: az árak MINTAÉRTÉKEK – az Adatok fülön frissítendők.',
    terms:
      'Az ajánlat a megadott érvényességi időn belül, a helyszínek szabad kapacitásának függvényében érvényes.\n' +
      'A foglalás a szerződés aláírásával és az előleg beérkezésével válik véglegessé.\n' +
      'Az árak nettó árak, az ÁFA-t az összesítő külön tartalmazza.\n' +
      'A létszám végleges megerősítése a rendezvény előtt 5 munkanappal szükséges.',
    levels: [
      { id: 'comfort', name: 'Comfort szint (5. em.)', short: 'Comfort', elevation: 0, height: 4.5 },
      { id: 'premium', name: 'Premium szint (6. em.)', short: 'Premium', elevation: 4.5, height: 4.5 },
    ],
  },

  seatTypes: DEFAULT_SEAT_TYPES,

  // Terek. polys = alaprajzi körvonal(ak) méterben; upperPolys = kétszintes termek felső (Premium) körvonala.
  spaces: [
    // ---------------- COMFORT (5. em.) ----------------
    {
      id: 'c-foyer', name: 'Comfort előtér', type: 'foyer', level: 'comfort', area: 1050.8,
      polys: GEO.c_foyer, height: 4.2, standing: 500, seated: 0,
      pricing: { hourly: 250000, dayRate: 0, minHours: 3 },
      notes: '4.21.01 Közös területek (703 m²) + 4.34.01 Belső közlekedő (347 m²). Befogadóképesség: 500 fő.',
    },
    hall({ id: 'h1', number: 1, name: '1-es terem', level: 'comfort', spansLevels: 2, area: 272.3,
      polys: GEO.h1_low, upperPolys: GEO.h1_up, screen: 'N', rake: 0.3, seatMap: MAP_H1, doors: D('h1'),
      pricing: { hourly: 220000, dayRate: 0, minHours: 2 },
      notes: '4.37.01. Kétszintes terem; a 11-es galéria a Premium szintről közelíthető meg.' }),
    hall({ id: 'h2', number: 2, name: '2-es terem', level: 'comfort', spansLevels: 2, area: 345.3,
      polys: GEO.h2_low, upperPolys: GEO.h2_up, screen: 'N', rake: 0.3, seatMap: MAP_H2, doors: D('h2'),
      pricing: { hourly: 260000, dayRate: 0, minHours: 2 },
      notes: '4.42.02. Kétszintes terem; a 12-es galéria a Premium szintről közelíthető meg.' }),
    hall({ id: 'h3', number: 3, name: '3-as terem', level: 'comfort', area: 120.1,
      polys: GEO.h3, screen: 'N', seatMap: MAP_H3, doors: D('h3'),
      pricing: { hourly: 120000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h4', number: 4, name: '4-es terem', level: 'comfort', spansLevels: 2, area: 264.1,
      polys: GEO.h4_low, upperPolys: GEO.h4_up, screen: 'N', rake: 0.3, seatMap: MAP_H4, doors: D('h4'),
      pricing: { hourly: 220000, dayRate: 0, minHours: 2 },
      notes: '4.44.04. A Comfort és a Premium szintről egyaránt megközelíthető.' }),
    hall({ id: 'h5', number: 5, name: '5-ös terem', level: 'comfort', spansLevels: 2, area: 265.2,
      polys: GEO.h5_low, upperPolys: GEO.h5_up, screen: 'S', rake: 0.3, seatMap: MAP_H5, doors: D('h5'),
      pricing: { hourly: 220000, dayRate: 0, minHours: 2 },
      notes: '4.44.05. A Comfort és a Premium szintről egyaránt megközelíthető.' }),
    hall({ id: 'h6', number: 6, name: '6-os terem', level: 'comfort', area: 107.3,
      polys: GEO.h6, screen: 'S', seatMap: MAP_H6, doors: D('h6'),
      pricing: { hourly: 110000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h7', number: 7, name: '7-es terem', level: 'comfort', area: 98.3,
      polys: GEO.h7, screen: 'S', seatMap: MAP_H7, doors: D('h7'),
      pricing: { hourly: 100000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h8', number: 8, name: '8-as terem', level: 'comfort', area: 121.5,
      polys: GEO.h8, screen: 'S', seatMap: MAP_H8, doors: D('h8'),
      pricing: { hourly: 120000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h9', number: 9, name: '9-es terem', level: 'comfort', area: 128.9,
      polys: GEO.h9, screen: 'S', seatMap: MAP_H9, doors: D('h9'),
      pricing: { hourly: 120000, dayRate: 0, minHours: 2 },
      notes: 'HELYŐRZŐ ülésrend – ehhez a teremhez nem érkezett teremkép, pontosítandó.' }),
    svc('c-wc', 'Mosdók (Comfort)', 'comfort', 112.6, GEO.c_wc),
    svc('c-corr', 'Terem-közlekedők (Comfort)', 'comfort', 95.2, [...GEO.c_h2corr, ...GEO.c_h4corr, ...GEO.c_h5corr], true),
    svc('c-misc', 'Be- és kijáratok (Comfort)', 'comfort', 0, GEO.c_misc, true),

    // ---------------- PREMIUM (6. em.) ----------------
    {
      id: 'p-foyer', name: 'Premium előtér', type: 'foyer', level: 'premium', area: 339.1,
      polys: GEO.p_foyer, height: 4, standing: 250, seated: 0,
      pricing: { hourly: 150000, dayRate: 0, minHours: 3 },
      notes: '5.38.01 Belső közlekedő (175,8 m²) + az 5.21.01 Közös területek északi része a mozgólépcsőnél és a büfépultnál. A 250 fős állókapacitás BECSLÉS – pontosítandó.',
    },
    {
      id: 'restaurant', name: 'Premium étterem', type: 'restaurant', level: 'premium', area: 203.6,
      polys: GEO.restaurant, height: 4, standing: 200, standingMin: 150, seated: 100, seatsPerTable: 4,
      pricing: { hourly: 180000, dayRate: 0, minHours: 3 },
      notes: 'Az 5.21.01 Közös területek konyha előtti (déli) része. Ültetve (saját bútorzattal) 100 fő, könyöklős elrendezésben 150–200 fő.',
    },
    svc('kitchen', 'Konyha', 'premium', 82.6, GEO.kitchen),
    svc('p-buffet', 'Büfépult', 'premium', 8.8, GEO.p_buffet),
    svc('p-wc', 'Mosdók (Premium)', 'premium', 49.1, GEO.p_wc),
    svc('p-misc', 'Közlekedők, be- és kijáratok (Premium)', 'premium', 0, GEO.p_misc, true),
    hall({ id: 'h11', number: 11, name: '11-es terem (1-es galéria)', type: 'gallery', parent: 'h1', level: 'premium', area: 63.8,
      polys: GEO.h11, screen: 'N', rake: 0.35, seatMap: MAP_G11, doors: D('h11'),
      pricing: { hourly: 80000, dayRate: 0, minHours: 2 },
      notes: '5.37.01. Az 1-es terem Premium szintről megközelíthető galériája (közös vászon).' }),
    hall({ id: 'h12', number: 12, name: '12-es terem (2-es galéria)', type: 'gallery', parent: 'h2', level: 'premium', area: 85.0,
      polys: GEO.h12, screen: 'N', rake: 0.35, seatMap: MAP_G12, doors: D('h12'),
      pricing: { hourly: 90000, dayRate: 0, minHours: 2 },
      notes: '5.42.02. A 2-es terem Premium szintről megközelíthető galériája (közös vászon).' }),
    hall({ id: 'h13', number: 13, name: '13-as terem', level: 'premium', area: 150.8,
      polys: GEO.h13, screen: 'N', rake: 0.25, seatMap: MAP_H13, doors: D('h13'),
      pricing: { hourly: 160000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h16', number: 16, name: '16-os terem', level: 'premium', area: 109.2,
      polys: GEO.h16, screen: 'S', rake: 0.3, seatMap: MAP_H16, doors: D('h16'),
      pricing: { hourly: 130000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h17', number: 17, name: '17-es terem', level: 'premium', area: 121.8,
      polys: GEO.h17, screen: 'S', rake: 0.3, seatMap: MAP_H17, doors: D('h17'),
      pricing: { hourly: 130000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h18', number: 18, name: '18-as terem', level: 'premium', area: 121.7,
      polys: GEO.h18, screen: 'S', rake: 0.3, seatMap: MAP_H18, doors: D('h18'),
      pricing: { hourly: 130000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h19', number: 19, name: '19-es terem', level: 'premium', area: 126.0,
      polys: GEO.h19, screen: 'S', rake: 0.3, seatMap: MAP_H19, doors: D('h19'),
      pricing: { hourly: 140000, dayRate: 0, minHours: 2 } }),
  ],

  // Beépített bútorok az 5. emeleti „AULA BEÉPÍTETT BÚTORTERV” szerint (kék íves elem, piros kör alakú elemek)
  furniture: [
    ...GEO.blue.map((poly) => ({ level: 'comfort', kind: 'poly', poly, height: 0.45, color: '#33489a' })),
    ...GEO.red.map(([[x, y], r]) => ({ level: 'comfort', kind: 'round', x, y, r, height: 0.45, color: '#e0443a' })),
  ],

  // Szintek közötti kapcsolat: alsó (Comfort) kezdőpont, irány (dx, dy) a felső vég felé
  connectors: [
    { id: 'esc1', name: 'Mozgólépcső', from: 'c-foyer', to: 'p-foyer', x: 19.9, y: 45.3, dx: 0, dy: -1, length: 10.7, width: 2.4 },
  ],

  // Azonos szinten szomszédos, külön bérelhető terek határa
  separators: [
    { id: 'sep1', a: 'restaurant', b: 'p-foyer', x1: GEO.sep[0][0], y1: GEO.sep[0][1], x2: GEO.sep[1][0], y2: GEO.sep[1][1] },
  ],

  // Egyéb jelölések (szint, név, x, y)
  markers: [],

  packages: [
    { id: 'pk-prem-4-5', name: 'Premium szint + 4-es és 5-ös terem', popular: true,
      description: 'A legnépszerűbb csomag: teljes Premium szint, a mindkét szintről elérhető 4-es és 5-ös teremmel.',
      spaceIds: ['p-foyer', 'restaurant', 'h11', 'h12', 'h13', 'h16', 'h17', 'h18', 'h19', 'h4', 'h5'],
      pricingMode: 'discount', value: 15 },
    { id: 'pk-prem-4', name: 'Premium szint + 4-es terem', popular: true,
      description: 'Teljes Premium szint a 4-es teremmel.',
      spaceIds: ['p-foyer', 'restaurant', 'h11', 'h12', 'h13', 'h16', 'h17', 'h18', 'h19', 'h4'],
      pricingMode: 'discount', value: 12 },
    { id: 'pk-prem-5', name: 'Premium szint + 5-ös terem', popular: true,
      description: 'Teljes Premium szint az 5-ös teremmel.',
      spaceIds: ['p-foyer', 'restaurant', 'h11', 'h12', 'h13', 'h16', 'h17', 'h18', 'h19', 'h5'],
      pricingMode: 'discount', value: 12 },
    { id: 'pk-prem', name: 'Premium szint', popular: false,
      description: 'Premium előtér, étterem és a Premium szint termei (11, 12, 13, 16–19).',
      spaceIds: ['p-foyer', 'restaurant', 'h11', 'h12', 'h13', 'h16', 'h17', 'h18', 'h19'],
      pricingMode: 'discount', value: 10 },
    { id: 'pk-comfort', name: 'Comfort szint', popular: false,
      description: 'Comfort előtér (500 fő) és a Comfort szint termei (1–9).',
      spaceIds: ['c-foyer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9'],
      pricingMode: 'discount', value: 10 },
    { id: 'pk-full', name: 'Teljes mozi', popular: false,
      description: 'A mozi mindkét szintje, minden teremmel, előtérrel és az étteremmel.',
      spaceIds: ['c-foyer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'p-foyer', 'restaurant', 'h11', 'h12', 'h13', 'h16', 'h17', 'h18', 'h19'],
      pricingMode: 'discount', value: 20 },
  ],

  // Szolgáltatások. unit: per_person | per_person_hour | per_hour | flat | piece
  extras: [
    { id: 'x-welcome', category: 'Catering', name: 'Welcome drink', unit: 'per_person', price: 2500 },
    { id: 'x-coffee', category: 'Catering', name: 'Kávészünet', unit: 'per_person', price: 3500 },
    { id: 'x-finger', category: 'Catering', name: 'Állófogadás (finger food)', unit: 'per_person', price: 9000 },
    { id: 'x-dinner', category: 'Catering', name: 'Ültetett vacsora (3 fogás)', unit: 'per_person', price: 16000 },
    { id: 'x-popcorn', category: 'Catering', name: 'Popcorn + üdítő menü', unit: 'per_person', price: 2900 },
    { id: 'x-bar', category: 'Catering', name: 'Italcsomag (korlátlan, óradíjas)', unit: 'per_person_hour', price: 2200 },
    { id: 'x-proj', category: 'Technika', name: 'Prezentációs vetítés teremenként', unit: 'piece', price: 45000 },
    { id: 'x-mic', category: 'Technika', name: 'Hangosítás, vezeték nélküli mikrofon', unit: 'piece', price: 25000 },
    { id: 'x-film', category: 'Technika', name: 'Filmvetítés (jogdíj nélkül)', unit: 'piece', price: 60000 },
    { id: 'x-host', category: 'Személyzet', name: 'Hostess', unit: 'per_hour', price: 8000 },
    { id: 'x-sec', category: 'Személyzet', name: 'Biztonsági szolgálat', unit: 'per_hour', price: 7500 },
    { id: 'x-tech', category: 'Személyzet', name: 'Technikus', unit: 'per_hour', price: 12000 },
    { id: 'x-brand', category: 'Arculat', name: 'Arculati megjelenés a vásznakon / kijelzőkön', unit: 'flat', price: 80000 },
    { id: 'x-clean', category: 'Egyéb', name: 'Takarítás', unit: 'flat', price: 120000 },
  ],
};

export const UNIT_LABELS = {
  per_person: 'Ft/fő',
  per_person_hour: 'Ft/fő/óra',
  per_hour: 'Ft/óra',
  flat: 'Ft/alkalom',
  piece: 'Ft/db',
};

export const TYPE_LABELS = {
  hall: 'Moziterem',
  gallery: 'Galéria',
  foyer: 'Előtér',
  restaurant: 'Étterem',
  service: 'Kiszolgáló tér (nem bérelhető)',
};

export const LAYOUT_LABELS = {
  theater: 'Színházi (mozis ülőhelyek)',
  standing: 'Állófogadás / könyöklős',
  seated: 'Ültetett (asztalos)',
};
