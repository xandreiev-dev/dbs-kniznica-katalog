# Kniznica — katalog knih

Projekt z cviceni predmetu Databazy a internet, vratane cviceni 10, 11 a 12. Autor: **Danylo Andreiev**.

HTML, CSS a JavaScript v prehliadaci, Node.js + Express na serveri, MySQL/MariaDB ako databaza.

![Katalog knih](docs/screenshots/katalog.png)

## Funkcie

- Katalog s autorom, rokom, cenou, skladom a kategoriou. SQL LIKE, zoradenie piatich stlpcov v oboch smeroch, zapamatanie filtra.
- Po prihlaseni pridavanie a uprava knih, samostatna zmena ceny cez PATCH a hromadne zvysenie cien s potvrdenim.
- Registracia, zoznam a mazanie pouzivatelov; bcrypt hesla s cost factor 10. Zoznam obsahuje iba id, meno, email.
- HttpOnly prihlasovacia cookie user_id, zistenie stavu cez /api/me, odhlasenie v spolocnej navigacii.
- Pozicanie dostupnej knihy, vratenie vlastnej aktivnej vypozicky a mazanie vlastnej vratenej historie. Sklad a vypozicka sa menia v jednej transakcii.
- Pat SQL zostav na stranke Vystupy (SQL): dynamicke stlpce, pocet zaznamov a obnova poslednej zostavy.
- Svetly a tmavy rezim, mobilne rozlozenie, hlasenia chyb a vlastna stranka 404.
- Konfiguracia cez dotenv, CORS pre nastaveny povod s credentials a GET /health na kontrolu spojenia s databazou.

## Spustenie

Potrebujete Node.js 24 alebo novsi, npm a MySQL/MariaDB. XAMPP poskytuje databazu; Apache je potrebny pre phpMyAdmin, aplikacia bezi v Node.js.

1. V phpMyAdmin otvorte na uvodnej stranke Import a vyberte [db-export/kniznica_db.sql](db-export/kniznica_db.sql). Vytvori kniznica_db so styrmi tabulkami. Importujte do noveho prostredia, kde tabulky este neexistuju; export nemaze existujuce tabulky.
2. Skopirujte .env.example do .env a upravte pripojenie:

   ```powershell
   Copy-Item .env.example .env
   ```

   ```dotenv
   NODE_ENV=development
   HOST=127.0.0.1
   PORT=3000
   CORS_ORIGIN=http://localhost:3000
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=kniznica_db
   SESSION_SECRET=
   TRUST_PROXY=
   ```

   Port prisposobte databaze, napr. 3306 alebo 3307. CORS_ORIGIN je adresa klienta bez koncovej lomky. SESSION_SECRET je sukromny kluc podpisu session; prazdna hodnota znamena nahodny kluc pri starte. .env sa neodosiela do Gitu. dotenv nacita subor aj pri priamom spusteni node server.js; nastavene systemove premenne maju prednost.
3. V koreni repozitara spustite:

   ```sh
   npm ci
   npm start
   ```

4. Otvorte http://127.0.0.1:3000/ alebo adresu vypisanu pri inom PORT. Ukoncenie cez Ctrl+C.

Testovacie ucty z cvicenia: adam.kovac@example.com a nina.horvathova@example.com, heslo **tajne123**. Rovnaka hodnota sluzi na porovnanie roznych bcrypt soli. Na stranke Pouzivatelia sa da vytvorit aj vlastny ucet.

### Kontrola pred nasadenim (cvicenie 12)

GET **/health** vykona SELECT 1. Pri dostupnej databaze vrati 200 a `{"status":"ok","database":"ok"}`, pri nedostupnej 503 a `{"status":"error","database":"unavailable"}`. Odpoved sa necachuje a neobsahuje konfiguraciu, hesla ani SQL chyby.

CORS povoluje CORS_ORIGIN a credentials, vratane preflight OPTIONS pre POST/PUT/PATCH/DELETE. Poziadavky z vlastneho povodu aplikacie a klienti bez hlavicky Origin ostavaju funkcne. Cudzi nepozvany povod dostane 403 pred vykonanim zapisu. CORS nenahradza prihlasenie.

Pre produkcny rezim nastavte NODE_ENV=production, vlastny SESSION_SECRET a CORS_ORIGIN na skutocnu HTTPS adresu klienta. HOST mozno zmenit na 0.0.0.0, ak ma byt Node dostupny mimo pocitaca. Ak HTTPS ukoncuje lokalny reverzny proxy server, nastavte TRUST_PROXY=loopback; pri inom proxy uvedte jeho konkretnu doveryhodnu IP adresu alebo rozsah. Prazdna hodnota proxy hlavickam neveri. Produkcne cookies maju Secure, preto prihlasenie overujte cez HTTPS, nie cez obycajne HTTP.

