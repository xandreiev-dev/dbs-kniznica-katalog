require('dotenv').config({ quiet: true });

const express = require('express');
const mysql = require('mysql2/promise');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const session = require('express-session');
const { randomBytes } = require('node:crypto');
const cookieParser = require('cookie-parser');
const cors = require('cors');

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const nodeEnv = process.env.NODE_ENV || 'development';
const corsOrigin = (process.env.CORS_ORIGIN || `http://localhost:${port}`).trim().replace(/\/+$/, '');
const clientUrl = new URL(corsOrigin);
if (!['http:', 'https:'].includes(clientUrl.protocol) || clientUrl.origin !== corsOrigin) {
    throw new Error('CORS_ORIGIN musi byt HTTP(S) povod bez cesty, parametrov a prihlasovacich udajov.');
}

const app = express();
app.set('env', nodeEnv);
app.set('trust proxy', process.env.TRUST_PROXY || false);
const db = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'kniznica_db',
    connectionLimit: 5,
    connectTimeout: 5000,
    dateStrings: true,
});

app.disable('x-powered-by');
app.use((req, res, next) => {
    res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.set('X-Content-Type-Options', 'nosniff');
    next();
});
app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin && origin !== corsOrigin && origin !== `${req.protocol}://${req.get('host')}`) {
        return res.status(403).json({ sprava: 'Tento povod nie je povoleny.' });
    }
    next();
});
app.use(cors({
    origin: corsOrigin,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
}));
app.use(express.json({ limit: '16kb' }));
app.use(cookieParser());
app.use(session({
    name: 'kniznica.sid',
    secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: nodeEnv === 'production', maxAge: 3600000 },
}));
app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

app.get('/health', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
        await db.query({ sql: 'SELECT 1', timeout: 5000 });
        res.json({ status: 'ok', database: 'ok' });
    } catch (error) {
        console.error('Healthcheck:', error.code || error.name);
        res.status(503).json({ status: 'error', database: 'unavailable' });
    }
});

async function currentUser(req) {
    const userId = req.cookies.user_id;
    if (!req.session.userId || String(req.session.userId) !== userId) return null;
    const [[user]] = await db.execute('SELECT id, meno, email FROM pouzivatelia WHERE id = ?', [req.session.userId]);
    if (!user) delete req.session.userId;
    return user || null;
}

async function requireUser(req, res, next) {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ sprava: 'Pre upravu sa prihlaste do povoleneho uctu.' });
    req.user = user;
    next();
}

app.use('/api/knihy', (req, res, next) => {
    if (['GET', 'HEAD'].includes(req.method)) return next();
    return requireUser(req, res, next);
});

let schema;
async function bookSchema() {
    if (schema) return schema;
    const [rows] = await db.query('SHOW COLUMNS FROM knihy');
    const columns = new Set(rows.map(row => row.Field));
    if (!columns.has('cena')) {
        const error = new Error('V tabulke knihy chyba stlpec cena.');
        error.status = 503;
        throw error;
    }
    if (columns.has('autor_id') && columns.has('rok_vydania')) {
        schema = 'relational';
    } else if (columns.has('autor') && columns.has('rok')) {
        schema = 'flat';
    } else {
        const error = new Error('Tabulka knihy nema ocakavane stlpce pre autora a rok.');
        error.status = 503;
        throw error;
    }
    return schema;
}

app.get('/api/knihy', async (req, res) => {
    if (req.query.hladat !== undefined && typeof req.query.hladat !== 'string') {
        return res.status(400).send('Neplatny vyhladavaci vyraz.');
    }
    const hladat = (req.query.hladat || '').trim();
    if (hladat.length > 255) return res.status(400).send('Vyhladavaci vyraz je prilis dlhy.');
    const relational = await bookSchema() === 'relational';
    const columns = relational
        ? { id: 'k.id', nazov: 'k.nazov', autor: 'a.meno', rok: 'k.rok_vydania', cena: 'k.cena' }
        : { id: 'id', nazov: 'nazov', autor: 'autor', rok: 'rok', cena: 'cena' };
    const stlpec = typeof req.query.zoradit === 'string' && Object.hasOwn(columns, req.query.zoradit)
        ? columns[req.query.zoradit] : columns.id;
    const smer = req.query.smer === 'DESC' ? 'DESC' : 'ASC';
    let sql = relational
        ? 'SELECT k.id, k.nazov, a.meno AS autor, k.rok_vydania AS rok, k.cena, k.pocet_kusov, k.kategoria FROM knihy k JOIN autori a ON a.id = k.autor_id'
        : 'SELECT id, nazov, autor, rok, cena, pocet_kusov, kategoria FROM knihy';
    const parameters = [];
    if (hladat) {
        sql += ` WHERE ${columns.nazov} LIKE ? OR ${columns.autor} LIKE ?`;
        parameters.push(`%${hladat}%`, `%${hladat}%`);
    }
    sql += ` ORDER BY ${stlpec} ${smer}, ${columns.id} ASC`;
    const [rows] = await db.execute(sql, parameters);
    res.json(rows);
});

