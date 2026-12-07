# ETELE Cinema – Rendezvény ajánlatkészítő + 3D helyszínmodell

Böngészős alkalmazás árajánlatok készítéséhez az ETELE Cinema két szintjére (Comfort – 5. em., Premium – 6. em.),
körbejárható 3D modellel, amely megmutatja, hogy a kiválasztott terek az adott létszámmal hogyan valósulnak meg,
és hogyan választhatók le (kordonok) a nem bérelt részektől.

## Indítás

```bash
npm install
npm run dev          # fejlesztői szerver
npm run build        # statikus build -> dist/
npm run build:single # egyetlen önálló HTML -> dist-single/index.html
```

## Funkciók
- **Ajánlat**: ügyfél- és rendezvényadatok, csomagok (pl. Premium szint + 4-es/5-ös terem), egyedi teremválasztás szintenként,
  elrendezés (színházi / állófogadás / ültetett), automatikus létszámelosztás, szolgáltatások, egyedi tételek, kedvezmény, ÁFA.
  Kapacitás- és megközelíthetőségi figyelmeztetések.
- **3D modell**: madártávlat, felülnézet, bejárás (WASD), szintek szétnyitva / egyben / külön. Bérelt terek kiemelve,
  ülőhelyek a teremképek alapján, foglalt helyeken vendégek, étteremben asztalok, előtérben állófogadás,
  kordon a bérelt és nem bérelt részek határán, szintek közti átjárónál.
- **Ajánlat-előnézet / PDF**: A4-es nyomtatható ajánlat a 3D látványtervvel.
- **Adatok és árak**: minden adat szerkeszthető (terek, ülésrendek, koordináták, ajtók, árak, csomagok, szolgáltatások,
  ülőhely-típusok, átjárók, feltételek); JSON export/import. Tárolás: böngésző localStorage.

## Pontosítandó adatok
- Az **árak mintaértékek**.
- A **9-es terem ülésrendje helyőrző** (nem volt hozzá teremkép); a teremképek–termek párosítása becslés (Adatok → Terek).
- A **Premium előtér 120 fős** kapacitása becslés.
- A geometria sematikus (téglalapok), az alaprajzokból közelítve.
