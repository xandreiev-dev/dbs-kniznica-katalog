# Knižnica — katalóg kníh

Práca z cvičení predmetu Databázy a internet, vrátane **cvičenia 10**. Autor: **Danylo Andreiev**.

Webová aplikácia v slovenčine na správu kníh: HTML, CSS a JavaScript v prehliadači, Node.js + Express na serveri a databáza MySQL/MariaDB.

![Katalóg kníh](docs/screenshots/katalog.png)

## Funkcie

- Zoznam kníh s autorom, rokom a cenou v EUR. Filtrovanie podľa názvu alebo autora cez SQL `LIKE`, zoraďovanie podľa ID, názvu, autora, roku a ceny v oboch smeroch.
- Pridanie knihy a úprava konkrétnej knihy podľa ID s uložením do databázy.
- Hromadné zvýšenie kladných cien o zvolené percento, s potvrdením a zaokrúhlením na centy. Predvolená hodnota je 10 %.
- Vlastná stránka 404 s odkazom späť na katalóg.
- Rozhranie pre počítač aj mobil, klávesnicové ovládanie a hlásenia chýb pripojenia.
- Registrácia, zoznam a odstránenie používateľov s potvrdením. Heslá sa ukladajú iba ako bcrypt hashe s cost factor 10.
- Overenie prihlasovacích údajov, odhlásenie a meno prihláseného používateľa v spoločnej navigácii. Profil bez hesla sa uchováva v `sessionStorage` danej karty.

## Súbory

```text
server.js                    Express server a API
404.html                     Vlastná stránka 404
public/
  knihy.html                 Katalóg a formuláre
  knihy.js                   Zoznam, vyhľadávanie a ovládanie formulárov
  app.js                     Spoločné HTTP požiadavky a spracovanie odpovedí
  topbar.html                Spoločná navigácia vrátane prihláseného mena
  pouzivatelia.html / .js     Registrácia, zoznam a mazanie používateľov
  prihlasenie.html / .js      Prihlásenie, sessionStorage a odhlásenie
  style.css                  Vzhľad a responzívne rozloženie
export-db/kniznica_db.sql     Export schémy aj aktuálnych údajov databázy
migrations/010-pouzivatelia.sql  Pridanie tabuľky do existujúcej databázy
test/cvicenie10.test.js       Integračné testy API na dočasných databázach
docs/cvicenie10.md            Splnené úlohy, overenie a kontrolné otázky
.env.example                 Vzor konfigurácie bez hesiel
package.json
package-lock.json
```

## Spustenie

Potrebujete **Node.js 24 alebo novší**, npm a spustenú databázu MySQL/MariaDB. Môžete použiť MySQL modul v XAMPP. Apache je potrebný iba pre phpMyAdmin; aplikácia beží v Node.js.

### 1. Import databázy

[export-db/kniznica_db.sql](export-db/kniznica_db.sql) je export skutočnej databázy: **4 autori, 5 kníh a 2 ukážkoví používatelia**, primárne kľúče, `AUTO_INCREMENT`, jedinečný e-mail a cudzí kľúč. Bol vytvorený v MariaDB 10.11. Obsahuje iba ukážkové bcrypt hashe, žiadne heslá v čitateľnom tvare ani účty databázového servera.

V phpMyAdmin na úvodnej stránke otvorte **Import**, vyberte tento SQL súbor a potvrďte import. Vytvorí databázu `kniznica_db` a obe tabuľky. Importujte do nového prostredia, kde tieto tabuľky ešte neexistujú. Existujúce tabuľky nemaže ani neprepisuje.

Alternatíva cez MySQL klienta v termináli cmd alebo v shelli Linux/macOS:

```sh
mysql -h 127.0.0.1 -P 3306 -u root -p < export-db/kniznica_db.sql
```

Port a používateľa prispôsobte svojmu serveru; heslo zadáte po výzve. V PowerShell použite radšej import cez phpMyAdmin.

Ak už máte databázu z predchádzajúceho cvičenia, neimportujte celý export druhýkrát. Po výbere svojej databázy v phpMyAdmin spustite iba [migrations/010-pouzivatelia.sql](migrations/010-pouzivatelia.sql). Pridá tabuľku používateľov bez zmeny existujúcich kníh.

### 2. Konfigurácia

Skopírujte `.env.example` do `.env`. V PowerShell:

