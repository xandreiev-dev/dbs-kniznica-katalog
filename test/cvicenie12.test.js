const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const mysql = require('mysql2/promise');
const { config, startServer, request } = require('./support');
const root = path.join(__dirname, '..');

test('Cvicenie 12: production configuration, CORS and healthcheck', { timeout: 30000 }, async t => {
    const database = `dbs_test_12_${process.pid}_${Date.now()}`;
    const db = await mysql.createConnection(config);
    let app;
    const allowed = 'https://katalog.example.com';
    try {
        const sql = fs.readFileSync(path.join(root, 'db-export/kniznica_db.sql'), 'utf8');
        await db.query(sql.replaceAll('`kniznica_db`', `\`${database}\``));
        app = await startServer(database, { NODE_ENV: 'production', CORS_ORIGIN: allowed + '/', TRUST_PROXY: 'loopback' });

        await t.test('/health checks the database, returns 200 JSON and disables caching', async () => {
            const response = await fetch(app.url + '/health');
            assert.equal(response.status, 200);
            assert.deepEqual(await response.json(), { status: 'ok', database: 'ok' });
            assert.equal(response.headers.get('cache-control'), 'no-store');
            assert.equal(response.headers.get('x-powered-by'), null);
        });

        await t.test('Configured origin accepts credentials and normalizes a trailing slash', async () => {
            const response = await fetch(app.url + '/api/pouzivatelia', { headers: { Origin: allowed } });
            assert.equal(response.status, 200);
            assert.equal(response.headers.get('access-control-allow-origin'), allowed);
            assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
            assert.match(response.headers.get('vary'), /Origin/);
            const users = await response.json();
            assert.ok(users.every(user => Object.keys(user).sort().join(',') === 'email,id,meno'));
        });

        await t.test('Preflight permits JSON POST, PUT, PATCH and DELETE without login', async () => {
            for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
                const response = await fetch(app.url + '/api/knihy/1/cena', {
                    method: 'OPTIONS', headers: { Origin: allowed, 'Access-Control-Request-Method': method,
                        'Access-Control-Request-Headers': 'content-type' },
                });
                assert.equal(response.status, 204);
                assert.equal(response.headers.get('access-control-allow-origin'), allowed);
                assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
                assert.ok(response.headers.get('access-control-allow-methods').split(',').includes(method));
                assert.match(response.headers.get('access-control-allow-headers'), /content-type/i);
                assert.equal(response.headers.getSetCookie().length, 0);
            }
        });

        await t.test('Unlisted origins are rejected before writes; own-origin and no-origin requests still work', async () => {
            const [[before]] = await db.query('SELECT COUNT(*) AS n FROM pouzivatelia');
            for (const origin of ['https://katalog.example.com.evil.test', 'null', 'https://evil.test']) {
                for (const method of ['GET', 'OPTIONS', 'POST']) {
                    const response = await fetch(app.url + '/api/pouzivatelia', {
                        method, headers: { Origin: origin, 'Content-Type': 'application/json' },
                        body: method === 'POST' ? JSON.stringify({ meno: 'Peter Urban', email: 'peter@example.com', heslo: 'tajne123' }) : undefined,
                    });
                    assert.equal(response.status, 403);
                    assert.equal(response.headers.get('access-control-allow-origin'), null);
                }
            }
            assert.equal((await db.query('SELECT COUNT(*) AS n FROM pouzivatelia'))[0][0].n, before.n);
            assert.equal((await fetch(app.url + '/health', { headers: { Origin: app.url } })).status, 200);
            assert.equal((await fetch(app.url + '/health')).status, 200);
        });

        await t.test('Production cookie login behind a trusted HTTPS proxy, /api/me and logout', async () => {
            const response = await fetch(app.url + '/api/prihlasenie', {
                method: 'POST', headers: { Origin: allowed, 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' },
                body: JSON.stringify({ email: 'adam.kovac@example.com', heslo: 'tajne123' }),
            });
            assert.equal(response.status, 200);
            const cookies = response.headers.getSetCookie();
            assert.equal(cookies.length, 2);
            for (const cookie of cookies) {
                assert.match(cookie, /HttpOnly/);
                assert.match(cookie, /Secure/);
                assert.match(cookie, /SameSite=Lax/);
            }
            const auth = { cookie: cookies.map(cookie => cookie.split(';')[0]).join('; ') };
            assert.equal((await request(app.url, '/api/me', 'GET', undefined, 200, auth)).prihlaseny, true);
            const previous = auth.cookie;
            await request(app.url, '/api/odhlasenie', 'POST', undefined, 200, auth);
            assert.match(auth.setCookie, /user_id=;/);
            await request(app.url, '/api/me', 'GET', undefined, 401, { cookie: previous });
        });

        await t.test('Production SQL errors and malformed JSON do not reveal internal details', async () => {
            const marker = 'private_sql_error_do_not_expose';
            await db.query(`CREATE TRIGGER fail_registration BEFORE INSERT ON pouzivatelia FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='${marker}'`);
            try {
                const response = await fetch(app.url + '/api/pouzivatelia', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ meno: 'Peter Urban', email: 'peter@example.com', heslo: 'tajne123' }),
                });
                assert.equal(response.status, 500);
                assert.doesNotMatch(await response.text(), new RegExp(marker + '|INSERT INTO|ER_SIGNAL|server\\.js|at '));
            } finally { await db.query('DROP TRIGGER fail_registration'); }
            const bad = await fetch(app.url + '/api/prihlasenie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{invalid' });
            assert.equal(bad.status, 400);
            assert.deepEqual(await bad.json(), { sprava: 'Neplatny JSON.' });
            assert.equal((await fetch(app.url + '/neexistuje')).status, 404);
        });
    } finally {
        if (app) await app.stop();
        await db.query(`DROP DATABASE IF EXISTS \`${database}\``);
        await db.end();
    }
});