function decimal(value, max) {
    return typeof value === 'number' && Number.isFinite(value)
        && value >= 0 && value <= max && /^\d+(\.\d{1,2})?$/.test(String(value));
}

function bookInput(body) {
    const nazov = typeof body?.nazov === 'string' ? body.nazov.trim() : '';
    const autor = typeof body?.autor === 'string' ? body.autor.trim() : '';
    const { rok, cena } = body || {};
    if (!nazov || nazov.length > 255 || !autor || autor.length > 100
        || !Number.isInteger(rok) || rok < 1 || rok > 9999
        || (cena !== undefined && cena !== null && !decimal(cena, 99999999.99))) {
        return null;
    }
    return { nazov, autor, rok, cena };
}

async function writeBook(relational, id, book) {
    const { nazov, autor, rok, cena } = book;
    const price = cena == null ? null : String(cena);
    if (!relational) {
        if (id === undefined) {
            const [result] = await db.execute(
                'INSERT INTO knihy (nazov, autor, rok, cena) VALUES (?, ?, ?, ?)', [nazov, autor, rok, price]);
            return result.insertId;
        }
        const [result] = cena === undefined
            ? await db.execute('UPDATE knihy SET nazov = ?, autor = ?, rok = ? WHERE id = ?', [nazov, autor, rok, id])
            : await db.execute('UPDATE knihy SET nazov = ?, autor = ?, rok = ?, cena = ? WHERE id = ?', [nazov, autor, rok, price, id]);
        return result.affectedRows ? id : null;
    }

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        let current;
        if (id !== undefined) {
            const [[row]] = await connection.execute('SELECT autor_id FROM knihy WHERE id = ? FOR UPDATE', [id]);
            if (!row) {
                await connection.rollback();
                return null;
            }
            current = row.autor_id;
        }
        const [authors] = await connection.execute('SELECT id FROM autori WHERE meno = ? ORDER BY id FOR UPDATE', [autor]);
        let authorId = authors.find(author => author.id === current)?.id ?? authors[0]?.id;
        if (authors.length > 1 && authorId !== current) {
            await connection.rollback();
            return false;
        }
        if (authorId === undefined) {
            const [author] = await connection.execute('INSERT INTO autori (meno) VALUES (?)', [autor]);
            authorId = author.insertId;
        }

        let savedId = id;
        if (id === undefined) {
            const [result] = await connection.execute(
                'INSERT INTO knihy (nazov, autor_id, rok_vydania, cena) VALUES (?, ?, ?, ?)', [nazov, authorId, rok, price]);
            savedId = result.insertId;
        } else if (cena === undefined) {
            await connection.execute('UPDATE knihy SET nazov = ?, autor_id = ?, rok_vydania = ? WHERE id = ?', [nazov, authorId, rok, id]);
        } else {
            await connection.execute('UPDATE knihy SET nazov = ?, autor_id = ?, rok_vydania = ?, cena = ? WHERE id = ?', [nazov, authorId, rok, price, id]);
        }
        await connection.commit();
        return savedId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

app.post('/api/knihy', async (req, res) => {
    const book = bookInput(req.body);
    if (!book) return res.status(400).send('Neplatne udaje.');
    const id = await writeBook(await bookSchema() === 'relational', undefined, book);
    if (id === false) return res.status(409).send('V databaze je viac autorov s tymto menom.');
    res.status(201).json({ id });
});

app.put('/api/knihy/:id', async (req, res) => {
    const book = bookInput(req.body);
    const id = Number(req.params.id);
    if (!book || !/^[1-9]\d*$/.test(req.params.id) || id > 4294967295) {
        return res.status(400).send('Neplatne udaje.');
    }
    const saved = await writeBook(await bookSchema() === 'relational', id, book);
    if (saved === null) return res.status(404).send('Kniha sa nenasla.');
    if (saved === false) return res.status(409).send('V databaze je viac autorov s tymto menom.');
    res.send('Kniha upravena.');
});

app.patch('/api/knihy/:id/cena', async (req, res) => {
    const id = Number(req.params.id);
    const cena = req.body?.cena;
    if (!/^[1-9]\d*$/.test(req.params.id) || id > 4294967295 || !decimal(cena, 99999999.99)) {
        return res.status(400).send('Zadajte platne ID a nezapornu cenu s najviac dvoma desatinnymi miestami.');
    }
    await bookSchema();
    const [result] = await db.execute('UPDATE knihy SET cena = ? WHERE id = ?', [String(cena), id]);
    if (!result.affectedRows) return res.status(404).send('Kniha sa nenasla.');
    res.send('Cena knihy bola zmenena.');
});

app.patch('/api/knihy/zvysenie-ceny', async (req, res) => {
    const percento = req.body?.percento;
    if (!decimal(percento, 100) || percento === 0) {
        return res.status(400).send('Zadajte percento od 0,01 do 100.');
    }
    await bookSchema();
    const [result] = await db.execute(
        'UPDATE knihy SET cena = ROUND(cena * (1 + CAST(? AS DECIMAL(5, 2)) / 100), 2) WHERE cena > 0',
        [String(percento)]);
    res.json({ pocet: result.affectedRows });
});

const credentialLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ sprava: 'Prilis vela pokusov. Skuste znova o 15 minut.' }),
});

