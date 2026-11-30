# Cvicenie 11 — stav webu, vypozicky a SQL vystupy

Implementacia podla cvicenie11-text-studenti.pdf; samostatny bonus v PDF nie je. Kontrola: 30. 11. 2026.

| Cast PDF | Subory a spravanie |
| --- | --- |
| 1.1 Cookies | server.js, package.json: cookie-parser, HttpOnly user_id, SameSite=Lax, maxAge 3600000, path / |
| 1.1 Prihlasenie a odhlasenie | POST /api/prihlasenie, GET /api/me, POST /api/odhlasenie; verejny profil bez hasha |
| 1.2 Navigacia | public/topbar.html, public/app.js: Vystupy, temaBtn, stavPrihlasenia, Odhlasit |
| 1.2 Tmavy rezim | public/style.css, public/app.js: body.dark-mode, localStorage tema: dark / light |
| Posledny filter z uvodu | public/knihy.js: localStorage poslednyFilter, obnova hladania a poradia |
| 2.1 CREATE / ALTER / INSERT / UPDATE | migrations/011-vypozicky.sql, scripts/migrate11.js: vypozicky, sklad, kategoria, poznamka a tri zaznamy z PDF |
| 2.2 Pozicanie | POST /api/vypozicky, vlastnik z cookie, CURDATE, odratanie skladu v transakcii |
| 2.2 Vratenie | PATCH /api/vypozicky/:id/vratit; iba vlastna aktivna vypozicka, sklad sa zvysi raz |
| 2.2 Mazanie | DELETE /api/vypozicky/vratene; iba vlastna vratena historia, odpoved s poctom |
| 2.3 Tlacidlo | public/knihy.js: Pozicat odosiela {kniha_id:kniha.id}, obnovi sklad a zachova filter |
| 3.2 SQL zostavy | server.js: GET /api/vystupy/:typ, pat typov, neznamy typ 400 |
| 3.3 Rozhranie | public/vystupy.html, public/vystupy.js: data-typ, Object.keys pre hlavicku, textContent, null ako NULL |
| 3.3 Obnova zostavy | localStorage poslednyVystup s {typ,nazovZostavy}, nacitanie po obnoveni |
| 4 Export | db-export/kniznica_db.sql, rovnaka kopia v starsom export-db/kniznica_db.sql |

ID prvkov: vystupyTlacidla, vystupInfo, vystupTabulka, vystupHead, vystupBody. Typy zostav: lacne-dostupne, tolkien-herbert, scifi-fantasy-obdobie, rizikove-vypozicky, moje-vypozicky.

Podmienky, stlpce aj poradie su podla SQL prikazov v PDF. Tolkien/Herbert maju zatvorky okolo OR. BETWEEN zahrna 1935 aj 1985. Rizikove vypozicky pouzivaju datum striktne pred 2026-11-20 a IS NOT NULL. Moje vypozicky zahrnaju aj vratene zaznamy, tak ako SQL v PDF. Relacna tabulka autorov sa pripaja cez JOIN; API vracia rovnake stlpce ako jednoducha schema z podkladov.

Server zachovava podpisanu session aj pozadovanu cookie user_id: zmena samotneho ID v cookie nemoze prehlasit pouzivatela za inu osobu. Prihlasenie sa neoveruje cez sessionStorage.

## Overenie

- npm test: 45 uspesnych testov. Obe schemy, migracia a opakovane spustenie, presne vysledky zostav, hranice cien/rokov/datumov, vlastnictvo, nedostupny sklad, subezne operacie a rollback pri vyvolanej chybe databazy.
- Chrome: verejny zoznam bez hasha, registracia a DELETE z formulara, sessionStorage, HttpOnly cookie nedostupna cez document.cookie, prihlasenie/odhlasenie, vsetky zostavy, obnova zostavy/temy/filtra, pozicanie, vratenie a mazanie vratenej historie.
- Styri podstranky pri sirkach 320, 375, 768 a 1280 px. Svetla aj tmava tema, obnova po chybe API, neplatne ulozene nastavenia, vlastna 404. Bez JavaScriptovych chyb pri tychto kontrolach.
- Export bol importovany do docasnej databazy pre testy rozhrania. Hlavna databaza zostala nezmenena.

![SQL vystupy vo svetlom rezime](screenshots/vystupy-light.png)

![SQL vystupy v tmavom rezime](screenshots/vystupy-dark.png)
