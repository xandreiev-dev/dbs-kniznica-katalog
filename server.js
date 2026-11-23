const express = require('express');
const mysql = require('mysql2/promise');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');

const app = express();
const db = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'kniznica_db',
    connectionLimit: 5,
    connectTimeout: 5000,
});

app.disable('x-powered-by');
app.use((req, res, next) => {
    res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.set('X-Content-Type-Options', 'nosniff');
    next();
});
app.use(express.json({ limit: '16kb' }));
app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

let schema;
async function bookSchema() {
    if (schema) return schema;
    const [rows] = await db.query('SHOW COLUMNS FROM knihy');
    const columns = new Set(rows.map(row => row.Field));
    if (!columns.has('cena')) {
        const error = new Error('V tabuľke knihy chýba stĺpec cena.');
        error.status = 503;
        throw error;
    }
    if (columns.has('autor_id') && columns.has('rok_vydania')) {
        schema = 'relational';
    } else if (columns.has('autor') && columns.has('rok')) {
        schema = 'flat';
    } else {
        const error = new Error('Tabuľka knihy nemá očakávané stĺpce pre autora a rok.');
        error.status = 503;
        throw error;
    }
    return schema;
}

app.get('/api/knihy', async (req, res) => {
    if (req.query.hladat !== undefined && typeof req.query.hladat !== 'string') {
        return res.status(400).send('Neplatný vyhľadávací výraz.');
    }
    const hladat = (req.query.hladat || '').trim();
    if (hladat.length > 255) return res.status(400).send('Vyhľadávací výraz je príliš dlhý.');
    const relational = await bookSchema() === 'relational';
    const columns = relational
        ? { id: 'k.id', nazov: 'k.nazov', autor: 'a.meno', rok: 'k.rok_vydania', cena: 'k.cena' }
        : { id: 'id', nazov: 'nazov', autor: 'autor', rok: 'rok', cena: 'cena' };
    const stlpec = typeof req.query.zoradit === 'string' && Object.hasOwn(columns, req.query.zoradit)
        ? columns[req.query.zoradit] : columns.id;
    const smer = req.query.smer === 'DESC' ? 'DESC' : 'ASC';
    let sql = relational
        ? 'SELECT k.id, k.nazov, a.meno AS autor, k.rok_vydania AS rok, k.cena FROM knihy k JOIN autori a ON a.id = k.autor_id'
        : 'SELECT id, nazov, autor, rok, cena FROM knihy';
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
    if (!book) return res.status(400).send('Neplatné údaje.');
    const id = await writeBook(await bookSchema() === 'relational', undefined, book);
    if (id === false) return res.status(409).send('V databáze je viac autorov s týmto menom.');
    res.status(201).json({ id });
});

app.put('/api/knihy/:id', async (req, res) => {
    const book = bookInput(req.body);
    const id = Number(req.params.id);
    if (!book || !/^[1-9]\d*$/.test(req.params.id) || id > 4294967295) {
        return res.status(400).send('Neplatné údaje.');
    }
    const saved = await writeBook(await bookSchema() === 'relational', id, book);
    if (saved === null) return res.status(404).send('Kniha sa nenašla.');
    if (saved === false) return res.status(409).send('V databáze je viac autorov s týmto menom.');
    res.send('Kniha upravená.');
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
    handler: (req, res) => res.status(429).json({ sprava: 'Príliš veľa pokusov. Skúste znova o 15 minút.' }),
});

function readEmail(value) {
    if (typeof value !== 'string') return null;
    const email = value.trim().toLowerCase();
    return email.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

app.get('/api/pouzivatelia', async (req, res) => {
    const [users] = await db.execute('SELECT id, meno, email FROM pouzivatelia ORDER BY id ASC');
    res.json(users);
});

app.post('/api/pouzivatelia', credentialLimit, async (req, res) => {
    const meno = typeof req.body?.meno === 'string' ? req.body.meno.trim() : '';
    const email = readEmail(req.body?.email);
    const heslo = req.body?.heslo;
    if (!meno || meno.length > 100 || !email) {
        return res.status(400).send('Vyplňte meno (najviac 100 znakov) a platný e-mail.');
    }
    if (typeof heslo !== 'string' || heslo.length < 6 || Buffer.byteLength(heslo, 'utf8') > 72) {
        return res.status(400).send('Heslo musí mať aspoň 6 znakov a najviac 72 bajtov v UTF-8.');
    }
    const hesloHash = await bcrypt.hash(heslo, 10);
    try {
        await db.execute('INSERT INTO pouzivatelia (meno, email, heslo_hash) VALUES (?, ?, ?)', [meno, email, hesloHash]);
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).send('Používateľ s týmto e-mailom už existuje.');
        throw error;
    }
    res.status(201).send('Používateľ bol úspešne zaregistrovaný.');
});

app.delete('/api/pouzivatelia/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!/^[1-9]\d*$/.test(req.params.id) || id > 2147483647) {
        return res.status(400).send('Neplatné ID používateľa.');
    }
    const [result] = await db.execute('DELETE FROM pouzivatelia WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).send('Používateľ sa nenašiel.');
    res.send('Používateľ vymazaný.');
});

app.post('/api/prihlasenie', credentialLimit, async (req, res) => {
    const email = readEmail(req.body?.email);
    const heslo = req.body?.heslo;
    if (!email || typeof heslo !== 'string' || !heslo || Buffer.byteLength(heslo, 'utf8') > 72) {
        return res.status(400).json({ sprava: 'Zadajte platný e-mail a heslo (najviac 72 bajtov v UTF-8).' });
    }
    const [[user]] = await db.execute('SELECT id, meno, email, heslo_hash FROM pouzivatelia WHERE email = ?', [email]);
    if (!user || !await bcrypt.compare(heslo, user.heslo_hash)) {
        return res.status(401).json({ sprava: 'Nesprávny e-mail alebo heslo.' });
    }
    res.json({
        sprava: 'Prihlásenie úspešné.',
        pouzivatel: { id: user.id, meno: user.meno, email: user.email },
    });
});

app.use('/api', (req, res) => res.status(404).send('API cesta sa nenašla.'));
app.use(express.static(path.join(__dirname, 'public'), { index: 'knihy.html' }));

app.use((req, res) => {
    res.set('Cache-Control', 'no-store');
    res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const fail = (status, sprava) => req.path === '/api/prihlasenie'
        ? res.status(status).json({ sprava }) : res.status(status).send(sprava);
    if (error.type === 'entity.parse.failed') return fail(400, 'Neplatný JSON.');
    if (error.status === 413) return fail(413, 'Požiadavka je príliš veľká.');
    if (error.status === 503) return fail(503, error.message);
    if (error.code === 'ER_WARN_DATA_OUT_OF_RANGE') return fail(409, 'Výsledná cena je príliš vysoká.');
    if (['ECONNREFUSED', 'ETIMEDOUT', 'ER_BAD_DB_ERROR', 'ER_NO_SUCH_TABLE', 'ER_ACCESS_DENIED_ERROR', 'ER_TABLEACCESS_DENIED_ERROR'].includes(error.code)) {
        console.error('Databáza:', error.code);
        return fail(503, 'Katalóg sa nemôže pripojiť k databáze. Skontrolujte nastavenie a skúste znova.');
    }
    console.error(error.code || error.name);
    fail(500, 'Operáciu sa nepodarilo dokončiť.');
});

const port = Number(process.env.PORT || 3000);
app.listen(port, '127.0.0.1', () => {
    console.log(`Katalóg kníh: http://127.0.0.1:${port}/knihy.html`);
});
