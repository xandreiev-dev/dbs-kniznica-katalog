# Kniznica — katalog knih

Praca z cviceni predmetu Databazy a internet, vratane **cvicenia 10**. Autor: **Danylo Andreiev**.

Webova aplikacia v slovencine na spravu knih: HTML, CSS a JavaScript v prehliadaci, Node.js + Express na serveri a databaza MySQL/MariaDB.

![Katalog knih](docs/screenshots/katalog.png)

## Funkcie

- Zoznam knih s autorom, rokom a cenou v EUR. Filtrovanie podla nazvu alebo autora cez SQL `LIKE`, zoradovanie podla ID, nazvu, autora, roku a ceny v oboch smeroch.
- Pridanie knihy a uprava konkretnej knihy podla ID s ulozenim do databazy.
- Samostatne tlacidlo **Zmenit cenu** pri kazdej knihe: pole `#cena` sa odosiela cez `PATCH /api/knihy/:id/cena`; ostatne udaje knihy sa nemenia.
- Hromadne zvysenie kladnych cien o zvolene percento, s potvrdenim a zaokruhlenim na centy. Predvolena hodnota je 10 %.
- Vlastna stranka 404 s odkazom spat na katalog.
- Rozhranie pre pocitac aj mobil, klavesnicove ovladanie a hlasenia chyb pripojenia.
- Registracia, zoznam a odstranenie pouzivatelov s potvrdenim. Hesla sa ukladaju iba ako bcrypt hashe s cost factor 10.
- Overenie prihlasovacich udajov, odhlasenie a meno prihlaseneho pouzivatela v spolocnej navigacii. Profil bez hesla sa uchovava v `sessionStorage` danej karty.
- Host vidi katalog, vyhladavanie a zoradovanie. Pridavanie, uprava, ceny a sprava pouzivatelov vyzaduju prihlasenie; opravnenie kontroluje server.

## Subory

```text
server.js                    Express server a API
404.html                     Vlastna stranka 404
public/
  knihy.html                 Katalog a formulare
  knihy.js                   Zoznam, vyhladavanie a ovladanie formularov
  app.js                     Spolocne HTTP poziadavky a spracovanie odpovedi
  topbar.html                Spolocna navigacia vratane prihlaseneho mena
  pouzivatelia.html / .js     Registracia, zoznam a mazanie pouzivatelov
  prihlasenie.html / .js      Prihlasenie, sessionStorage a odhlasenie
  style.css                  Vzhlad a responzivne rozlozenie
export-db/kniznica_db.sql     Export schemy aj aktualnych udajov databazy
migrations/010-pouzivatelia.sql  Pridanie tabulky do existujucej databazy
test/cvicenie10.test.js       Integracne testy API na docasnych databazach
docs/cvicenie10.md            Splnene ulohy a overenie
.env.example                 Vzor konfiguracie bez hesiel
package.json
package-lock.json
```

## Spustenie

Potrebujete **Node.js 24 alebo novsi**, npm a spustenu databazu MySQL/MariaDB. Mozete pouzit MySQL modul v XAMPP. Apache je potrebny iba pre phpMyAdmin; aplikacia bezi v Node.js.

### 1. Import databazy

[export-db/kniznica_db.sql](export-db/kniznica_db.sql) je export skutocnej databazy: **11 autorov, 17 knih a 2 testovaci pouzivatelia**, primarne kluce, `AUTO_INCREMENT`, jedinecny e-mail a cudzi kluc. Bol vytvoreny v MariaDB 10.11. Obsahuje iba bcrypt hashe testovacich uctov, ziadne hesla v citatelnom tvare ani ucty databazoveho servera. Ceny knih sluzia na precvicenie aplikacie, nejde o aktualny cennik obchodu.

V phpMyAdmin na uvodnej stranke otvorte **Import**, vyberte tento SQL subor a potvrdte import. Vytvori databazu `kniznica_db` a vsetky tri tabulky. Importujte do noveho prostredia, kde tieto tabulky este neexistuju. Existujuce tabulky nemaze ani neprepisuje.

