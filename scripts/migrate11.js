require('dotenv').config({ quiet: true });

const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

async function migrate11(connection, { seed = true } = {}) {
    const statements = fs.readFileSync(path.join(__dirname, '../migrations/011-vypozicky.sql'), 'utf8')
        .split(';').map(sql => sql.trim()).filter(Boolean);
    const [tables] = await connection.query("SHOW TABLES LIKE 'vypozicky'");
    const created = tables.length === 0;
    if (created) await connection.query(statements[0]);
    const [bookColumns] = await connection.query('SHOW COLUMNS FROM knihy');
    const fields = new Set(bookColumns.map(column => column.Field));
    if (!fields.has('pocet_kusov') && !fields.has('kategoria')) {
        await connection.query(statements[1]);
    } else {
        if (!fields.has('pocet_kusov')) await connection.query('ALTER TABLE knihy ADD COLUMN pocet_kusov INT NOT NULL DEFAULT 3');
        if (!fields.has('kategoria')) await connection.query("ALTER TABLE knihy ADD COLUMN kategoria VARCHAR(50) NOT NULL DEFAULT 'Beletria'");
    }
    const [loanColumns] = await connection.query('SHOW COLUMNS FROM vypozicky');
    if (!loanColumns.some(column => column.Field === 'poznamka')) await connection.query(statements[2]);
    let seeded = false;
    if (created && seed) {
        const [[user]] = await connection.query('SELECT COUNT(*) AS count FROM pouzivatelia WHERE id = 1');
        const [[books]] = await connection.query('SELECT COUNT(*) AS count FROM knihy WHERE id IN (1, 2, 3)');
        if (user.count === 1 && books.count === 3) {
            try {
                for (const sql of statements.slice(3)) await connection.query(sql);
                seeded = true;
            } catch (error) {
                await connection.rollback();
                throw error;
            }
        }
    }
    return { created, seeded };
}

module.exports = migrate11;

if (require.main === module) {
    (async () => {
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
            user: process.env.MIGRATION_DB_USER || process.env.DB_USER || 'root',
            password: process.env.MIGRATION_DB_PASSWORD ?? process.env.DB_PASSWORD ?? '',
            database: process.env.DB_NAME || 'kniznica_db',
        });
        try { console.log('Cvicenie 11:', await migrate11(connection)); }
        finally { await connection.end(); }
    })().catch(error => { console.error('Migracia:', error.code || error.message); process.exitCode = 1; });
}