```powershell
Copy-Item .env.example .env
```

V Linux/macOS použite `cp .env.example .env`. Upravte hodnoty podľa svojho databázového servera:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=kniznica_db
PORT=3000
```

| Premenná | Význam |
| --- | --- |
| `DB_HOST` | Adresa databázového servera |
| `DB_PORT` | Port MySQL/MariaDB, napr. 3306 alebo 3307 |
| `DB_USER` | Váš databázový používateľ |
| `DB_PASSWORD` | Heslo databázového používateľa |
| `DB_NAME` | Názov importovanej databázy |
| `PORT` | Port webovej aplikácie |

Vzorka je pre lokálne vývojové prostredie. Pri nastavenom hesle alebo inom porte hodnoty zmeňte. Aplikácii stačia oprávnenia `SELECT`, `INSERT` a `UPDATE` na tabuľky `autori` a `knihy`, plus `SELECT`, `INSERT` a `DELETE` na `pouzivatelia`. Pri použití obmedzeného účtu doplňte práva na novú tabuľku. Import vykonajte účtom s právom vytvoriť databázu a tabuľky. `.env` je v `.gitignore` a patrí iba na váš počítač.

### 3. Inštalácia a štart

V koreňovom priečinku repozitára:

```sh
npm ci
npm start
```

Otvorte **http://127.0.0.1:3000/** alebo adresu vypísanú v termináli, ak ste zmenili `PORT`. Server počúva na `127.0.0.1` a je určený na lokálne cvičenie. Ukončenie: `Ctrl+C`.

Navigácia prepína katalóg (`/knihy.html`), používateľov (`/pouzivatelia.html`) a prihlásenie (`/prihlasenie.html`). V exporte sú výhradne ukážkové účty `adam.ukazka@example.com` a `nina.ukazka@example.com` s rovnakým skúšobným heslom **`tajne123`**, podľa cvičenia na porovnanie bcrypt solí. Nepoužívajte ich na skutočné osobné údaje.

Prihlásenie zodpovedá zadaniu: overí heslo a uloží verejný profil do `sessionStorage`. Toto nie je serverová relácia ani riadenie oprávnení. API na správu údajov je v lokálnom cvičení dostupné aj bez prihlásenia; aplikácia nie je pripravená na verejné produkčné nasadenie. Heslá ani hashe sa do `sessionStorage` neukladajú.

## Databáza

```text
autori                         knihy
id (PK, AUTO_INCREMENT)  1 ── N autor_id (FK → autori.id)
meno                           id (PK, AUTO_INCREMENT)
krajina                        nazov
                               rok_vydania
                               cena DECIMAL(10,2)