Alternativa cez MySQL klienta v terminali cmd alebo v shelli Linux/macOS:

```sh
mysql -h 127.0.0.1 -P 3306 -u root -p < export-db/kniznica_db.sql
```

Port a pouzivatela prisposobte svojmu serveru; heslo zadate po vyzve. V PowerShell pouzite radsej import cez phpMyAdmin.

Ak uz mate databazu z predchadzajuceho cvicenia, neimportujte cely export druhykrat. Po vybere svojej databazy v phpMyAdmin spustite iba [migrations/010-pouzivatelia.sql](migrations/010-pouzivatelia.sql). Prida tabulku pouzivatelov bez zmeny existujucich knih. Pre prihlasenie uz musi existovat aspon jeden pouzivatel s bcrypt heslom. Pri prvom spusteni v novom prostredi pouzite kompletny export s pripravenymi testovacimi uctami.

### 2. Konfiguracia

Skopirujte `.env.example` do `.env`. V PowerShell:

```powershell
Copy-Item .env.example .env
```

V Linux/macOS pouzite `cp .env.example .env`. Upravte hodnoty podla svojho databazoveho servera:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=kniznica_db
PORT=3000
SESSION_SECRET=
```

| Premenna | Vyznam |
| --- | --- |
| `DB_HOST` | Adresa databazoveho servera |
| `DB_PORT` | Port MySQL/MariaDB, napr. 3306 alebo 3307 |
| `DB_USER` | Vas databazovy pouzivatel |
| `DB_PASSWORD` | Heslo databazoveho pouzivatela |
| `DB_NAME` | Nazov importovanej databazy |
| `PORT` | Port webovej aplikacie |
| `SESSION_SECRET` | Sukromny nahodny kluc na podpis session cookie; pri prazdnej hodnote sa vygeneruje pri starte |

Vzorka je pre lokalne vyvojove prostredie. Pri nastavenom hesle alebo inom porte hodnoty zmente. Aplikacii stacia opravnenia `SELECT`, `INSERT` a `UPDATE` na tabulky `autori` a `knihy`, plus `SELECT`, `INSERT` a `DELETE` na `pouzivatelia`. Pri pouziti obmedzeneho uctu doplnte prava na novu tabulku. Import vykonajte uctom s pravom vytvorit databazu a tabulky. `.env` je v `.gitignore` a patri iba na vas pocitac.

### 3. Instalacia a start

V korenovom priecinku repozitara:

```sh
npm ci
npm start
```

Otvorte **http://127.0.0.1:3000/** alebo adresu vypisanu v terminali, ak ste zmenili `PORT`. Server pocuva na `127.0.0.1` a je urceny na lokalne cvicenie. Ukoncenie: `Ctrl+C`.

Navigacia prepina katalog (`/knihy.html`), pouzivatelov (`/pouzivatelia.html`) a prihlasenie (`/prihlasenie.html`). V exporte su testovacie ucty `adam.kovac@example.com` a `nina.horvathova@example.com` s rovnakym skusobnym heslom **`tajne123`**, podla cvicenia na porovnanie bcrypt soli. Nepouzivajte ich na skutocne osobne udaje.

### Pristup do katalogu

Bez prihlasenia su dostupne knihy, vyhladavanie a zoradovanie. Tlacidla Pridat knihu, Zvysit ceny, Upravit a Zmenit cenu aj stlpec Akcia sa zobrazia az po prihlaseni. Host vidi odkaz **Pre upravu katalogu sa prihlaste.**

Novy pristup vytvori existujuci prihlaseny pouzivatel na stranke Pouzivatelia: vyplni meno, e-mail a heslo a prihlasovacie udaje odovzda novemu pouzivatelovi. Verejna samoregistracia nie je dostupna. Tato jednoducha verzia nema e-mailove pozvanky ani oddelene roly; kazdy takto vytvoreny ucet moze spravovat katalog a pouzivatelov. Posledny ucet nie je mozne vymazat.

Po overeni hesla server vytvori session. Cookie `kniznica.sid` je podpisana, `HttpOnly`, `SameSite=Lax` a plati dve hodiny. `sessionStorage` obsahuje len verejny profil; server ho nepouziva ako dokaz pristupu. GET `/api/prihlasenie` obnovuje aktualny stav pri nacitani stranky a navrate do karty. Pri odhlaseni sa serverova session zrusi, pri odstraneni uctu sa jeho dalsie poziadavky zamietnu.

Session su v pamati jedneho lokalneho Node.js procesu; po restarte sa treba prihlasit znova. Aplikacia zostava urcena na lokalne cvicenie. Pri `NODE_ENV=production` sa cookie posiela iba cez HTTPS; verejne nasadenie by vyzadovalo aj trvale ulozisko session a nahradenie testovacich uctov. Kluc `SESSION_SECRET` patri iba do ignorovaneho `.env`.

## Databaza

```text
autori                         knihy
id (PK, AUTO_INCREMENT)  1 ── N autor_id (FK → autori.id)
meno                           id (PK, AUTO_INCREMENT)
krajina                        nazov
                               rok_vydania
                               cena DECIMAL(10,2)