function readEmail(value) {
    if (typeof value !== 'string') return null;
    const email = value.trim().toLowerCase();
    return email.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

app.get('/api/pouzivatelia', async (req, res) => {
    const sql = 'SELECT id, meno, email FROM pouzivatelia ORDER BY id ASC';
    const [pouzivatelia] = await db.query(sql);
    res.json(pouzivatelia);
});

app.post('/api/pouzivatelia', credentialLimit, async (req, res) => {
    const meno = typeof req.body?.meno === 'string' ? req.body.meno.trim() : '';
    const email = readEmail(req.body?.email);
    const heslo = req.body?.heslo;
    if (!meno || meno.length > 100 || !email) {
        return res.status(400).send('Vyplnte meno (najviac 100 znakov) a platny e-mail.');
    }
    if (typeof heslo !== 'string' || heslo.length < 6 || Buffer.byteLength(heslo, 'utf8') > 72) {
        return res.status(400).send('Heslo musi mat aspon 6 znakov a najviac 72 bajtov v UTF-8.');
    }
    const hesloHash = await bcrypt.hash(heslo, 10);
    try {
        await db.execute('INSERT INTO pouzivatelia (meno, email, heslo_hash) VALUES (?, ?, ?)', [meno, email, hesloHash]);
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).send('Pouzivatel s tymto e-mailom uz existuje.');
        throw error;
    }
    res.status(201).send('Pouzivatel bol uspesne zaregistrovany.');
});

app.delete('/api/pouzivatelia/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!/^[1-9]\d*$/.test(req.params.id) || id > 2147483647) {
        return res.status(400).send('Neplatne ID pouzivatela.');
    }
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [users] = await connection.query('SELECT id FROM pouzivatelia ORDER BY id FOR UPDATE');
        if (!users.some(user => user.id === id)) {
            await connection.rollback();
            return res.status(404).send('Pouzivatel sa nenasiel.');
        }
        const [active] = await connection.execute('SELECT kniha_id FROM vypozicky WHERE pouzivatel_id = ? AND vratena = FALSE ORDER BY kniha_id FOR UPDATE', [id]);
        for (const loan of active) await connection.execute('UPDATE knihy SET pocet_kusov = pocet_kusov + 1 WHERE id = ?', [loan.kniha_id]);
        await connection.execute('DELETE FROM vypozicky WHERE pouzivatel_id = ?', [id]);
        await connection.execute('DELETE FROM pouzivatelia WHERE id = ?', [id]);
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
    if (id === req.session.userId) delete req.session.userId;
    res.send('Pouzivatel vymazany.');
});

app.get('/api/prihlasenie', async (req, res) => {
    res.json({ pouzivatel: await currentUser(req) });
});