Toto cvicenie pripravuje konfiguraciu a kontrolu aplikacie; nenastavuje verejny hosting. Pred skutocnou prevadzkou by bolo potrebne aj trvale ulozisko session namiesto pamate procesu a obmedzenie verejnej spravy pouzivatelov, ktoru pozaduje cvicenie 10. Postup a vykonane kontroly su v [cvicenie 12](docs/cvicenie12.md).

### Aktualizacia existujucej databazy

Po kompletnom importe migracie neopakujte. Pri starsom stave najskor vytvorte tabulku pouzivatelov pomocou migrations/010-pouzivatelia.sql, ak este chyba. Potom spustite:

```sh
npm run migrate:11
```

Skript prida chybajuce stlpce a tabulku vypoziciek. Pri prvom vytvoreni vlozi tri zaznamy z PDF, ak existuje pouzivatel 1 a knihy 1, 2, 3; dve aktivne vypozicky odrata zo skladu. Pri dalsom spusteni nezdvoji zaznamy ani nenastavi sklad znova. Samotny subor migrations/011-vypozicky.sql je urceny na jednorazove spustenie.

Migracia potrebuje CREATE/ALTER. Pri obmedzenom ucte mozno nastavit MIGRATION_DB_USER a MIGRATION_DB_PASSWORD. Aplikacii stacia SELECT/INSERT/UPDATE na autori a knihy, SELECT/INSERT/DELETE na pouzivatelia a SELECT/INSERT/UPDATE/DELETE na vypozicky.

## Pristup a ulozenie stavu

Podla cvicenia 10 su **zoznam, registracia a mazanie pouzivatelov verejne**, vratane GET /api/pouzivatelia bez prihlasenia. Predosle obmedzenie bolo odstranene, aby API zodpovedalo zadaniu. Toto je lokalna vyucbova aplikacia, nie verejna sprava osobnych uctov.

Host cita katalog aj prve styri SQL zostavy. Upravy knih, pozicanie, vratenie, mazanie vratenej historie a Moje vypozicky vyzaduju prihlasenie overene serverom. Katalog pred prihlasenim skryva tlacidla na zmeny. Samostatne roly ani pozvanky nie su sucastou tejto verzie.

Server nastavi user_id a podpisanu session cookie kniznica.sid: HttpOnly, SameSite=Lax, cesta /, platnost jedna hodina. user_id musi zodpovedat platnej serverovej session, podvrhnutie samotneho ID pristup neudeli. Odhlasenie zrusi obe cookies aj session. Session su v pamati procesu, po restarte sa treba prihlasit znova. NODE_ENV=production vyzaduje HTTPS.

prihlasenie.js ulozi verejny profil do sessionStorage.prihlasenyPouzivatel podla cvicenia 10. Server overuje skutocne prihlasenie cez cookies. localStorage obsahuje iba nastavenia:

| Kluc | Hodnota |
| --- | --- |
| tema | dark alebo light |
| poslednyFilter | JSON s hladat, zoradit, smer |
| poslednyVystup | JSON s typ, nazovZostavy |

## Databaza a export

Export obsahuje **11 autorov, 17 knih, 3 pouzivatelov a 3 vypozicky**. InnoDB a utf8mb4; knihy.autor_id odkazuje cudzim klucom na autori.id. Backend podporuje aj jednoduchu schemu z podkladov so stlpcami autor a rok.

knihy ma navyse pocet_kusov INT NOT NULL DEFAULT 3 a kategoria VARCHAR(50) NOT NULL DEFAULT 'Beletria'. vypozicky obsahuje id, pouzivatel_id, kniha_id, datum_vypozicky, vratena a nullable poznamka VARCHAR(200).

Aktualny export pre cvicenie 11 je v **db-export/kniznica_db.sql**. V export-db/kniznica_db.sql je rovnaka kopia pre predchadzajuce zadanie. SQL obsahuje schemu, udaje a bcrypt hashe, nie prihlasovacie udaje databazoveho servera. Ceny sluzia na cvicenie.

## API

