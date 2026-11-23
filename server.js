const express = require('express');
const mysql = require('mysql2/promise');
const path = require('node:path');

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
    const stlpec = Object.hasOwn(columns, req.query.zoradit) ? columns[req.query.zoradit] : columns.id;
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

app.use('/api', (req, res) => res.status(404).send('API cesta sa nenašla.'));
app.use(express.static(path.join(__dirname, 'public'), { index: 'knihy.html' }));

app.use((req, res) => {
    res.set('Cache-Control', 'no-store');
    res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') return res.status(400).send('Neplatný JSON.');
    if (error.status === 413) return res.status(413).send('Požiadavka je príliš veľká.');
    if (error.status === 503) return res.status(503).send(error.message);
    if (error.code === 'ER_WARN_DATA_OUT_OF_RANGE') return res.status(409).send('Výsledná cena je príliš vysoká.');
    if (['ECONNREFUSED', 'ETIMEDOUT', 'ER_BAD_DB_ERROR', 'ER_NO_SUCH_TABLE', 'ER_ACCESS_DENIED_ERROR'].includes(error.code)) {
        console.error('Databáza:', error.code);
        return res.status(503).send('Katalóg sa nemôže pripojiť k databáze. Skontrolujte nastavenie a skúste znova.');
    }
    console.error(error.code || error.name);
    res.status(500).send('Operáciu sa nepodarilo dokončiť.');
});

const port = Number(process.env.PORT || 3000);
app.listen(port, '127.0.0.1', () => {
    console.log(`Katalóg kníh: http://127.0.0.1:${port}/knihy.html`);
});