app.get('/api/me', async (req, res) => {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ prihlaseny: false });
    res.json({ prihlaseny: true, pouzivatel: user });
});

app.post('/api/prihlasenie', credentialLimit, async (req, res, next) => {
    const email = readEmail(req.body?.email);
    const heslo = req.body?.heslo;
    if (!email || typeof heslo !== 'string' || !heslo || Buffer.byteLength(heslo, 'utf8') > 72) {
        return res.status(400).json({ sprava: 'Zadajte platny e-mail a heslo (najviac 72 bajtov v UTF-8).' });
    }
    const [[user]] = await db.execute('SELECT id, meno, email, heslo_hash FROM pouzivatelia WHERE email = ?', [email]);
    if (!user || !await bcrypt.compare(heslo, user.heslo_hash)) {
        return res.status(401).json({ sprava: 'Nespravny e-mail alebo heslo.' });
    }
    req.session.regenerate(error => {
        if (error) return next(error);
        req.session.userId = user.id;
        req.session.save(error => {
            if (error) return next(error);
            res.cookie('user_id', user.id, {
                httpOnly: true, sameSite: 'lax', maxAge: 3600000, path: '/',
                secure: nodeEnv === 'production',
            });
            res.json({
                sprava: 'Prihlasenie uspesne.',
                pouzivatel: { id: user.id, meno: user.meno, email: user.email },
            });
        });
    });
});

app.post('/api/odhlasenie', (req, res, next) => {
    req.session.destroy(error => {
        if (error) return next(error);
        res.clearCookie('kniznica.sid', { path: '/' });
        res.clearCookie('user_id', { path: '/' });
        res.json({ sprava: 'Boli ste odhlaseny.' });
    });
});

app.post('/api/vypozicky', requireUser, async (req, res) => {
    const knihaId = Number(req.body?.kniha_id);
    if (!Number.isInteger(knihaId) || knihaId < 1 || knihaId > 2147483647) return res.status(400).send('Neplatne ID knihy.');
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [[user]] = await connection.execute('SELECT id FROM pouzivatelia WHERE id = ? FOR UPDATE', [req.user.id]);
        if (!user) {
            await connection.rollback();
            return res.status(401).send('Nie ste prihlaseny.');
        }
        const [stock] = await connection.execute('UPDATE knihy SET pocet_kusov = pocet_kusov - 1 WHERE id = ? AND pocet_kusov > 0', [knihaId]);
        if (!stock.affectedRows) {
            await connection.rollback();
            return res.status(400).send('Kniha nie je na sklade.');
        }
        await connection.execute('INSERT INTO vypozicky (pouzivatel_id, kniha_id, datum_vypozicky) VALUES (?, ?, CURDATE())', [req.user.id, knihaId]);
        await connection.commit();
        res.status(201).send('Kniha bola uspesne pozicana.');
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally { connection.release(); }
});

app.patch('/api/vypozicky/:id/vratit', requireUser, async (req, res) => {
    const id = Number(req.params.id);
    if (!/^[1-9]\d*$/.test(req.params.id) || id > 2147483647) return res.status(400).send('Neplatne ID vypozicky.');
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        await connection.execute('SELECT id FROM pouzivatelia WHERE id = ? FOR UPDATE', [req.user.id]);
        const [[loan]] = await connection.execute('SELECT kniha_id FROM vypozicky WHERE id = ? AND pouzivatel_id = ? AND vratena = FALSE FOR UPDATE', [id, req.user.id]);
        if (!loan) {
            await connection.rollback();
            return res.status(404).send('Aktivna vypozicka neexistuje.');
        }
        const [stock] = await connection.execute('UPDATE knihy SET pocet_kusov = pocet_kusov + 1 WHERE id = ?', [loan.kniha_id]);
        if (!stock.affectedRows) throw new Error('Kniha vypozicky neexistuje.');
        await connection.execute('UPDATE vypozicky SET vratena = TRUE WHERE id = ?', [id]);
        await connection.commit();
        res.send('Kniha vratena.');
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally { connection.release(); }
});

app.delete('/api/vypozicky/vratene', requireUser, async (req, res) => {
    const [result] = await db.execute('DELETE FROM vypozicky WHERE pouzivatel_id = ? AND vratena = TRUE', [req.user.id]);
    res.send(`Pocet vymazanych zaznamov: ${result.affectedRows}`);
});

