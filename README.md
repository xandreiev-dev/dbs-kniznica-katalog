# Knižnica — katalóg kníh

Práca z cvičenia predmetu Databázy a internet. Autor: **Danylo Andreiev**.

Webová aplikácia v slovenčine na správu kníh: HTML, CSS a JavaScript v prehliadači, Node.js + Express na serveri a databáza MySQL/MariaDB.

## Funkcie

- Zoznam kníh s autorom, rokom a cenou v EUR, vyhľadávanie podľa názvu alebo autora.
- Pridanie knihy a úprava konkrétnej knihy podľa ID s uložením do databázy.
- Hromadné zvýšenie kladných cien o zvolené percento, s potvrdením a zaokrúhlením na centy. Predvolená hodnota je 10 %.
- Vlastná stránka 404 s odkazom späť na katalóg.
- Rozhranie pre počítač aj mobil, klávesnicové ovládanie a hlásenia chýb pripojenia.

## Súbory

```text
server.js                    Express server a API
404.html                     Vlastná stránka 404
public/
  knihy.html                 Katalóg a formuláre
  knihy.js                   Zoznam, vyhľadávanie a ovládanie formulárov
  app.js                     Spoločné HTTP požiadavky a spracovanie odpovedí
  style.css                  Vzhľad a responzívne rozloženie
export-db/kniznica_db.sql     Export schémy aj aktuálnych údajov databázy
.env.example                 Vzor konfigurácie bez hesiel
package.json
package-lock.json
```

## Spustenie

Potrebujete **Node.js 24 alebo novší**, npm a spustenú databázu MySQL/MariaDB. Môžete použiť MySQL modul v XAMPP. Apache je potrebný iba pre phpMyAdmin; aplikácia beží v Node.js.

### 1. Import databázy

[export-db/kniznica_db.sql](export-db/kniznica_db.sql) je export skutočnej databázy: **4 autori, 5 kníh**, primárne kľúče, `AUTO_INCREMENT` a cudzí kľúč. Bol vytvorený v MariaDB 10.11 a neobsahuje databázové účty ani heslá.

V phpMyAdmin na úvodnej stránke otvorte **Import**, vyberte tento SQL súbor a potvrďte import. Vytvorí databázu `kniznica_db` a obe tabuľky. Importujte do nového prostredia, kde tieto tabuľky ešte neexistujú. Existujúce tabuľky nemaže ani neprepisuje.

Alternatíva cez MySQL klienta v termináli cmd alebo v shelli Linux/macOS:

```sh
mysql -h 127.0.0.1 -P 3306 -u root -p < export-db/kniznica_db.sql
```

Port a používateľa prispôsobte svojmu serveru; heslo zadáte po výzve. V PowerShell použite radšej import cez phpMyAdmin.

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

Vzorka je pre lokálne vývojové prostredie. Pri nastavenom hesle alebo inom porte hodnoty zmeňte. Aplikácii stačia oprávnenia `SELECT`, `INSERT` a `UPDATE` na tabuľky `autori` a `knihy`; import vykonajte účtom s právom vytvoriť databázu a tabuľky. `.env` je v `.gitignore` a patrí iba na váš počítač.

### 3. Inštalácia a štart

V koreňovom priečinku repozitára:

```sh
npm ci
npm start
```

Otvorte **http://127.0.0.1:3000/** alebo adresu vypísanú v termináli, ak ste zmenili `PORT`. Server počúva na `127.0.0.1` a je určený na lokálne cvičenie. Ukončenie: `Ctrl+C`.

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

## API

| Metóda | Cesta | Telo JSON / výsledok |
| --- | --- | --- |
| `GET` | `/api/knihy` | Zoznam: `id`, `nazov`, `autor`, `rok`, `cena` |
| `POST` | `/api/knihy` | `{ "nazov": "Nová kniha", "autor": "Ján Novák", "rok": 2026, "cena": 12.50 }`; odpoveď `201` a `{ "id": ... }` |
| `PUT` | `/api/knihy/:id` | Úprava názvu, autora, roku a prípadne ceny; odpoveď `200` |
| `PATCH` | `/api/knihy/zvysenie-ceny` | `{ "percento": 10 }`; odpoveď `{ "pocet": ... }` |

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

## Ďalšie zmeny cez Git

```sh
git status
git add server.js public README.md
git commit -m "Update book catalog"
git push
```

Po zmene databázy vytvorte nový export do `export-db/kniznica_db.sql` a pridajte ho do ďalšieho commitu. Pred odoslaním skontrolujte `git diff --staged`. Heslá, `.env` a `node_modules` do repozitára nepatria.