| Metoda a cesta | Vstup / vysledok |
| --- | --- |
| GET /api/knihy | Knihy; parametre hladat, zoradit, smer |
| POST /api/knihy | {nazov, autor, rok, cena}; 201 |
| PUT /api/knihy/:id | Uprava nazvu, autora, roku a volitelne ceny |
| PATCH /api/knihy/:id/cena | {cena}; zmena len ceny |
| PATCH /api/knihy/zvysenie-ceny | {percento}; pocet upravenych knih |
| GET /api/pouzivatelia | Verejny zoznam bez hesiel a hashov |
| POST /api/pouzivatelia | {meno, email, heslo}; registracia, 201 |
| DELETE /api/pouzivatelia/:id | Mazanie pouzivatela, jeho historie a vratenie aktivnych knih do skladu |
| POST /api/prihlasenie | {email, heslo}; cookie a verejny profil |
| GET /api/me | 200 {prihlaseny:true,pouzivatel:{id,meno,email}}, host 401 {prihlaseny:false} |
| GET /health | 200 pri spojeni s databazou, 503 pri nedostupnej databaze |
| GET /api/prihlasenie | Starsia kompatibilna cesta {pouzivatel:...}, host null |
| POST /api/odhlasenie | Zrusi prihlasenie |
| POST /api/vypozicky | {kniha_id}; vlastna vypozicka, 201; nedostupna kniha 400 |
| PATCH /api/vypozicky/:id/vratit | Iba vlastna aktivna vypozicka; ina alebo uz vratena 404 |
| DELETE /api/vypozicky/vratene | Zmaze iba vlastne vratene zaznamy a vrati pocet |
| GET /api/vystupy/:typ | SQL zostava; neznamy typ 400 |

| Typ zostavy | Podmienky a poradie |
| --- | --- |
| lacne-dostupne | Sklad > 0 AND cena <= 15; cena ASC |
| tolkien-herbert | (Tolkien OR Herbert) AND rok > 1950; rok ASC |
| scifi-fantasy-obdobie | Kategoria IN (Sci-Fi, Fantasy), rok BETWEEN 1935 AND 1985; kategoria ASC, cena DESC |
| rizikove-vypozicky | Nevratene AND (poznamka IS NOT NULL OR datum < 2026-11-20); datum ASC |
| moje-vypozicky | JOIN knih a vlastnych vypoziciek; vratena ASC, datum DESC; host 401 |

Moje vypozicky zobrazuju aj vratenu historiu, podla SQL v PDF. SQL hodnoty su parametrizovane, ORDER BY je z whitelistu. Datum je retazec YYYY-MM-DD, cena DECIMAL je retazec alebo null. V zostavach sa null zobrazuje ako NULL.

Registracia vyzaduje meno, platny e-mail a heslo od 6 znakov do 72 bajtov UTF-8. Duplicita vracia 409, nespravne prihlasenie 401. Registracia a prihlasenie maju spolocny limit 60 pokusov za 15 minut z jednej IP. Zapisy vyzaduju JSON; neplatne udaje vracaju 400, chyba pripojenia 503. PATCH ceny zachova ostatne udaje, PUT bez ceny zachova povodnu cenu.

## Overenie

```sh
npm test
```

Testy potrebuju databazovy ucet s pravom vytvorit a odstranit docasne databazy. Predvolene 127.0.0.1:3307, root bez hesla. Nastavenia: TEST_DB_HOST, TEST_DB_PORT, TEST_DB_USER, TEST_DB_PASSWORD. Pouzivaju docasne databazy dbs_test_10_*, dbs_test_11_* a dbs_test_12_*.

Dna 30. 11. 2026 preslo **45 testov** pre obe schemy: cvicenie 10, cookies, vsetky zostavy a hranicne podmienky SQL, subezne pozicanie posledneho kusu, dvojite vratenie, vlastnictvo a rollback pri chybe zapisu. V Chrome sa overila registracia a DELETE z formulara, sessionStorage, vsetky zostavy, pozicanie/vratenie/historia, obnova nastaveni, chyby API a rozlozenie pri sirkach 320, 375, 768 a 1280 px.

Cvicenie 12 pridava testy healthchecku, povoleneho aj zamietnuteho CORS, credentials a preflightu, produkcnych cookies a chyb, nacitania .env bez specialnych prepinacov Node.js a cistoty Git historie. Dna 7. 12. 2026 preslo vsetkych **55 testov** cviceni 10-12 a kontrola funkcnosti v Chrome cez lokalny HTTPS proxy pri NODE_ENV=production.

Podrobnosti: [cvicenie 10](docs/cvicenie10.md), [cvicenie 11](docs/cvicenie11.md), [cvicenie 12](docs/cvicenie12.md). Rozhranie je v public/, API v server.js, migracia v scripts/migrate11.js a migrations/011-vypozicky.sql. Pri zmene udajov obnovte obe kopie SQL exportu. .env a node_modules do Gitu nepatria.
