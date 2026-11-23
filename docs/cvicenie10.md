# Cvicenie 10 — ulohy a overenie

## Splnene casti

| Poziadavka | Implementacia |
| --- | --- |
| SQL `WHERE … LIKE`, `ORDER BY` | `server.js`: GET `/api/knihy?hladat=…&zoradit=…&smer=…`, whitelist piatich stlpcov a parametre pre hladany text |
| Ovladanie filtra, poradia a resetu | `public/knihy.html`, `public/knihy.js`; po uprave ceny zostanu nastavenia zachovane |
| Samostatna zmena ceny z predchadzajuceho cvicenia | `server.js`: PATCH `/api/knihy/:id/cena`; `public/knihy.html`: pole `id="cena"`; `public/knihy.js`: tlacidlo Zmenit cenu, nacitanie `#cena` a odoslanie `{ cena }` |
| Cena v tabulke a uprava knihy | `public/knihy.js`: vykreslenie `kniha.cena` do piatej bunky; tlacidlo Upravit otvara formular, ktory odosiela PUT `/api/knihy/:id` |
| Tabulka pouzivatelov | `migrations/010-pouzivatelia.sql`, uplny export v `export-db/kniznica_db.sql` |
| Bcrypt s cost factor 10 | `server.js`, balik `bcryptjs`; na serveri sa pouziva `hash()` a `compare()` |
| Zoznam, registracia, mazanie | GET/POST `/api/pouzivatelia`, DELETE `/api/pouzivatelia/:id`; zoznam neobsahuje hesla ani hashe |
| Prihlasenie | POST `/api/prihlasenie`; verejny profil v uspesnej odpovedi, rovnaka sprava 401 pri nespravnych udajoch |
| Stranka pouzivatelov | `public/pouzivatelia.html`, `public/pouzivatelia.js`; potvrdenie pred vymazanim |
| Prihlasovaci formular a odhlasenie | `public/prihlasenie.html`, `public/prihlasenie.js`; kluc `prihlasenyPouzivatel` v `sessionStorage` |
| Spolocna navigacia a bonus | `public/topbar.html`, `public/app.js`; meno prihlaseneho pouzivatela aj v katalogu |

Prihlasenie plni model zo zadania: overenie hesla a stav v danej karte prehliadaca. Stav v `sessionStorage` nie je dokazom opravnenia na serveri; toto cvicenie nezavadza roly ani serverove relacie.

## Vykonane kontroly 23. 11. 2026

- Integracne testy `npm test` pre relacnu aj jednoduchu schemu knih: filtre, bezpecne zoradenie, validacia, soli, unikatny e-mail aj pri subeznej registracii, prihlasenie, mazanie, 404, 503 a limit pokusov.
- V Chrome sa otestovala registracia troch pouzivatelov, zrusenie a potvrdenie mazania tretieho, duplicita e-mailu, chybny a neexistujuci ucet, spravne prihlasenie a odhlasenie.
- Pri filtrovani autora Danylo a cene DESC sa v docasnej databaze upravila cena knihy Biela noc. Zoznam sa znovu spravne zoradil a filter aj smer zostali zachovane. Overilo sa aj hromadne zvysenie cien.
- Zoznam pouzivatelov zobrazil chybu pri nedostupnom API a tlacidlo opakovania uspesne obnovilo udaje. Text obsahujuci HTML sa vykreslil ako text; pocas testu nevznikli JavaScriptove chyby stranky.
- Vsetky tri stranky sa overili pri sirkach 320, 375, 768 a 1280 px bez vodorovneho pretecenia stranky.
- Cez formular sa overilo vytvorenie troch uctov a odstranenie jedneho tlacidlom s potvrdenim. V hlavnej databaze zostavaju Adam Kovac a Nina Horvathova s testovacimi adresami `example.com`.
- V phpMyAdmin, tabulka `pouzivatelia`, Prehlad so zobrazenim uplnych textov, sa overili dva rozdielne bcrypt hashe `$2b$10$…` pre rovnake skusobne heslo `tajne123`. V databaze sa nenachadza otvorene heslo.
- Povodnych pat knih zostalo po skusani nezmenenych. Testy uprav cien prebiehali v docasnych databazach.
- Katalog bol nasledne rozsireny o 12 knih s autormi, rokmi a cenami. Aktualny export obsahuje 17 knih a 11 autorov; povodne knihy a pouzivatelia zostali zachovani.
- Dodatocna kontrola podla pripomienok: samostatny PATCH ceny, pole `#cena`, zobrazenie ceny v tabulke a PUT uprava knihy. Integracne testy overuju aj zachovanie ostatnych udajov pri PATCH, nulovu cenu, opakovane ulozenie rovnakej ceny a chyby 400/404.

Snimky overenia: [katalog](screenshots/katalog.png), [pouzivatelia](screenshots/pouzivatelia.png), [bcrypt hashe v phpMyAdmin](screenshots/phpmyadmin.png).

## Kontrolne otazky

**Preco whitelist pri ORDER BY?** Nazov stlpca je sucast SQL syntaxe, nemozno ho bezpecne dosadit ako beznu hodnotu cez `?`. Whitelist dovoli len zname nazvy; cudzi SQL fragment sa do dopytu nedostane. Hladany text naopak odovzdavame cez parametre.

**Sifrovanie a hashovanie:** Sifrovanie mozno s klucom obratit a ziskat povodny text. Pri hashovani hesla povodne heslo neobnovujeme: pomocou bcrypt overujeme zhodu zadanej hodnoty s ulozenym hashom.

**Preco su hashe rovnakych hesiel rozdielne?** Bcrypt vytvara pri kazdom `hash()` nahodnu sol. Sol aj nastavenie narocnosti su obsiahnute vo vyslednom hashi; `compare()` ich pouzije pri overeni. Cost factor 10 znamena exponencialnu narocnost zalozenu na hodnote 2¹⁰, nie iba desat jednoduchych iteracii.

**Preco nie SELECT * pri zozname pouzivatelov?** Zoznam potrebuje iba `id`, `meno` a `email`. `SELECT *` by zbytocne prenasal aj citlivy `heslo_hash` do prehliadaca.

**Preco rovnaka chyba pri zlom hesle a neznamom e-maile?** Odpoved neprezradi, ci dany e-mail patri registrovanemu uctu.

**Preco neukladame node_modules do Gitu?** Zavislosti sa daju obnovit cez `npm ci` podla `package-lock.json`. Do Gitu patria deklaracie a uzamknute verzie, nie tisice vygenerovanych suborov zavislych od prostredia.
