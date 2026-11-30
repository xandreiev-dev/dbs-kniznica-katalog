CREATE TABLE vypozicky (
    id INT AUTO_INCREMENT PRIMARY KEY,
    pouzivatel_id INT NOT NULL,
    kniha_id INT NOT NULL,
    datum_vypozicky DATE NOT NULL,
    vratena BOOLEAN NOT NULL DEFAULT FALSE,
    INDEX (pouzivatel_id, vratena),
    INDEX (kniha_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE knihy
    ADD COLUMN pocet_kusov INT NOT NULL DEFAULT 3,
    ADD COLUMN kategoria VARCHAR(50) NOT NULL DEFAULT 'Beletria';

ALTER TABLE vypozicky ADD COLUMN poznamka VARCHAR(200);

START TRANSACTION;
UPDATE knihy SET kategoria = 'Fantasy', pocet_kusov = 4 WHERE nazov LIKE '%Hobit%';
UPDATE knihy SET kategoria = 'Sci-Fi', pocet_kusov = 2 WHERE nazov LIKE '%1984%' OR nazov LIKE '%Duna%';
UPDATE knihy SET kategoria = 'Fantasy' WHERE nazov IN ('Spolocenstvo prstena', 'Dve veze', 'Navrat krala');
UPDATE knihy SET kategoria = 'Fantasy', pocet_kusov = 4 WHERE nazov LIKE '%Harry Potter%';
UPDATE knihy SET kategoria = 'Sci-Fi', pocet_kusov = 2 WHERE nazov = 'Fahrenheit 451';

INSERT INTO vypozicky (pouzivatel_id, kniha_id, datum_vypozicky, vratena, poznamka) VALUES
    (1, 1, '2026-11-10', FALSE, 'Predlzena vypozicka'),
    (1, 2, '2026-11-15', TRUE, NULL),
    (1, 3, '2026-11-22', FALSE, 'Poskodeny obal');

UPDATE knihy SET pocet_kusov = pocet_kusov - 1 WHERE id IN (1, 3) AND pocet_kusov > 0;
COMMIT;
