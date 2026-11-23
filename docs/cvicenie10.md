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

Prihlasenie uchovava verejny profil v `sessionStorage` podla zadania a navyse vytvara serverovu session. Host moze citat katalog; zapisy do knih a sprava pouzivatelov vyzaduju platnu session. Novy ucet vytvara uz prihlaseny pouzivatel. Samostatne roly ani e-mailove pozvanky sa nezavadzaju.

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
- Overenie pristupu: host nema tlacidla na zmeny ani stlpec Akcia, no vyhladavanie a zoradovanie funguju. API zapis vrati `401` aj pri podvrhnutom profile v `sessionStorage`. Po prihlaseni sa ovladanie zobrazi; odhlasenie alebo odstranenie uctu zrusi pristup. Cookie je HttpOnly a SameSite=Lax. Posledny ucet sa neda vymazat.

Snimky overenia: [katalog pre hosta](screenshots/katalog.png), [sprava katalogu](screenshots/katalog-sprava.png), [pouzivatelia](screenshots/pouzivatelia.png), [bcrypt hashe v phpMyAdmin](screenshots/phpmyadmin.png).
