# Cvičenie 10 — úlohy a overenie

## Splnené časti

| Požiadavka | Implementácia |
| --- | --- |
| SQL `WHERE … LIKE`, `ORDER BY` | `server.js`: GET `/api/knihy?hladat=…&zoradit=…&smer=…`, whitelist piatich stĺpcov a parametre pre hľadaný text |
| Ovládanie filtra, poradia a resetu | `public/knihy.html`, `public/knihy.js`; po úprave ceny zostanú nastavenia zachované |
| Tabuľka používateľov | `migrations/010-pouzivatelia.sql`, úplný export v `export-db/kniznica_db.sql` |
| Bcrypt s cost factor 10 | `server.js`, balík `bcryptjs`; na serveri sa používa `hash()` a `compare()` |
| Zoznam, registrácia, mazanie | GET/POST `/api/pouzivatelia`, DELETE `/api/pouzivatelia/:id`; zoznam neobsahuje heslá ani hashe |
| Prihlásenie | POST `/api/prihlasenie`; verejný profil v úspešnej odpovedi, rovnaká správa 401 pri nesprávnych údajoch |
| Stránka používateľov | `public/pouzivatelia.html`, `public/pouzivatelia.js`; potvrdenie pred vymazaním |
| Prihlasovací formulár a odhlásenie | `public/prihlasenie.html`, `public/prihlasenie.js`; kľúč `prihlasenyPouzivatel` v `sessionStorage` |
| Spoločná navigácia a bonus | `public/topbar.html`, `public/app.js`; meno prihláseného používateľa aj v katalógu |

Prihlásenie plní model zo zadania: overenie hesla a stav v danej karte prehliadača. Stav v `sessionStorage` nie je dôkazom oprávnenia na serveri; toto cvičenie nezavádza roly ani serverové relácie.

## Vykonané kontroly 23. 11. 2026

- Integračné testy `npm test` pre relačnú aj jednoduchú schému kníh: filtre, bezpečné zoradenie, validácia, soli, unikátny e-mail aj pri súbežnej registrácii, prihlásenie, mazanie, 404, 503 a limit pokusov.
- V Chrome sa otestovala registrácia troch používateľov, zrušenie a potvrdenie mazania tretieho, duplicita e-mailu, chybný a neexistujúci účet, správne prihlásenie a odhlásenie.
- Pri filtrovaní autora Danylo a cene DESC sa v dočasnej databáze upravila cena knihy Biela noc. Zoznam sa znovu správne zoradil a filter aj smer zostali zachované. Overilo sa aj hromadné zvýšenie cien.
- Zoznam používateľov zobrazil chybu pri nedostupnom API a tlačidlo opakovania úspešne obnovilo údaje. Text obsahujúci HTML sa vykreslil ako text; počas testu nevznikli JavaScriptové chyby stránky.
- Všetky tri stránky sa overili pri šírkach 320, 375, 768 a 1280 px bez vodorovného pretečenia stránky.
- V hlavnej databáze boli cez formulár vytvorení Adam Ukážka, Nina Ukážka a Martin Ukážka. Martin bol vymazaný tlačidlom a potvrdením. Dva zostávajúce účty sú zámerne iba ukážkové adresy `example.com`.
- V phpMyAdmin, tabuľka `pouzivatelia`, Prehľad so zobrazením úplných textov, sa overili dva rozdielne bcrypt hashe `$2b$10$…` pre rovnaké skúšobné heslo `tajne123`. V databáze sa nenachádza otvorené heslo.
- Pôvodných päť kníh zostalo po skúšaní nezmenených. Testy úprav cien prebiehali v dočasných databázach.

Snímky overenia: [katalóg](screenshots/katalog.png), [používatelia](screenshots/pouzivatelia.png), [bcrypt hashe v phpMyAdmin](screenshots/phpmyadmin.png).

## Kontrolné otázky

**Prečo whitelist pri ORDER BY?** Názov stĺpca je súčasť SQL syntaxe, nemožno ho bezpečne dosadiť ako bežnú hodnotu cez `?`. Whitelist dovolí len známe názvy; cudzí SQL fragment sa do dopytu nedostane. Hľadaný text naopak odovzdávame cez parametre.

**Šifrovanie a hashovanie:** Šifrovanie možno s kľúčom obrátiť a získať pôvodný text. Pri hashovaní hesla pôvodné heslo neobnovujeme: pomocou bcrypt overujeme zhodu zadanej hodnoty s uloženým hashom.

**Prečo sú hashe rovnakých hesiel rozdielne?** Bcrypt vytvára pri každom `hash()` náhodnú soľ. Soľ aj nastavenie náročnosti sú obsiahnuté vo výslednom hashi; `compare()` ich použije pri overení. Cost factor 10 znamená exponenciálnu náročnosť založenú na hodnote 2¹⁰, nie iba desať jednoduchých iterácií.

**Prečo nie SELECT * pri zozname používateľov?** Zoznam potrebuje iba `id`, `meno` a `email`. `SELECT *` by zbytočne prenášal aj citlivý `heslo_hash` do prehliadača.

**Prečo rovnaká chyba pri zlom hesle a neznámom e-maile?** Odpoveď neprezradí, či daný e-mail patrí registrovanému účtu.

**Prečo neukladáme node_modules do Gitu?** Závislosti sa dajú obnoviť cez `npm ci` podľa `package-lock.json`. Do Gitu patria deklarácie a uzamknuté verzie, nie tisíce vygenerovaných súborov závislých od prostredia.
