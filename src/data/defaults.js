// ETELE Cinema – alapértelmezett adatkészlet.
// MINDEN érték szerkeszthető az alkalmazás „Adatok” fülén; ez csak a kiinduló állapot.
//
// Koordináták: méterben, felülnézetből (x = kelet felé, y = dél felé), a 6. emeleti
// alaprajz (A.12.2) keretében. Az 5. emeleti alaprajzot (A.12.1) erre a keretre illesztettük.
// A geometria SEMATIKUS (téglalapokból áll), nem méretpontos.

// Alaprajz-pixel (60 dpi render) -> méter átváltás
const S = 12.2; // px / m
const OX = 110, OY = 130;
const r1 = (v) => Math.round(v * 10) / 10;
const R = (x1, y1, x2, y2) => [r1((x1 - OX) / S), r1((y1 - OY) / S), r1((x2 - x1) / S), r1((y2 - y1) / S)];
const P = (x, y) => [r1((x - OX) / S), r1((y - OY) / S)];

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
  version: 1,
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

  // Bérelhető (és nem bérelhető, csak megjelenített) terek
  spaces: [
    // ---------------- COMFORT (5. em.) ----------------
    {
      id: 'c-foyer', name: 'Comfort előtér', type: 'foyer', level: 'comfort', area: 1050.8,
      rects: [R(200, 445, 460, 790), R(460, 440, 1060, 575), R(644, 575, 714, 707)],
      height: 4.2, standing: 500, seated: 0,
      pricing: { hourly: 250000, dayRate: 0, minHours: 3 },
      notes: '4.21.01 Közös területek (703 m²) + 4.34.01 Belső közlekedő (347 m²). Befogadóképesség: 500 fő.',
    },
    hall({ id: 'h1', number: 1, name: '1-es terem', level: 'comfort', spansLevels: 2, area: 272.3,
      rects: [R(200, 150, 385, 440)], screen: 'N', rake: 0.42, seatMap: MAP_H1,
      doors: [{ level: 'comfort', x: P(292, 440)[0], y: P(292, 440)[1], to: 'c-foyer' }],
      pricing: { hourly: 220000, dayRate: 0, minHours: 2 },
      notes: 'Kétszintes terem; a 11-es galéria a Premium szintről közelíthető meg.' }),
    hall({ id: 'h2', number: 2, name: '2-es terem', level: 'comfort', spansLevels: 2, area: 345.3,
      rects: [R(440, 160, 668, 440)], screen: 'N', rake: 0.4, seatMap: MAP_H2,
      doors: [{ level: 'comfort', x: P(554, 440)[0], y: P(554, 440)[1], to: 'c-foyer' }],
      pricing: { hourly: 260000, dayRate: 0, minHours: 2 },
      notes: 'Kétszintes terem; a 12-es galéria a Premium szintről közelíthető meg.' }),
    hall({ id: 'h3', number: 3, name: '3-as terem', level: 'comfort', area: 120.1,
      rects: [R(682, 330, 842, 432)], screen: 'N', seatMap: MAP_H3,
      doors: [{ level: 'comfort', x: P(762, 432)[0], y: P(762, 432)[1], to: 'c-foyer' }],
      pricing: { hourly: 120000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h4', number: 4, name: '4-es terem', level: 'comfort', spansLevels: 2, area: 264.1,
      rects: [R(880, 228, 1058, 440)], screen: 'N', rake: 0.45, seatMap: MAP_H4,
      doors: [
        { level: 'comfort', x: P(905, 440)[0], y: P(905, 440)[1], to: 'c-foyer' },
        { level: 'premium', x: P(1030, 440)[0], y: P(1030, 440)[1], to: 'p-foyer' },
      ],
      pricing: { hourly: 220000, dayRate: 0, minHours: 2 },
      notes: 'A Comfort és a Premium szintről egyaránt megközelíthető.' }),
    hall({ id: 'h5', number: 5, name: '5-ös terem', level: 'comfort', spansLevels: 2, area: 265.2,
      rects: [R(880, 575, 1058, 815)], screen: 'S', rake: 0.45, seatMap: MAP_H5,
      doors: [
        { level: 'comfort', x: P(905, 575)[0], y: P(905, 575)[1], to: 'c-foyer' },
        { level: 'premium', x: P(1030, 575)[0], y: P(1030, 575)[1], to: 'p-foyer' },
      ],
      pricing: { hourly: 220000, dayRate: 0, minHours: 2 },
      notes: 'A Comfort és a Premium szintről egyaránt megközelíthető.' }),
    hall({ id: 'h6', number: 6, name: '6-os terem', level: 'comfort', area: 107.3,
      rects: [R(714, 578, 842, 700)], screen: 'S', seatMap: MAP_H6,
      doors: [{ level: 'comfort', x: P(780, 578)[0], y: P(780, 578)[1], to: 'c-foyer' }],
      pricing: { hourly: 110000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h7', number: 7, name: '7-es terem', level: 'comfort', area: 98.3,
      rects: [R(682, 707, 812, 815)], screen: 'S', seatMap: MAP_H7,
      doors: [{ level: 'comfort', x: P(698, 707)[0], y: P(698, 707)[1], to: 'c-foyer' }],
      pricing: { hourly: 100000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h8', number: 8, name: '8-as terem', level: 'comfort', area: 121.5,
      rects: [R(515, 707, 674, 815)], screen: 'S', seatMap: MAP_H8,
      doors: [{ level: 'comfort', x: P(659, 707)[0], y: P(659, 707)[1], to: 'c-foyer' }],
      pricing: { hourly: 120000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h9', number: 9, name: '9-es terem', level: 'comfort', area: 128.9,
      rects: [R(488, 578, 644, 700)], screen: 'S', seatMap: MAP_H9,
      doors: [{ level: 'comfort', x: P(566, 578)[0], y: P(566, 578)[1], to: 'c-foyer' }],
      pricing: { hourly: 120000, dayRate: 0, minHours: 2 },
      notes: 'HELYŐRZŐ ülésrend – ehhez a teremhez nem érkezett teremkép, pontosítandó.' }),
    {
      id: 'c-wc', name: 'Mosdók (Comfort)', type: 'service', level: 'comfort', area: 106.3,
      rects: [R(1060, 450, 1120, 565)], height: 3, standing: 0, seated: 0,
      pricing: { hourly: 0, dayRate: 0, minHours: 0 }, notes: 'Nem bérelhető kiszolgáló tér.',
    },

    // ---------------- PREMIUM (6. em.) ----------------
    {
      id: 'p-foyer', name: 'Premium előtér', type: 'foyer', level: 'premium', area: 175.8,
      rects: [R(455, 445, 1060, 570), R(644, 570, 714, 707)],
      height: 4, standing: 120, seated: 0,
      pricing: { hourly: 120000, dayRate: 0, minHours: 3 },
      notes: '5.38.01 Belső közlekedő. A 120 fős állókapacitás BECSLÉS – pontosítandó.',
    },
    {
      id: 'restaurant', name: 'Premium étterem', type: 'restaurant', level: 'premium', area: 366.8,
      rects: [R(355, 445, 455, 750), R(240, 445, 355, 505), R(200, 690, 355, 750)],
      height: 4, standing: 200, standingMin: 150, seated: 100, seatsPerTable: 4,
      pricing: { hourly: 180000, dayRate: 0, minHours: 3 },
      notes: '5.21.01 Közös területek. Ültetve (saját bútorzattal) 100 fő, könyöklős elrendezésben 150–200 fő.',
    },
    {
      id: 'kitchen', name: 'Konyha', type: 'service', level: 'premium', area: 82.3,
      rects: [R(230, 752, 420, 815)], height: 3, standing: 0, seated: 0,
      pricing: { hourly: 0, dayRate: 0, minHours: 0 }, notes: 'Nem bérelhető kiszolgáló tér.',
    },
    {
      id: 'p-wc', name: 'Mosdók (Premium)', type: 'service', level: 'premium', area: 43.6,
      rects: [R(750, 470, 860, 510)], height: 3, standing: 0, seated: 0, hidden: true,
      pricing: { hourly: 0, dayRate: 0, minHours: 0 }, notes: 'Nem bérelhető kiszolgáló tér.',
    },
    hall({ id: 'h11', number: 11, name: '11-es terem (1-es galéria)', type: 'gallery', parent: 'h1', level: 'premium', area: 63.8,
      rects: [R(200, 368, 385, 440)], screen: 'N', rake: 0.35, seatMap: MAP_G11,
      doors: [{ level: 'premium', x: P(292, 440)[0], y: P(292, 440)[1], to: 'restaurant' }],
      pricing: { hourly: 80000, dayRate: 0, minHours: 2 },
      notes: 'Az 1-es terem Premium szintről megközelíthető galériája (közös vászon).' }),
    hall({ id: 'h12', number: 12, name: '12-es terem (2-es galéria)', type: 'gallery', parent: 'h2', level: 'premium', area: 85.0,
      rects: [R(440, 390, 668, 440)], screen: 'N', rake: 0.35, seatMap: MAP_G12,
      doors: [{ level: 'premium', x: P(600, 440)[0], y: P(600, 440)[1], to: 'p-foyer' }],
      pricing: { hourly: 90000, dayRate: 0, minHours: 2 },
      notes: 'A 2-es terem Premium szintről megközelíthető galériája (közös vászon).' }),
    hall({ id: 'h13', number: 13, name: '13-as terem', level: 'premium', area: 150.8,
      rects: [R(683, 325, 843, 445)], screen: 'N', rake: 0.25, seatMap: MAP_H13,
      doors: [{ level: 'premium', x: P(763, 445)[0], y: P(763, 445)[1], to: 'p-foyer' }],
      pricing: { hourly: 160000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h16', number: 16, name: '16-os terem', level: 'premium', area: 109.2,
      rects: [R(714, 578, 848, 700)], screen: 'S', rake: 0.3, seatMap: MAP_H16,
      doors: [{ level: 'premium', x: P(780, 578)[0], y: P(780, 578)[1], to: 'p-foyer' }],
      pricing: { hourly: 130000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h17', number: 17, name: '17-es terem', level: 'premium', area: 121.8,
      rects: [R(683, 707, 843, 815)], screen: 'S', rake: 0.3, seatMap: MAP_H17,
      doors: [{ level: 'premium', x: P(698, 707)[0], y: P(698, 707)[1], to: 'p-foyer' }],
      pricing: { hourly: 130000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h18', number: 18, name: '18-as terem', level: 'premium', area: 121.7,
      rects: [R(512, 707, 668, 815)], screen: 'S', rake: 0.3, seatMap: MAP_H18,
      doors: [{ level: 'premium', x: P(657, 707)[0], y: P(657, 707)[1], to: 'p-foyer' }],
      pricing: { hourly: 130000, dayRate: 0, minHours: 2 } }),
    hall({ id: 'h19', number: 19, name: '19-es terem', level: 'premium', area: 126.0,
      rects: [R(488, 578, 643, 700)], screen: 'S', rake: 0.3, seatMap: MAP_H19,
      doors: [{ level: 'premium', x: P(566, 578)[0], y: P(566, 578)[1], to: 'p-foyer' }],
      pricing: { hourly: 140000, dayRate: 0, minHours: 2 } }),
  ],

  // Szintek közötti kapcsolatok (mozgólépcső / lépcső / lift)
  connectors: [
    { id: 'esc1', name: 'Mozgólépcső / lépcső', from: 'c-foyer', to: 'restaurant',
      x: P(300, 620)[0], y: P(300, 620)[1], dx: 0, dy: 1, length: 9, width: 2.4 },
  ],

  // Azonos szinten szomszédos, külön bérelhető terek határa
  separators: [
    { id: 'sep1', a: 'restaurant', b: 'p-foyer', x1: P(455, 450)[0], y1: P(455, 450)[1], x2: P(455, 568)[0], y2: P(455, 568)[1] },
  ],

  // Egyéb jelölések
  markers: [
    { level: 'comfort', name: 'Bejárat (Etele Plaza)', x: P(205, 600)[0], y: P(205, 600)[1] },
  ],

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