test('Cvicenie 12: database outage returns safe 503 in development and production', { timeout: 10000 }, async () => {
    for (const NODE_ENV of ['development', 'production']) {
        const app = await startServer('unavailable', { NODE_ENV, DB_PORT: '1' });
        try {
            assert.deepEqual(await request(app.url, '/health', 'GET', undefined, 503), { status: 'error', database: 'unavailable' });
            for (const route of ['/api/knihy', '/api/pouzivatelia']) {
                const result = await request(app.url, route, 'GET', undefined, 503);
                assert.doesNotMatch(result, /ECONNREFUSED|SELECT|mysql|server\.js|at /);
            }
            assert.equal((await fetch(app.url + '/knihy.html')).status, 200);
        } finally { await app.stop(); }
    }
});

test('Cvicenie 12: plain node server.js loads .env and respects environment overrides', { timeout: 15000 }, async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dbs-env-12-'));
    const listener = net.createServer();
    listener.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    fs.writeFileSync(path.join(directory, '.env'), [
        'NODE_ENV=production', 'HOST=127.0.0.1', `PORT=${port}`, 'CORS_ORIGIN=https://env.example.com',
        `DB_HOST=${config.host}`, `DB_PORT=${config.port}`, `DB_USER=${config.user}`,
        `DB_PASSWORD=${JSON.stringify(config.password)}`, 'DB_NAME=missing_env_database', 'SESSION_SECRET=test-only-env-key',
    ].join('\n'));
    const env = { ...process.env };
    for (const key of ['NODE_ENV', 'HOST', 'PORT', 'CORS_ORIGIN', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'SESSION_SECRET', 'TRUST_PROXY']) delete env[key];
    env.DB_NAME = 'information_schema';
    const server = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: directory, env, stdio: 'pipe', windowsHide: true });
    let output = '';
    server.stdout.on('data', data => { output += data; });
    server.stderr.on('data', () => {});
    try {
        let response;
        for (let attempt = 0; attempt < 100; attempt++) {
            try { response = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Origin: 'https://env.example.com' } }); break; }
            catch { await new Promise(resolve => setTimeout(resolve, 50)); }
        }
        assert.ok(response, 'Server did not load PORT from .env');
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('access-control-allow-origin'), 'https://env.example.com');
        assert.match(output, /production/);
        assert.doesNotMatch(output, /test-only-env-key/);
    } finally {
        if (server.exitCode === null) {
            server.kill();
            await once(server, 'exit');
        }
        assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep));
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test('Cvicenie 12: repository configuration and current export', () => {
    const example = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
    for (const key of ['PORT', 'NODE_ENV', 'CORS_ORIGIN', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'SESSION_SECRET']) {
        assert.match(example, new RegExp('^' + key + '=', 'm'));
    }
    const ignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
    assert.match(ignore, /^\.env$/m);
    assert.match(ignore, /^node_modules\/$/m);
    const history = execFileSync('git', ['log', '--all', '--format=', '--name-only', '--', '.env', '*/.env', 'node_modules'], { cwd: root, encoding: 'utf8' });
    assert.equal(history.trim(), '');
    const dump = fs.readFileSync(path.join(root, 'db-export/kniznica_db.sql'), 'utf8');
    assert.equal(dump, fs.readFileSync(path.join(root, 'export-db/kniznica_db.sql'), 'utf8'));
    for (const part of ['CREATE TABLE `vypozicky`', '`pocet_kusov`', '`kategoria`']) assert.ok(dump.includes(part));
});
