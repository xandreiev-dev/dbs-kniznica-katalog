const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const root = path.join(__dirname, '..');
const config = {
    host: process.env.TEST_DB_HOST || '127.0.0.1',
    port: Number(process.env.TEST_DB_PORT || 3307),
    user: process.env.TEST_DB_USER || 'root',
    password: process.env.TEST_DB_PASSWORD || '',
    multipleStatements: true,
};

async function startServer(database, overrides = {}) {
    const listener = net.createServer();
    listener.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    const server = spawn(process.execPath, ['server.js'], {
        cwd: root,
        env: { ...process.env, DB_HOST: config.host, DB_PORT: String(config.port), DB_USER: config.user,
            DB_PASSWORD: config.password, DB_NAME: database, PORT: String(port), ...overrides },
        stdio: 'ignore', windowsHide: true,
    });
    const url = `http://127.0.0.1:${port}`;
    for (let attempt = 0; attempt < 100; attempt++) {
        try {
            await fetch(url);
            return { url, stop: async () => { server.kill(); await once(server, 'exit'); } };
        } catch {
            if (server.exitCode !== null) throw new Error('Test server exited before startup.');
            await new Promise(resolve => setTimeout(resolve, 50));
        }
    }
    server.kill();
    throw new Error('Test server did not start.');
}