```

Tabulky pouzivaju InnoDB a UTF-8 (`utf8mb4`). Zmena ID autora sa prenasa cez `ON UPDATE CASCADE`; odstranenie autora s knihami blokuje cudzi kluc. Pridanie noveho autora a jeho knihy prebieha v jednej transakcii. Backend rozpoznava aj jednoduchsiu schemu z cvicenia so stlpcami `autor` a `rok`; prilozeny export pouziva relacnu schemu vyssie.

`pouzivatelia`: `id INT AUTO_INCREMENT PRIMARY KEY`, `meno VARCHAR(100)`, `email VARCHAR(150) UNIQUE`, `heslo_hash VARCHAR(255)` a `vytvoreny TIMESTAMP DEFAULT CURRENT_TIMESTAMP`. Nove hesla vytvara server cez `bcrypt.hash(heslo, 10)`, pri vstupe ich overuje `bcrypt.compare()`.

## API

| Metoda | Cesta | Telo JSON / vysledok |
| --- | --- | --- |
| `GET` | `/api/knihy` | Zoznam: `id`, `nazov`, `autor`, `rok`, `cena`; parametre `hladat`, `zoradit`, `smer` |
| `POST` | `/api/knihy` | `{ "nazov": "Nova kniha", "autor": "Jan Novak", "rok": 2026, "cena": 12.50 }`; odpoved `201` a `{ "id": ... }` |
| `PUT` | `/api/knihy/:id` | Uprava nazvu, autora, roku a pripadne ceny; odpoved `200` |
| `PATCH` | `/api/knihy/:id/cena` | `{ "cena": 19.95 }`; zmena iba ceny jednej knihy, odpoved `200`, neexistujuce ID `404` |
| `PATCH` | `/api/knihy/zvysenie-ceny` | `{ "percento": 10 }`; odpoved `{ "pocet": ... }` |
| `GET` | `/api/pouzivatelia` | Zoznam obsahuje iba `id`, `meno`, `email` |
| `POST` | `/api/pouzivatelia` | `{ "meno": "Jan Novak", "email": "jan@example.com", "heslo": "tajne123" }`; odpoved `201` |
| `DELETE` | `/api/pouzivatelia/:id` | Odstrani pouzivatela podla ID; odpoved `200`, pri neexistujucom ID `404` |
| `POST` | `/api/prihlasenie` | `{ "email": "jan@example.com", "heslo": "tajne123" }`; odpoved `{ "sprava": "...", "pouzivatel": { "id": 1, "meno": "...", "email": "..." } }` |
| `GET` | `/api/prihlasenie` | Aktualny verejny profil `{ "pouzivatel": ... }`, pre hosta `{ "pouzivatel": null }` |
| `POST` | `/api/odhlasenie` | Zrusi serverovu session a odstrani cookie |

GET `/api/knihy`, stav prihlasenia a prihlasovaci formular su verejne. Vsetky zapisy do knih a cely endpoint `/api/pouzivatelia` vyzaduju platnu session; host dostane `401`. Pri zapisoch z cudzieho weboveho povodu server vrati `403`.

Priklad filtrovania: `/api/knihy?hladat=Danylo&zoradit=cena&smer=DESC`. Platne stlpce su `id`, `nazov`, `autor`, `rok`, `cena`; neplatny nazov pouzije `id`. Smer `DESC` radi zostupne, inak sa pouzije `ASC`. Vyhladavanie pouziva parametre `?`, stlpec sa vybera vyhradne z whitelistu. Nastavenia filtra a poradia zostanu aktivne po uprave knihy aj po zvyseni cien.

Registracia vyzaduje neprazdne meno, platny e-mail a heslo dlhe aspon 6 znakov, najviac 72 bajtov UTF-8 (limit bcrypt). E-maily sa orezu a prevedu na male pismena; duplicita vracia `409`. Nespravne heslo aj neexistujuci e-mail vracaju rovnaku odpoved `401`. Registracia a prihlasenie maju spolocny limit 60 pokusov za 15 minut z jednej IP; prekrocenie vracia `429` a `Retry-After`.

Pri zapise poslite `Content-Type: application/json`. Rok musi byt cele cislo 1–9999, cena nezaporne cislo najviac s dvoma desatinnymi miestami. Vynechana cena pri `PUT` zachova aktualnu cenu, `null` cenu odstrani. Pri citani sa hodnota typu `DECIMAL` vracia ako retazec (napr. `"12.50"`), chybajuca cena ako `null`.

Zvysenie moze byt 0,01 az 100 %. Meni vsetky knihy s kladnou cenou, aj ked je zoznam filtrovany. Nulove a chybajuce ceny zachova.

Neplatne udaje vracaju `400`, neexistujuca kniha alebo cesta `404`, nejednoznacny autor alebo prekrocenie rozsahu ceny `409` a nedostupna databaza `503`. SQL hodnoty sa odovzdavaju cez parametre `?`; texty knih sa v prehliadaci vkladaju cez `textContent`.

## Rychla kontrola

1. Otvorte katalog a skontrolujte 17 importovanych knih.
2. Vyhladajte knihu a vyhladavanie vymazte.
3. Prihlaste sa testovacim uctom. Pridajte knihu, obnovte stranku a overte, ze zostala ulozena.
4. Kliknite na **Upravit**, zmente nazov, autora alebo rok a ulozte cez `PUT`. Tlacidlo **Zmenit cenu** otvori samostatny formular `#cena` a ulozi cenu cez `PATCH`; filter aj poradie zostanu zachovane.
5. Potvrdte zvysenie cien a overte cenu aj po obnoveni stranky. Tato akcia realne meni databazu.
6. Otvorte `/neexistuje`: zobrazi sa vlastna stranka s HTTP stavom `404` a odkazom spat.

## Integracne testy

Testy potrebuju dostupny MySQL/MariaDB server a ucet s pravom vytvorit a odstranit **docasne testovacie databazy**. Predvolene pouzivaju `127.0.0.1:3307`, pouzivatela `root` bez hesla. Nastavenia mozno zmenit premennymi `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`.

```powershell
$env:TEST_DB_PORT = '3306'
npm test
```

Pri nasom porte 3307 staci `npm test`. Testy overuju obe schemy knih, SQL filtre, registraciu, rozdielne soli, subeznu duplicitu e-mailu, bezpecne odpovede, prihlasovanie, mazanie, chyby databazy a obmedzenie pokusov. Pouzivaju databazy s predponou `dbs_test_10_`; databazu `kniznica_db` nemenia.

## Dalsie zmeny cez Git

```sh
git status
git add server.js public README.md
git commit -m "Update book catalog"
git push
```

Po zmene databazy vytvorte novy export do `export-db/kniznica_db.sql` a pridajte ho do dalsieho commitu. Pred odoslanim skontrolujte `git diff --staged`. Hesla, `.env` a `node_modules` do repozitara nepatria.
