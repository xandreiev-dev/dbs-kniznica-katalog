/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `kniznica_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;

USE `kniznica_db`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `autori` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `meno` varchar(100) NOT NULL,
  `krajina` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `autori` DISABLE KEYS */;
INSERT INTO `autori` VALUES
(1,'Danylo','UA'),
(2,'Tomas','SK'),
(3,'Matus','SK'),
(4,'Stefan',NULL),
(5,'J. R. R. Tolkien',NULL),
(6,'Antoine de Saint-Exupery',NULL),
(7,'J. K. Rowling',NULL),
(8,'George Orwell',NULL),
(9,'Ray Bradbury',NULL),
(10,'Ernest Hemingway',NULL),
(11,'Arthur Conan Doyle',NULL);
/*!40000 ALTER TABLE `autori` ENABLE KEYS */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `knihy` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nazov` varchar(255) NOT NULL,
  `autor_id` int(10) unsigned NOT NULL,
  `rok_vydania` smallint(5) unsigned DEFAULT NULL,
  `cena` decimal(10,2) DEFAULT NULL,
  `pocet_kusov` int(11) NOT NULL DEFAULT 3,
  `kategoria` varchar(50) NOT NULL DEFAULT 'Beletria',
  PRIMARY KEY (`id`),
  KEY `fk_knihy_autori` (`autor_id`),
  CONSTRAINT `fk_knihy_autori` FOREIGN KEY (`autor_id`) REFERENCES `autori` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `knihy` DISABLE KEYS */;
INSERT INTO `knihy` VALUES
(1,'Clovek vo svete',1,2024,100.00,2,'Beletria'),
(2,'Lepsi zivot',1,2020,150.00,3,'Beletria'),
(3,'Konec sveta',3,2008,60.00,2,'Beletria'),
(4,'Krasny vecer',4,2013,45.00,3,'Beletria'),
(5,'Biela noc',1,2022,220.00,3,'Beletria'),
(6,'Hobit',5,1937,12.90,4,'Fantasy'),
(7,'Spolocenstvo prstena',5,1954,16.90,3,'Fantasy'),
(8,'Dve veze',5,1954,16.90,3,'Fantasy'),
(9,'Navrat krala',5,1955,17.90,3,'Fantasy'),
(10,'Maly princ',6,1943,8.90,3,'Beletria'),
(11,'Harry Potter a kamen mudrcov',7,1997,14.90,4,'Fantasy'),
(12,'Harry Potter a tajomna komnata',7,1998,15.90,4,'Fantasy'),
(13,'1984',8,1949,11.90,2,'Sci-Fi'),
(14,'Zvieracia farma',8,1945,9.90,3,'Beletria'),
(15,'Fahrenheit 451',9,1953,12.50,2,'Sci-Fi'),
(16,'Starec a more',10,1952,10.50,3,'Beletria'),
(17,'Pes baskervillsky',11,1902,13.50,3,'Beletria');
/*!40000 ALTER TABLE `knihy` ENABLE KEYS */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `pouzivatelia` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `meno` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `heslo_hash` varchar(255) NOT NULL,
  `vytvoreny` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `pouzivatelia` DISABLE KEYS */;
INSERT INTO `pouzivatelia` VALUES
(1,'Adam Kovac','adam.kovac@example.com','$2b$10$HSgylDVJ.l.JhpYy5h6Rve14ztnOezfRDy.onriuziWsQwiUuB0Me','2026-11-23 09:18:57'),
(2,'Nina Horvathova','nina.horvathova@example.com','$2b$10$S6puHdH17IIdXaJj9I4BpeLMDqNW4KikLPaX3FNVttIZQ2m6ZNlaS','2026-11-23 09:18:57'),
(4,'Danylo Andreiev','xandreiev@stuba.sk','$2b$10$ND9wZYLKasTrVGbak.Oov.d47UhTd3zmLkGtJksr4WRjg5EpI1wF2','2026-11-23 09:57:18');
/*!40000 ALTER TABLE `pouzivatelia` ENABLE KEYS */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `vypozicky` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `pouzivatel_id` int(11) NOT NULL,
  `kniha_id` int(11) NOT NULL,
  `datum_vypozicky` date NOT NULL,
  `vratena` tinyint(1) NOT NULL DEFAULT 0,
  `poznamka` varchar(200) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `pouzivatel_id` (`pouzivatel_id`,`vratena`),
  KEY `kniha_id` (`kniha_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `vypozicky` DISABLE KEYS */;
INSERT INTO `vypozicky` VALUES
(1,1,1,'2026-11-10',0,'Predlzena vypozicka'),
(2,1,2,'2026-11-15',1,NULL),
(3,1,3,'2026-11-22',0,'Poskodeny obal');
/*!40000 ALTER TABLE `vypozicky` ENABLE KEYS */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;