async function request(url, route, method = 'GET', body, expected = 200) {
    const response = await fetch(url + route, {
        method, headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const content = await response.text();
    assert.equal(response.status, expected, `${method} ${route}: ${content}`);
    return response.headers.get('content-type')?.includes('application/json') ? JSON.parse(content) : content;
}

for (const schema of ['relational', 'flat']) {
    test(`Cvicenie 10: ${schema} schema`, { timeout: 60000 }, async t => {
        const db = await mysql.createConnection(config);
        const database = `dbs_test_10_${schema}_${process.pid}_${Date.now()}`;
        let app;
        try {
            if (schema === 'relational') {
                const sql = fs.readFileSync(path.join(root, 'export-db/kniznica_db.sql'), 'utf8');
                await db.query(sql.replaceAll('`kniznica_db`', `\`${database}\``));
            } else {
                await db.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
                    USE \`${database}\`;
                    CREATE TABLE knihy (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, nazov VARCHAR(255) NOT NULL,
                        autor VARCHAR(100) NOT NULL, rok SMALLINT UNSIGNED, cena DECIMAL(10,2)) ENGINE=InnoDB;
                    INSERT INTO knihy (nazov, autor, rok, cena) VALUES
                        ('Clovek vo svete','Danylo',2024,100), ('Lepsi zivot','Danylo',2020,150),
                        ('Konec sveta','Matus',2008,60), ('Krasny vecer','Stefan',2013,45), ('Biela noc','Danylo',2022,220);`);
            }
            await db.query(`USE \`${database}\``);
            await db.query(fs.readFileSync(path.join(root, 'migrations/010-pouzivatelia.sql'), 'utf8'));
            const [fixtureBooks] = await db.query('SELECT id FROM knihy ORDER BY id');
            const expectedBookIds = fixtureBooks.map(book => book.id);
            app = await startServer(database);
            const api = (...args) => request(app.url, ...args);

            await t.test('SQL filtering, sorting and untrusted sort names', async () => {
                assert.equal((await api('/api/knihy')).length, expectedBookIds.length);
                const rows = await api('/api/knihy?hladat=Danylo&zoradit=cena&smer=DESC');
                assert.deepEqual(rows.map(row => row.id), [5, 2, 1]);
                assert.equal((await api('/api/knihy?hladat=vo%20svete')).length, 1);
                assert.deepEqual(await api('/api/knihy?hladat=' + encodeURIComponent("' OR 1=1 --")), []);
                const injected = await api('/api/knihy?zoradit=' + encodeURIComponent('cena; DROP TABLE knihy') + '&smer=evil');
                assert.deepEqual(injected.map(row => row.id), expectedBookIds);
                await api('/api/knihy?hladat=a&hladat=b', 'GET', undefined, 400);
                for (const column of ['id', 'nazov', 'autor', 'rok', 'cena']) {
                    assert.equal((await api(`/api/knihy?zoradit=${column}&smer=DESC`)).length, expectedBookIds.length);
                }
            });

            await t.test('PATCH updates only one price; PUT edits book details', async () => {
                const before = await api('/api/knihy');
                const original = before.find(book => book.id === 1);
                await api('/api/knihy/1/cena', 'PATCH', { cena: 19.95 });
                let after = await api('/api/knihy');
                assert.deepEqual(after.find(book => book.id === 1), { ...original, cena: '19.95' });
                assert.deepEqual(after.filter(book => book.id !== 1), before.filter(book => book.id !== 1));
                await api('/api/knihy/1/cena', 'PATCH', { cena: 19.95 });
                await api('/api/knihy/1/cena', 'PATCH', { cena: 0 });
                assert.equal((await api('/api/knihy')).find(book => book.id === 1).cena, '0.00');
                for (const body of [{}, { cena: null }, { cena: -1 }, { cena: '12.50' }, { cena: 1.999 }, { cena: 100000000 }]) {
                    await api('/api/knihy/1/cena', 'PATCH', body, 400);
                }
                await api('/api/knihy/abc/cena', 'PATCH', { cena: 12 }, 400);
                await api('/api/knihy/999999/cena', 'PATCH', { cena: 12 }, 404);
                await api('/api/knihy/1', 'PUT', { nazov: 'Upravena kniha', autor: original.autor, rok: 2026 });
                after = await api('/api/knihy');
                assert.deepEqual(after.find(book => book.id === 1), { ...original, nazov: 'Upravena kniha', rok: 2026, cena: '0.00' });
                await api('/api/knihy/1', 'PUT', { nazov: original.nazov, autor: original.autor, rok: original.rok, cena: Number(original.cena) });
            });

            await t.test('Registration, salts, safe response fields and duplicate email', async () => {
                await db.query('DELETE FROM pouzivatelia');
                for (let i = 1; i <= 3; i++) {
                    await api('/api/pouzivatelia', 'POST', { meno: `Test ${i}`, email: `test${i}@example.com`, heslo: 'tajne123' }, 201);
                }
                const [users] = await db.query('SELECT * FROM pouzivatelia ORDER BY id');
                assert.equal(users.length, 3);
                assert.notEqual(users[0].heslo_hash, users[1].heslo_hash);
                for (const user of users) {
                    assert.equal(bcrypt.getRounds(user.heslo_hash), 10);
                    assert.ok(await bcrypt.compare('tajne123', user.heslo_hash));
                    assert.notEqual(user.heslo_hash, 'tajne123');
                    assert.ok(user.vytvoreny);
                }
                for (const user of await api('/api/pouzivatelia')) assert.deepEqual(Object.keys(user).sort(), ['email', 'id', 'meno']);
                await api('/api/pouzivatelia', 'POST', { meno: 'Duplicate', email: ' TEST1@EXAMPLE.COM ', heslo: 'tajne123' }, 409);
                for (const body of [null, {}, { meno: ' ', email: 'a@example.com', heslo: 'tajne123' },
                    { meno: 'X', email: 'invalid', heslo: 'tajne123' }, { meno: 'X', email: 'x@example.com', heslo: '12345' },
                    { meno: 'X', email: 'x@example.com', heslo: '\u00e9'.repeat(37) }, { meno: 'X', email: 'x@example.com', heslo: 123456 }]) {
                    await api('/api/pouzivatelia', 'POST', body, 400);
                }
            });

            await t.test('Concurrent duplicate registration remains unique', async () => {
                const statuses = await Promise.all(Array.from({ length: 3 }, async () => {
                    const response = await fetch(app.url + '/api/pouzivatelia', { method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ meno: 'Concurrent', email: 'race@example.com', heslo: 'tajne123' }) });
                    return response.status;
                }));
                assert.deepEqual(statuses.sort(), [201, 409, 409]);
            });

            await t.test('Correct login and identical rejection of wrong or unknown credentials', async () => {
                const success = await api('/api/prihlasenie', 'POST', { email: ' TEST1@example.com ', heslo: 'tajne123' });
                assert.deepEqual(Object.keys(success.pouzivatel).sort(), ['email', 'id', 'meno']);
                const wrong = await api('/api/prihlasenie', 'POST', { email: 'test1@example.com', heslo: 'wrong' }, 401);
                const missing = await api('/api/prihlasenie', 'POST', { email: 'unknown@example.com', heslo: 'tajne123' }, 401);
                assert.deepEqual(wrong, missing);
                await api('/api/prihlasenie', 'POST', { email: "' OR 1=1 --@example.com", heslo: 'tajne123' }, 400);
                await api('/api/prihlasenie', 'POST', {}, 400);
                const malformed = await fetch(app.url + '/api/prihlasenie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
                assert.equal(malformed.status, 400);
                assert.equal(typeof (await malformed.json()).sprava, 'string');
            });

            await t.test('Delete by ID, missing ID and custom 404', async () => {
                const users = await api('/api/pouzivatelia');
                const id = users.find(user => user.email === 'test3@example.com').id;
                await api(`/api/pouzivatelia/${id}`, 'DELETE');
                await api(`/api/pouzivatelia/${id}`, 'DELETE', undefined, 404);
                await api('/api/pouzivatelia/1 OR 1=1', 'DELETE', undefined, 400);
                assert.ok(!(await api('/api/pouzivatelia')).some(user => user.id === id));
                assert.match(await api('/nested/neexistuje', 'GET', undefined, 404), /404/);
            });

            await t.test('Repeated authentication attempts are limited', async () => {
                let limited = false;
                for (let i = 0; i < 65; i++) {
                    const response = await fetch(app.url + '/api/prihlasenie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
                    if (response.status === 429) {
                        assert.ok(response.headers.has('retry-after'));
                        limited = true;
                        break;
                    }
                    assert.equal(response.status, 400);
                }
                assert.ok(limited);
            });
        } finally {
            if (app) await app.stop();
            await db.query(`DROP DATABASE IF EXISTS \`${database}\``);
            await db.end();
        }
    });
}

test('Database failure keeps login error in JSON', { timeout: 10000 }, async () => {
    const app = await startServer('unavailable', { DB_PORT: '1' });
    try {
        const result = await request(app.url, '/api/prihlasenie', 'POST', { email: 'test@example.com', heslo: 'tajne123' }, 503);
        assert.equal(typeof result.sprava, 'string');
        assert.ok(!result.sprava.includes('ECONNREFUSED'));
    } finally { await app.stop(); }
});
