# Cvicenie 10 — poziadavky a opravy

Aktualny stav po kontrole pripomienok z hodnotenia, 30. 11. 2026.

| Poziadavka | Implementacia a kontrola |
| --- | --- |
| SQL LIKE a ORDER BY | server.js: GET /api/knihy, hladat, zoradit, smer; whitelist piatich stlpcov |
| Ovladanie filtra a resetu | public/knihy.html, public/knihy.js; nastavenia zostavaju po uprave |
| Samostatna zmena ceny | PATCH /api/knihy/:id/cena; pole id="cena", tlacidlo Zmenit cenu, telo {cena} |
| Cena a uprava knihy | kniha.cena v tabulke; tlacidlo Upravit odosiela PUT /api/knihy/:id |
| Tabulka pouzivatelov | migrations/010-pouzivatelia.sql; aktualna databaza v oboch exportnych priecinkoch |
| Bcrypt | bcryptjs, hash(heslo, 10) a compare(); rovnake heslo ma rozne soli |
| Bod 4.3 / 8.5: verejny zoznam bez hasha | GET /api/pouzivatelia vracia 200 aj bez prihlasenia; explicitne SELECT id, meno, email, ziadne SELECT * |
| Bod 5.3: registracia | public/pouzivatelia.js: priamy fetch s method: 'POST' a JSON menom, e-mailom, heslom |
| Bod 5.3: vymazanie | public/pouzivatelia.js: tlacidlo Vymazat, potvrdenie a priamy fetch s method: 'DELETE' |
| Bod 5.5: sessionStorage | public/prihlasenie.js: explicitne sessionStorage.setItem('prihlasenyPouzivatel', ...) po prihlaseni; odstranenie pri odhlaseni |
| Prihlasenie a topbar | POST /api/prihlasenie; verejny profil, meno v navigacii; cvicenie 11 doplna cookies a /api/me |
| Bonus 404 | 404.html, posledny middleware za API a statickymi subormi; skutocny status 404 |

Predosle obmedzenie spravy pouzivatelov na prihlasene ucty sposobovalo pri verejnom GET odpoved 401. Bolo odstranene z GET, POST aj DELETE podla cvicenia 10. Registracia aj mazanie su dostupne bez prihlasenia. Upravy knih a vlastne vypozicky nadalej kontroluju prihlasenie na serveri.

Volania POST/DELETE boli predtym cez spolocnu funkciu v app.js; teraz su uvedene priamo v pozadovanom pouzivatelia.js. Zapis sessionStorage je priamo v prihlasenie.js.

API testy overuju verejny zoznam s presnymi tromi polami, registraciu, duplicitu e-mailu aj subezne, rozne bcrypt soli, chybne prihlasenie, mazanie a chyby databazy. V Chrome sa overila anonymna registracia a vymazanie cez formular aj zapis sessionStorage po prihlaseni. Testy pouzivaju docasne databazy; skutocne udaje katalogu sa pri kontrole nemenia.
