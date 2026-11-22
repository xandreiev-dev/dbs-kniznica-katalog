# Overenie pred odovzdaním

Overené 23. 11. 2026 v Node.js 24, MariaDB 10.11 a prehliadači Chrome.

Kontroly prebehli na dočasnej databáze obnovenej z odovzdávaného súboru `export-db/kniznica_db.sql`:

- Import obnovil 4 autorov a 5 kníh; všetky hodnoty sa zhodovali s pôvodnou databázou. Cudzí kľúč zostal zachovaný.
- API odmietlo neplatné vstupy, poškodený JSON a neplatné ID; chýbajúca kniha a API cesta vrátili 404.
- V prehliadači fungovalo vyhľadávanie, prázdny výsledok, pridanie, úprava a zvýšenie cien o 10 %. Zmeny zostali uložené po obnovení stránky.
- Cena testovacej knihy sa zmenila z 12,50 € na 13,75 €. Vynechanie ceny v požiadavke PUT zachovalo aktuálnu cenu.
- Úvodzovky a HTML v názve knihy sa uložili a zobrazili ako text bez spustenia HTML.
- Pri šírke 375 px nevznikalo vodorovné pretečenie stránky a formulár sa zmestil do obrazovky.
- Neexistujúca vnorená adresa zobrazila vlastnú stránku so stavom 404 a funkčným návratom do katalógu.
- Pri nedostupnej databáze API vrátilo 503. Počas ovládania katalógu nevznikli JavaScriptové chyby.
- Po kontrolách sa všetky pôvodné záznamy znova porovnali: zostali nezmenené. Dočasná databáza bola odstránená.
- `npm audit --omit=dev`: 0 nájdených zraniteľností v čase kontroly.
