# Overenie pred odovzdanim

Overene 23. 11. 2026 v Node.js 24, MariaDB 10.11 a prehliadaci Chrome.

Kontroly prebehli na docasnej databaze obnovenej z odovzdavaneho suboru `export-db/kniznica_db.sql`:

- Import obnovil 4 autorov a 5 knih; vsetky hodnoty sa zhodovali s povodnou databazou. Cudzi kluc zostal zachovany.
- API odmietlo neplatne vstupy, poskodeny JSON a neplatne ID; chybajuca kniha a API cesta vratili 404.
- V prehliadaci fungovalo vyhladavanie, prazdny vysledok, pridanie, uprava a zvysenie cien o 10 %. Zmeny zostali ulozene po obnoveni stranky.
- Cena testovacej knihy sa zmenila z 12,50 € na 13,75 €. Vynechanie ceny v poziadavke PUT zachovalo aktualnu cenu.
- Uvodzovky a HTML v nazve knihy sa ulozili a zobrazili ako text bez spustenia HTML.
- Pri sirke 375 px nevznikalo vodorovne pretecenie stranky a formular sa zmestil do obrazovky.
- Neexistujuca vnorena adresa zobrazila vlastnu stranku so stavom 404 a funkcnym navratom do katalogu.
- Pri nedostupnej databaze API vratilo 503. Pocas ovladania katalogu nevznikli JavaScriptove chyby.
- Po kontrolach sa vsetky povodne zaznamy znova porovnali: zostali nezmenene. Docasna databaza bola odstranena.
- `npm audit --omit=dev`: 0 najdenych zranitelnosti v case kontroly.
