# Cvicenie 12: priprava na nasadenie

Kontrola podla cvicenie12-SPRAVNY-DOKUMENT.pdf, 7. 12. 2026. Zadanie neobsahuje samostatny bonus ani nevyzaduje verejny hosting.

| Cast | Implementacia | Overenie |
| --- | --- | --- |
| 1: dotenv | server.js nacita dotenv pred konfiguraciou; npm start aj node server.js nacitaju .env | Start v docasnom priecinku s vlastnym .env; PORT, NODE_ENV, CORS a DB z konfiguracie; systemova premenna ma prednost |
| 1: premenne | PORT, NODE_ENV, CORS_ORIGIN, DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME; navyse HOST, SESSION_SECRET, TRUST_PROXY | .env.example obsahuje vsetky nazvy, nie lokalne tajne udaje |
| 1: .gitignore | Ignoruje .env a node_modules/ | Kontrola sledovanych suborov aj historie vsetkych lokalnych vetiev |
| 2: CORS | cors s origin z konfiguracie a credentials: true; povolene JSON operacie aj OPTIONS | Povoleny povod, odstranenie koncovej lomky, POST/PUT/PATCH/DELETE preflight; cudzi povod 403 bez zapisu |
| 2: produkcne chyby | Existujuci error middleware vracia vseobecne spravy; neposiela stack ani surove SQL | Vynutena SQL chyba, neplatny JSON a nedostupne pripojenie pri NODE_ENV=production |
| 2: GET /health | SELECT 1, JSON so stavom aplikacie a DB, Cache-Control: no-store | 200 pri dostupnej DB, 503 pri nedostupnej DB v development aj production |
| 3: cookies | HttpOnly user_id a podpisana session; Secure v production | Prihlasenie cez HTTPS proxy, /api/me, document.cookie bez user_id, odhlasenie zrusi pristup |
| 3: localStorage | Zachovana tema, posledna zostava a filter z cvicenia 11 | Prechod medzi strankami aj obnova stranky v Chrome pri production |
| 3: vypozicky a vystupy | Povodne transakcne pozicanie/vratenie a pat SQL zostav | Testy oboch schem; cez formular pozicanie a vratenie Hobita, kontrola skladu; vsetkych pat zostav |
| 3: export DB | Aktualny db-export/kniznica_db.sql a totozna starsia cesta export-db/kniznica_db.sql | Novy export zo skutocnej DB; import do docasnej DB a porovnanie vsetkych riadkov, stlpcov a indexov |
| 4: Git | Zdrojove subory, package-lock.json, .env.example, SQL export a testy | Pred odoslanim kontrola diffu a vylucenia citlivych suborov |

## Spustenie a rychla kontrola

```sh
npm ci
npm start
```

Server cita .env z pracovneho priecinka. Navstivte /health, /prihlasenie.html, /knihy.html a /vystupy.html na adrese vypisanej v terminali. Prihlasovacie ucty z cvicenia a nastavenie databazy su v README.

```sh
npm test
```

Preslo vsetkych **55 testov** cviceni 10-12. Vyziadaju si lokalny MySQL/MariaDB a opravnenie vytvarat docasne testovacie databazy. Hlavnu databazu nemenia. Pri skusani production cez HTTPS bol pouzity docasny lokalny certifikat mimo repozitara a proxy do Node procesu s TRUST_PROXY=loopback. Nebol vypnuty priznak Secure na cookies. Kontrolovalo sa aj mobilne a desktopove rozlozenie pri 320, 375, 768 a 1280 px; bez JavaScriptovych chyb.

Export obsahuje 11 autorov, 17 knih, 3 pouzivatelov a 3 vypozicky. Hlavne udaje zostali po testoch nezmenene. Skryte testy vyucujuceho nie su sucastou zadania ani repozitara; overene su poziadavky dokumentu a uvedene scenare.