```

Tabuľky používajú InnoDB a UTF-8 (`utf8mb4`). Zmena ID autora sa prenáša cez `ON UPDATE CASCADE`; odstránenie autora s knihami blokuje cudzí kľúč. Pridanie nového autora a jeho knihy prebieha v jednej transakcii. Backend rozpoznáva aj jednoduchšiu schému z cvičenia so stĺpcami `autor` a `rok`; priložený export používa relačnú schému vyššie.

`pouzivatelia`: `id INT AUTO_INCREMENT PRIMARY KEY`, `meno VARCHAR(100)`, `email VARCHAR(150) UNIQUE`, `heslo_hash VARCHAR(255)` a `vytvoreny TIMESTAMP DEFAULT CURRENT_TIMESTAMP`. Nové heslá vytvára server cez `bcrypt.hash(heslo, 10)`, pri vstupe ich overuje `bcrypt.compare()`.

## API

| Metóda | Cesta | Telo JSON / výsledok |
| --- | --- | --- |
| `GET` | `/api/knihy` | Zoznam: `id`, `nazov`, `autor`, `rok`, `cena`; parametre `hladat`, `zoradit`, `smer` |
| `POST` | `/api/knihy` | `{ "nazov": "Nová kniha", "autor": "Ján Novák", "rok": 2026, "cena": 12.50 }`; odpoveď `201` a `{ "id": ... }` |
| `PUT` | `/api/knihy/:id` | Úprava názvu, autora, roku a prípadne ceny; odpoveď `200` |
| `PATCH` | `/api/knihy/zvysenie-ceny` | `{ "percento": 10 }`; odpoveď `{ "pocet": ... }` |
| `GET` | `/api/pouzivatelia` | Zoznam obsahuje iba `id`, `meno`, `email` |
| `POST` | `/api/pouzivatelia` | `{ "meno": "Ján Novák", "email": "jan@example.com", "heslo": "tajne123" }`; odpoveď `201` |
| `DELETE` | `/api/pouzivatelia/:id` | Odstráni používateľa podľa ID; odpoveď `200`, pri neexistujúcom ID `404` |
| `POST` | `/api/prihlasenie` | `{ "email": "jan@example.com", "heslo": "tajne123" }`; odpoveď `{ "sprava": "...", "pouzivatel": { "id": 1, "meno": "...", "email": "..." } }` |

Príklad filtrovania: `/api/knihy?hladat=Danylo&zoradit=cena&smer=DESC`. Platné stĺpce sú `id`, `nazov`, `autor`, `rok`, `cena`; neplatný názov použije `id`. Smer `DESC` radí zostupne, inak sa použije `ASC`. Vyhľadávanie používa parametre `?`, stĺpec sa vyberá výhradne z whitelistu. Nastavenia filtra a poradia zostanú aktívne po úprave knihy aj po zvýšení cien.

Registrácia vyžaduje neprázdne meno, platný e-mail a heslo dlhé aspoň 6 znakov, najviac 72 bajtov UTF-8 (limit bcrypt). E-maily sa orežú a prevedú na malé písmená; duplicita vracia `409`. Nesprávne heslo aj neexistujúci e-mail vracajú rovnakú odpoveď `401`. Registrácia a prihlásenie majú spoločný limit 60 pokusov za 15 minút z jednej IP; prekročenie vracia `429` a `Retry-After`.

Pri zápise pošlite `Content-Type: application/json`. Rok musí byť celé číslo 1–9999, cena nezáporné číslo najviac s dvoma desatinnými miestami. Vynechaná cena pri `PUT` zachová aktuálnu cenu, `null` cenu odstráni. Pri čítaní sa hodnota typu `DECIMAL` vracia ako reťazec (napr. `"12.50"`), chýbajúca cena ako `null`.

Zvýšenie môže byť 0,01 až 100 %. Mení všetky knihy s kladnou cenou, aj keď je zoznam filtrovaný. Nulové a chýbajúce ceny zachová.

Neplatné údaje vracajú `400`, neexistujúca kniha alebo cesta `404`, nejednoznačný autor alebo prekročenie rozsahu ceny `409` a nedostupná databáza `503`. SQL hodnoty sa odovzdávajú cez parametre `?`; texty kníh sa v prehliadači vkladajú cez `textContent`.

## Rýchla kontrola

1. Otvorte katalóg a skontrolujte päť importovaných kníh.
2. Vyhľadajte knihu a vyhľadávanie vymažte.
3. Pridajte knihu, obnovte stránku a overte, že zostala uložená.
4. Kliknite na **Upraviť**, zmeňte názov, autora alebo rok a uložte.
5. Potvrďte zvýšenie cien a overte cenu aj po obnovení stránky. Táto akcia reálne mení databázu.
6. Otvorte `/neexistuje`: zobrazí sa vlastná stránka s HTTP stavom `404` a odkazom späť.

## Integračné testy

Testy potrebujú dostupný MySQL/MariaDB server a účet s právom vytvoriť a odstrániť **dočasné testovacie databázy**. Predvolene používajú `127.0.0.1:3307`, používateľa `root` bez hesla. Nastavenia možno zmeniť premennými `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`.

```powershell
$env:TEST_DB_PORT = '3306'
npm test
```

Pri našom porte 3307 stačí `npm test`. Testy overujú obe schémy kníh, SQL filtre, registráciu, rozdielne soli, súbežnú duplicitu e-mailu, bezpečné odpovede, prihlasovanie, mazanie, chyby databázy a obmedzenie pokusov. Používajú databázy s predponou `dbs_test_10_`; databázu `kniznica_db` nemenia.

## Ďalšie zmeny cez Git

```sh
git status
git add server.js public README.md
git commit -m "Update book catalog"
git push
```

Po zmene databázy vytvorte nový export do `export-db/kniznica_db.sql` a pridajte ho do ďalšieho commitu. Pred odoslaním skontrolujte `git diff --staged`. Heslá, `.env` a `node_modules` do repozitára nepatria.