app.get('/api/vystupy/:typ', async (req, res) => {
    const typ = req.params.typ;
    const allowed = ['lacne-dostupne', 'tolkien-herbert', 'scifi-fantasy-obdobie', 'rizikove-vypozicky', 'moje-vypozicky'];
    if (!allowed.includes(typ)) return res.status(400).send('Neznamy typ vystupu.');
    let user;
    if (typ === 'moje-vypozicky') {
        user = await currentUser(req);
        if (!user) return res.status(401).send('Pre zobrazenie vasich vypoziciek sa prihlaste.');
    }
    const relational = await bookSchema() === 'relational';
    const source = relational
        ? '(SELECT k.id, k.nazov, a.meno AS autor, k.rok_vydania AS rok, k.cena, k.pocet_kusov, k.kategoria FROM knihy k JOIN autori a ON a.id = k.autor_id) AS k'
        : 'knihy AS k';
    let sql;
    const parameters = [];
    switch (typ) {
        case 'lacne-dostupne':
            sql = `SELECT k.id, k.nazov, k.autor, k.cena, k.pocet_kusov FROM ${source} WHERE k.pocet_kusov > 0 AND k.cena <= 15.00 ORDER BY k.cena ASC`;
            break;
        case 'tolkien-herbert':
            sql = `SELECT k.id, k.nazov, k.autor, k.rok, k.cena FROM ${source} WHERE (k.autor LIKE '%Tolkien%' OR k.autor LIKE '%Herbert%') AND k.rok > 1950 ORDER BY k.rok ASC`;
            break;
        case 'scifi-fantasy-obdobie':
            sql = `SELECT k.nazov, k.autor, k.kategoria, k.rok, k.cena FROM ${source} WHERE k.kategoria IN ('Sci-Fi', 'Fantasy') AND k.rok BETWEEN 1935 AND 1985 ORDER BY k.kategoria ASC, k.cena DESC`;
            break;
        case 'rizikove-vypozicky':
            sql = "SELECT id, pouzivatel_id, kniha_id, datum_vypozicky, poznamka FROM vypozicky WHERE vratena = FALSE AND (poznamka IS NOT NULL OR datum_vypozicky < '2026-11-20') ORDER BY datum_vypozicky ASC";
            break;
        case 'moje-vypozicky':
            sql = `SELECT v.id AS vypozicka_id, k.nazov, k.autor, v.datum_vypozicky, v.vratena FROM vypozicky v JOIN ${source} ON v.kniha_id = k.id WHERE v.pouzivatel_id = ? ORDER BY v.vratena ASC, v.datum_vypozicky DESC`;
            parameters.push(user.id);
            break;
    }
    const [rows] = await db.execute(sql, parameters);
    res.json(rows);
});

app.use('/api', (req, res) => res.status(404).send('API cesta sa nenasla.'));
app.use(express.static(path.join(__dirname, 'public'), { index: 'knihy.html' }));

app.use((req, res) => {
    res.set('Cache-Control', 'no-store');
    res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const fail = (status, sprava) => ['/api/prihlasenie', '/api/me'].includes(req.path)
        ? res.status(status).json({ sprava }) : res.status(status).send(sprava);
    if (error.type === 'entity.parse.failed') return fail(400, 'Neplatny JSON.');
    if (error.status === 413) return fail(413, 'Poziadavka je prilis velka.');
    if (error.status === 503) return fail(503, error.message);
    if (error.code === 'ER_WARN_DATA_OUT_OF_RANGE') return fail(409, 'Vysledna cena je prilis vysoka.');
    if (['ECONNREFUSED', 'ETIMEDOUT', 'ER_BAD_DB_ERROR', 'ER_NO_SUCH_TABLE', 'ER_ACCESS_DENIED_ERROR', 'ER_TABLEACCESS_DENIED_ERROR'].includes(error.code)) {
        console.error('Databaza:', error.code);
        return fail(503, 'Katalog sa nemoze pripojit k databaze. Skontrolujte nastavenie a skuste znova.');
    }
    console.error(error.code || error.name);
    fail(500, 'Operaciu sa nepodarilo dokoncit.');
});

app.listen(port, host, () => {
    console.log(`Katalog knih (${nodeEnv}): http://${host}:${port}/knihy.html`);
});
