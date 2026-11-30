const { test } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const migrate11 = require('../scripts/migrate11');
const { config, startServer, request } = require('./support');

async function fixture(db, name, schema) {
    await db.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE \`${name}\``);
    await db.query(`CREATE TABLE pouzivatelia (id INT AUTO_INCREMENT PRIMARY KEY, meno VARCHAR(100) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE, heslo_hash VARCHAR(255) NOT NULL, vytvoreny TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
    const hash = await bcrypt.hash('tajne123', 10);
    await db.execute('INSERT INTO pouzivatelia (meno,email,heslo_hash) VALUES (?,?,?),(?,?,?)',
        ['Adam Kovac', 'adam@example.com', hash, 'Nina Horvathova', 'nina@example.com', hash]);
    if (schema === 'relational') {
        await db.query(`CREATE TABLE autori (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, meno VARCHAR(100) NOT NULL, krajina VARCHAR(100));
            INSERT INTO autori (meno) VALUES ('J. R. R. Tolkien'), ('Frank Herbert'), ('Martin Novak');
            CREATE TABLE knihy (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, nazov VARCHAR(255) NOT NULL, autor_id INT UNSIGNED NOT NULL,
                rok_vydania SMALLINT UNSIGNED, cena DECIMAL(10,2), FOREIGN KEY (autor_id) REFERENCES autori(id))`);
    } else {
        await db.query('CREATE TABLE knihy (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, nazov VARCHAR(255) NOT NULL, autor VARCHAR(100) NOT NULL, rok SMALLINT UNSIGNED, cena DECIMAL(10,2))');
    }
    const books = [
        ['Tolkien pred 1950', 1, 1949, 10, 'Fantasy', 3],
        ['Tolkien po 1950', 1, 1951, 15, 'Fantasy', 3],
        ['Herbert pred 1950', 2, 1940, 20, 'Sci-Fi', 3],
        ['Herbert po 1950', 2, 1965, 14, 'Sci-Fi', 3],
        ['Fantasy 1935', 3, 1935, 12, 'Fantasy', 3],
        ['Fantasy 1985', 3, 1985, 30, 'Fantasy', 3],
        ['Sci-Fi 1985', 3, 1985, 9, 'Sci-Fi', 0],
        ['Sci-Fi 1934', 3, 1934, 7, 'Sci-Fi', 3],
        ['Sci-Fi 1986', 3, 1986, 5, 'Sci-Fi', 3],
        ['Lacna bez skladu', 3, 1960, 4, 'Beletria', 0],
        ['Nulova cena', 3, 2020, 0, 'Beletria', 1],
        ['Bez ceny', 3, 2020, null, 'Beletria', 3],
        ['Hrana 1950', 1, 1950, 9, 'Beletria', 3],
        ['Vypozicka test', 3, 2026, 11, 'Beletria', 1],
    ];
    for (const [title, author, year, price] of books) {
        if (schema === 'relational') await db.execute('INSERT INTO knihy(nazov,autor_id,rok_vydania,cena) VALUES(?,?,?,?)', [title, author, year, price]);
        else await db.execute('INSERT INTO knihy(nazov,autor,rok,cena) VALUES(?,?,?,?)', [title, ['J. R. R. Tolkien', 'Frank Herbert', 'Martin Novak'][author - 1], year, price]);
    }
    return books;
}

for (const schema of ['relational', 'flat']) {
    test(`Cvicenie 11: ${schema}`, { timeout: 90000 }, async t => {
        const db = await mysql.createConnection({ ...config, dateStrings: true });
        const database = `dbs_test_11_${schema}_${process.pid}_${Date.now()}`;
        let app;
        try {
            const books = await fixture(db, database, schema);
            await t.test('CREATE, ALTER and sample INSERT; rerun does not duplicate or reset inventory', async () => {
                assert.deepEqual(await migrate11(db), { created: true, seeded: true });
                const [loans] = await db.query('SELECT * FROM vypozicky ORDER BY id');
                assert.equal(loans.length, 3);
                assert.deepEqual(loans.map(row => row.datum_vypozicky), ['2026-11-10', '2026-11-15', '2026-11-22']);
                assert.deepEqual(loans.map(row => row.vratena), [0, 1, 0]);
                assert.equal(loans[1].poznamka, null);
                const [stock] = await db.query('SELECT id,pocet_kusov,kategoria FROM knihy ORDER BY id');
                assert.equal(stock[0].pocet_kusov, 2);
                assert.deepEqual(await migrate11(db), { created: false, seeded: false });
                assert.deepEqual((await db.query('SELECT * FROM vypozicky ORDER BY id'))[0], loans);
                assert.deepEqual((await db.query('SELECT id,pocet_kusov,kategoria FROM knihy ORDER BY id'))[0], stock);
            });
            await db.query('DELETE FROM vypozicky');
            for (let i = 0; i < books.length; i++) await db.execute('UPDATE knihy SET kategoria=?,pocet_kusov=? WHERE id=?', [books[i][4], books[i][5], i + 1]);
            await db.query(`INSERT INTO vypozicky(id,pouzivatel_id,kniha_id,datum_vypozicky,vratena,poznamka) VALUES
                (1,1,1,'2026-11-10',0,'Predlzena vypozicka'),(2,1,2,'2026-11-15',1,NULL),
                (3,1,3,'2026-11-22',0,'Poskodeny obal'),(4,2,4,'2026-11-19',0,NULL),
                (5,2,5,'2026-11-20',0,NULL),(6,2,6,'2026-11-21',0,''),(7,2,7,'2026-11-01',1,'Vratena'),
                (8,1,8,'2026-11-23',0,NULL)`);
            app = await startServer(database);
            const adam = { cookie: '' }, nina = { cookie: '' };
            const api = (route, method, body, status, auth = adam) => request(app.url, route, method, body, status, auth);

            await t.test('Required user_id cookie and exact /api/me contract; forged id does not authorize', async () => {
                assert.deepEqual(await request(app.url, '/api/me', 'GET', undefined, 401), { prihlaseny: false });
                await api('/api/prihlasenie', 'POST', { email: 'adam@example.com', heslo: 'tajne123' });
                assert.match(adam.setCookie, /user_id=1;/);
                assert.match(adam.setCookie, /Max-Age=3600/);
                assert.match(adam.setCookie, /HttpOnly/);
                assert.match(adam.setCookie, /SameSite=Lax/);
                const me = await api('/api/me');
                assert.equal(me.prihlaseny, true);
                assert.deepEqual(Object.keys(me.pouzivatel).sort(), ['email', 'id', 'meno']);
                await request(app.url, '/api/me', 'GET', undefined, 401, { cookie: 'user_id=1' });
                await request(app.url, '/api/me', 'GET', undefined, 401, { cookie: adam.cookie.replace('user_id=1', 'user_id=2') });
                await api('/api/prihlasenie', 'POST', { email: 'nina@example.com', heslo: 'tajne123' }, 200, nina);
            });

            await t.test('All five SQL reports, boundary years/prices/dates and parentheses', async () => {
                const cheap = await request(app.url, '/api/vystupy/lacne-dostupne');
                assert.deepEqual(cheap.map(row => row.id), [11, 9, 8, 13, 1, 14, 5, 4, 2]);
                assert.deepEqual(Object.keys(cheap[0]), ['id', 'nazov', 'autor', 'cena', 'pocet_kusov']);
                assert.deepEqual((await request(app.url, '/api/vystupy/tolkien-herbert')).map(row => row.id), [2, 4]);
                const genres = await request(app.url, '/api/vystupy/scifi-fantasy-obdobie');
                assert.deepEqual(genres.map(row => row.nazov), ['Fantasy 1985', 'Tolkien po 1950', 'Fantasy 1935', 'Tolkien pred 1950', 'Herbert pred 1950', 'Herbert po 1950', 'Sci-Fi 1985']);
                const risks = await request(app.url, '/api/vystupy/rizikove-vypozicky');
                assert.deepEqual(risks.map(row => row.id), [1, 4, 6, 3]);
                assert.deepEqual((await api('/api/vystupy/moje-vypozicky')).map(row => row.vypozicka_id), [8, 3, 1, 2]);
                assert.deepEqual((await api('/api/vystupy/moje-vypozicky', 'GET', undefined, 200, nina)).map(row => row.vypozicka_id), [6, 5, 4, 7]);
                await request(app.url, '/api/vystupy/moje-vypozicky', 'GET', undefined, 401);
                await request(app.url, '/api/vystupy/neexistuje', 'GET', undefined, 400);
                await request(app.url, '/api/vystupy/' + encodeURIComponent("lacne-dostupne' OR 1=1"), 'GET', undefined, 400);
            });

            let loanId;
            await t.test('Borrow validates ownership/input and concurrent requests cannot overdraw stock', async () => {
                await request(app.url, '/api/vypozicky', 'POST', { kniha_id: 14 }, 401);
                for (const body of [{}, { kniha_id: 0 }, { kniha_id: -1 }, { kniha_id: 1.5 }, { kniha_id: 'abc' }]) await api('/api/vypozicky', 'POST', body, 400);
                await api('/api/vypozicky', 'POST', { kniha_id: 999999 }, 400);
                const responses = await Promise.all([1, 2].map(() => fetch(app.url + '/api/vypozicky', {
                    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: adam.cookie },
                    body: JSON.stringify({ kniha_id: 14, pouzivatel_id: 2 }),
                })));
                assert.deepEqual(responses.map(response => response.status).sort(), [201, 400]);
                assert.equal((await db.query('SELECT pocet_kusov FROM knihy WHERE id=14'))[0][0].pocet_kusov, 0);
                const [loans] = await db.query('SELECT * FROM vypozicky WHERE kniha_id=14');
                assert.equal(loans.length, 1);
                assert.equal(loans[0].pouzivatel_id, 1);
                loanId = loans[0].id;
                assert.match(loans[0].datum_vypozicky, /^\d{4}-\d{2}-\d{2}$/);
            });

            await t.test('Return is owner-only and increments stock exactly once under concurrency', async () => {
                await request(app.url, `/api/vypozicky/${loanId}/vratit`, 'PATCH', undefined, 401);
                await api(`/api/vypozicky/${loanId}/vratit`, 'PATCH', undefined, 404, nina);
                await api('/api/vypozicky/abc/vratit', 'PATCH', undefined, 400);
                const responses = await Promise.all([1, 2].map(() => fetch(app.url + `/api/vypozicky/${loanId}/vratit`, { method: 'PATCH', headers: { Cookie: adam.cookie } })));
                assert.deepEqual(responses.map(response => response.status).sort(), [200, 404]);
                assert.equal((await db.query('SELECT pocet_kusov FROM knihy WHERE id=14'))[0][0].pocet_kusov, 1);
                assert.equal((await db.execute('SELECT vratena FROM vypozicky WHERE id=?', [loanId]))[0][0].vratena, 1);
            });

            await t.test('DELETE removes only own returned loans and does not change stock', async () => {
                const [stock] = await db.query('SELECT id,pocet_kusov FROM knihy ORDER BY id');
                await request(app.url, '/api/vypozicky/vratene', 'DELETE', undefined, 401);
                assert.match(await api('/api/vypozicky/vratene', 'DELETE'), /2/);
                assert.match(await api('/api/vypozicky/vratene', 'DELETE'), /0/);
                assert.equal((await db.query('SELECT COUNT(*) AS n FROM vypozicky WHERE id=7'))[0][0].n, 1);
                assert.equal((await db.query('SELECT COUNT(*) AS n FROM vypozicky WHERE pouzivatel_id=1 AND vratena=FALSE'))[0][0].n, 3);
                assert.deepEqual((await db.query('SELECT id,pocet_kusov FROM knihy ORDER BY id'))[0], stock);
            });

            await t.test('Failed loan insert and failed stock return both roll back', async () => {
                await db.query("CREATE TRIGGER fail_loan BEFORE INSERT ON vypozicky FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test insert failure'");
                try { await api('/api/vypozicky', 'POST', { kniha_id: 14 }, 500); }
                finally { await db.query('DROP TRIGGER fail_loan'); }
                assert.equal((await db.query('SELECT pocet_kusov FROM knihy WHERE id=14'))[0][0].pocet_kusov, 1);
                await api('/api/vypozicky', 'POST', { kniha_id: 14 }, 201);
                const [[loan]] = await db.query('SELECT id FROM vypozicky WHERE kniha_id=14 AND vratena=FALSE');
                await db.query("CREATE TRIGGER fail_return BEFORE UPDATE ON knihy FOR EACH ROW BEGIN IF NEW.pocet_kusov > OLD.pocet_kusov THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test return failure'; END IF; END");
                try { await api(`/api/vypozicky/${loan.id}/vratit`, 'PATCH', undefined, 500); }
                finally { await db.query('DROP TRIGGER fail_return'); }
                assert.equal((await db.execute('SELECT vratena FROM vypozicky WHERE id=?', [loan.id]))[0][0].vratena, 0);
                assert.equal((await db.query('SELECT pocet_kusov FROM knihy WHERE id=14'))[0][0].pocet_kusov, 0);
                await api(`/api/vypozicky/${loan.id}/vratit`, 'PATCH');
            });

            await t.test('Deleting an account returns its active stock and removes its loan history', async () => {
                const [active] = await db.query('SELECT kniha_id FROM vypozicky WHERE pouzivatel_id=2 AND vratena=FALSE');
                const [before] = await db.query('SELECT id,pocet_kusov FROM knihy ORDER BY id');
                await request(app.url, '/api/pouzivatelia/2', 'DELETE');
                const [after] = await db.query('SELECT id,pocet_kusov FROM knihy ORDER BY id');
                for (const book of after) assert.equal(book.pocet_kusov, before.find(row => row.id === book.id).pocet_kusov + active.filter(row => row.kniha_id === book.id).length);
                assert.equal((await db.query('SELECT COUNT(*) AS n FROM vypozicky WHERE pouzivatel_id=2'))[0][0].n, 0);
                await api('/api/me', 'GET', undefined, 401, nina);
            });

            await t.test('Logout clears both cookies and revokes a previously valid login', async () => {
                const oldCookie = adam.cookie;
                await api('/api/odhlasenie', 'POST');
                assert.equal(adam.cookie, '');
                assert.match(adam.setCookie, /user_id=;/);
                await request(app.url, '/api/me', 'GET', undefined, 401, { cookie: oldCookie });
                assert.deepEqual(await api('/api/me', 'GET', undefined, 401), { prihlaseny: false });
            });
        } finally {
            if (app) await app.stop();
            await db.query(`DROP DATABASE IF EXISTS \`${database}\``);
            await db.end();
        }
    });
}
