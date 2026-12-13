-- MySQL dump 10.13  Distrib 8.0.19, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: archem_system
-- ------------------------------------------------------
-- Server version	8.0.19

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `applications`
--

DROP TABLE IF EXISTS `applications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `applications` (
  `application_id` int NOT NULL AUTO_INCREMENT,
  `application_name` varchar(60) DEFAULT NULL,
  PRIMARY KEY (`application_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `applications`
--

LOCK TABLES `applications` WRITE;
/*!40000 ALTER TABLE `applications` DISABLE KEYS */;
INSERT INTO `applications` VALUES (1,'Tank Sounding'),(2,'Logistics'),(3,'User Maintenance');
/*!40000 ALTER TABLE `applications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `module_permissions`
--

DROP TABLE IF EXISTS `module_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `module_permissions` (
  `module_permission_id` int NOT NULL AUTO_INCREMENT,
  `module_id` int DEFAULT NULL,
  `module_permission_name` varchar(60) DEFAULT NULL,
  `description` varchar(100) DEFAULT NULL,
  `required_permission` int DEFAULT NULL,
  PRIMARY KEY (`module_permission_id`),
  UNIQUE KEY `UK_module_permissions_module_permission_name` (`module_permission_name`)
) ENGINE=InnoDB AUTO_INCREMENT=61 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `module_permissions`
--

LOCK TABLES `module_permissions` WRITE;
/*!40000 ALTER TABLE `module_permissions` DISABLE KEYS */;
INSERT INTO `module_permissions` VALUES (1,1,'day_entry_view','View Day Entry Records',NULL),(2,1,'day_entry_crud','Add/Edit',1),(3,2,'pms_view','View Product Movement Slip Records',NULL),(4,2,'pms_crud','Add/Edit',3),(5,3,'movements_view','View Records',NULL),(6,3,'movements_crud','Add/Edit',5),(7,4,'reports_view','View Reports',NULL),(8,5,'inventory_summary_view','Generate Inventory Summary Report',NULL),(9,6,'maintenance_tanks_view','View Tanks List',NULL),(10,6,'maintenance_tanks_crud','Add/Edit',9),(11,7,'maintenance_fractional_view','View Fractional List',NULL),(12,7,'maintenance_fractional_crud','Add/Edit',11),(13,8,'maintenance_height_view','View',NULL),(14,8,'maintenance_height_crud','Add/Edit',13),(15,9,'maintenance_sg_view','View',NULL),(16,9,'maintenance_sg_crud','Add/Edit',15),(17,10,'salesorder_view','View',NULL),(18,10,'salesorder_crud','Add/Edit',17),(19,11,'customerdelivery_view','View',NULL),(20,11,'customerdelivery_crud_atw','ATW Add/Edit',19),(21,12,'deliveryreport_view','Generate Delivery Report',NULL),(22,13,'purchaseorder_view','View',NULL),(23,13,'purchaseorder_crud','Add/Edit',22),(24,14,'suppliermonitoring_view','View',NULL),(25,14,'suppliermonitoring_crud','Add/Edit',24),(26,15,'receivingreport_view','Generate Receiving Report',NULL),(27,16,'haulbilling_view','View',NULL),(28,16,'haulbilling_crud','Add/Edit',27),(29,17,'sealusagereport_view','View',NULL),(30,18,'maintenance_customers_view','View',NULL),(31,18,'maintenance_customers_crud','Add/Edit',30),(32,19,'maintenance_drivers_view','View',NULL),(33,19,'maintenance_drivers_crud','Add/Edit',32),(34,20,'maintenance_haulers_view','View',NULL),(35,20,'maintenance_haulers_crud','Add/Edit',34),(36,21,'maintenance_products_view','View',NULL),(37,21,'maintenance_products_crud','Add/Edit',36),(38,22,'maintenance_settings_view','View',NULL),(39,22,'maintenance_settings_crud','Add/Edit',38),(40,23,'maintenance_source_view','View',NULL),(41,23,'maintenance_source_crud','Add/Edit',40),(42,24,'tanksounding_locktransactions','Disable editing / creating transactions for specific dates',NULL),(43,25,'user_maintenance','Grant users permissions to applications',NULL),(44,11,'customerdelivery_crud_details','Add/Edit Details',NULL),(45,11,'customerdelivery_cancel','Cancel Transaction',NULL),(46,11,'customerdelivery_cancel_with_details','Cancel Transaction with Details',NULL),(47,11,'customerdelivery_approve_gatepass','Approve Gate Pass',NULL),(48,26,'weighingreport_view','View',NULL),(49,27,'maintenance_packaging_view','View',NULL),(50,27,'maintenance_packaging_crud','Add/Edit',NULL),(51,28,'maintenance_seal_view','View',NULL),(52,28,'maintenance_seal_crud','Add/Edit',NULL),(53,29,'maintenance_supplier_view','View',NULL),(54,29,'maintenance_supplier_crud','Add/Edit',NULL),(55,30,'maintenance_tod_view','View',NULL),(56,30,'maintenance_tod_crud','Add/Edit',NULL),(57,31,'maintenance_terms_view','View',NULL),(58,31,'maintenance_terms_crud','Add/Edit',NULL),(59,32,'maintenance_plate_number_view','View',NULL),(60,32,'maintenance_plate_number_crud','Add/Edit',NULL);
/*!40000 ALTER TABLE `module_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `modules`
--

DROP TABLE IF EXISTS `modules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `modules` (
  `module_id` int NOT NULL AUTO_INCREMENT,
  `application_id` int DEFAULT NULL,
  `module_name` varchar(60) DEFAULT NULL,
  PRIMARY KEY (`module_id`)
) ENGINE=InnoDB AUTO_INCREMENT=33 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `modules`
--

LOCK TABLES `modules` WRITE;
/*!40000 ALTER TABLE `modules` DISABLE KEYS */;
INSERT INTO `modules` VALUES (1,1,'Day Entry'),(2,1,'Product Movement Slip'),(3,1,'Movements'),(4,1,'Reports'),(5,1,'Inventory Summary'),(6,1,'Maintenance - Tanks'),(7,1,'Maintenance - Fractional'),(8,1,'Maintenance - Height'),(9,1,'Maintenance - SG'),(10,2,'Sales Order'),(11,2,'Customer Delivery'),(12,2,'Delivery Report'),(13,2,'Purchase Order'),(14,2,'Supplier Monitoring'),(15,2,'Receiving Report'),(16,2,'Haul Billing'),(17,2,'Seal Usage Report'),(18,2,'Maintenance - Customers'),(19,2,'Maintenance - Drivers'),(20,2,'Maintenance - Haulers'),(21,2,'Maintenance - Products'),(22,2,'Maintenance - Settings'),(23,2,'Maintenance - Source'),(24,1,'Lock Transactions'),(25,3,'User Maintenance'),(26,2,'Weighing Report'),(27,2,'Maintenance - Packaging'),(28,2,'Maintenance - Seal'),(29,2,'Maintenance - Supplier'),(30,2,'Maintenance - Tender of Delivery'),(31,2,'Maintenance - Terms'),(32,2,'Maintenance - Plate Numbers');
/*!40000 ALTER TABLE `modules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `password_settings`
--

DROP TABLE IF EXISTS `password_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `password_settings` (
  `settings_id` int NOT NULL AUTO_INCREMENT,
  `password_length` tinyint DEFAULT NULL,
  `password_special_chars` tinyint(1) DEFAULT '1',
  `password_with_number` tinyint(1) DEFAULT '1',
  `password_with_capital` tinyint(1) DEFAULT '1',
  PRIMARY KEY (`settings_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `password_settings`
--

LOCK TABLES `password_settings` WRITE;
/*!40000 ALTER TABLE `password_settings` DISABLE KEYS */;
INSERT INTO `password_settings` VALUES (1,8,1,1,1);
/*!40000 ALTER TABLE `password_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `settings_name` varchar(30) NOT NULL,
  `settings_value` varchar(100) NOT NULL,
  PRIMARY KEY (`settings_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settings`
--

LOCK TABLES `settings` WRITE;
/*!40000 ALTER TABLE `settings` DISABLE KEYS */;
INSERT INTO `settings` VALUES ('vat_percent','12');
/*!40000 ALTER TABLE `settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tax_rates`
--

DROP TABLE IF EXISTS `tax_rates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tax_rates` (
  `tax_rate_id` int NOT NULL AUTO_INCREMENT,
  `tax_rate_name` varchar(30) DEFAULT NULL,
  `tax_rate_value` double DEFAULT NULL,
  PRIMARY KEY (`tax_rate_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tax_rates`
--

LOCK TABLES `tax_rates` WRITE;
/*!40000 ALTER TABLE `tax_rates` DISABLE KEYS */;
INSERT INTO `tax_rates` VALUES (1,'VAT-Exempt',0),(2,'VAT-ZERO Rated',0),(3,'VAT-12%',12);
/*!40000 ALTER TABLE `tax_rates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_permissions`
--

DROP TABLE IF EXISTS `user_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_permissions` (
  `user_id` varchar(100) DEFAULT NULL,
  `module_permission_name` varchar(60) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_permissions`
--

LOCK TABLES `user_permissions` WRITE;
/*!40000 ALTER TABLE `user_permissions` DISABLE KEYS */;
INSERT INTO `user_permissions` VALUES ('test2','day_entry_view'),('test2','movements_view'),('test','customerdelivery_view'),('test','customerdelivery_crud_atw'),('test','deliveryreport_view'),('test','purchaseorder_view'),('test','receivingreport_view'),('test','customerdelivery_cancel'),('test','customerdelivery_approve_gatepass'),('glenn','customerdelivery_approve_gatepass'),('mike','day_entry_view'),('mike','maintenance_fractional_view'),('mike','day_entry_crud'),('mike','pms_view'),('mike','maintenance_fractional_crud'),('mike','pms_crud'),('mike','movements_view'),('mike','movements_crud'),('mike','reports_view'),('mike','inventory_summary_view'),('mike','maintenance_height_view'),('mike','maintenance_height_crud'),('mike','maintenance_sg_view'),('mike','maintenance_sg_crud'),('mike','salesorder_view'),('mike','salesorder_crud'),('mike','customerdelivery_view'),('mike','customerdelivery_crud_atw'),('mike','deliveryreport_view'),('mike','purchaseorder_view'),('mike','purchaseorder_crud'),('mike','suppliermonitoring_view'),('mike','suppliermonitoring_crud'),('mike','receivingreport_view'),('mike','haulbilling_view'),('mike','haulbilling_crud'),('mike','sealusagereport_view'),('mike','maintenance_customers_view'),('mike','maintenance_customers_crud'),('mike','maintenance_drivers_view'),('mike','maintenance_drivers_crud'),('mike','maintenance_haulers_view'),('mike','maintenance_haulers_crud'),('mike','maintenance_products_view'),('mike','maintenance_products_crud'),('mike','maintenance_settings_view'),('mike','maintenance_settings_crud'),('mike','maintenance_source_view'),('mike','maintenance_source_crud'),('mike','tanksounding_locktransactions'),('mike','user_maintenance'),('mike','customerdelivery_crud_details'),('mike','customerdelivery_cancel'),('mike','customerdelivery_cancel_with_details'),('mike','customerdelivery_approve_gatepass'),('mike','weighingreport_view'),('mike','maintenance_packaging_view'),('mike','maintenance_packaging_crud'),('mike','maintenance_seal_view'),('mike','maintenance_seal_crud'),('mike','maintenance_supplier_view'),('mike','maintenance_supplier_crud'),('mike','maintenance_tod_view'),('mike','maintenance_tod_crud'),('mike','maintenance_terms_view'),('mike','maintenance_terms_crud'),('mike','maintenance_uom_view'),('mike','maintenance_uom_crud'),('mike','customerdelivery_crud'),('mike','maintenance_tanks_view'),('mike','maintenance_tanks_crud'),('mike','maintenance_plate_number_view'),('mike','maintenance_plate_number_crud'),('omar','day_entry_crud'),('omar','day_entry_view'),('omar','pms_crud'),('omar','reports_view'),('omar','movements_view'),('omar','movements_crud'),('omar','pms_view'),('omar','maintenance_height_view'),('omar','maintenance_height_crud'),('omar','maintenance_sg_view'),('omar','maintenance_sg_crud'),('omar','salesorder_view'),('omar','maintenance_fractional_crud'),('omar','maintenance_tanks_view'),('omar','customerdelivery_view'),('omar','inventory_summary_view'),('omar','customerdelivery_crud_atw'),('omar','deliveryreport_view'),('omar','purchaseorder_view'),('omar','maintenance_tanks_crud'),('omar','purchaseorder_crud'),('omar','salesorder_crud'),('omar','maintenance_fractional_view'),('omar','suppliermonitoring_crud'),('omar','receivingreport_view'),('omar','haulbilling_view'),('omar','haulbilling_crud'),('omar','sealusagereport_view'),('omar','maintenance_customers_view'),('omar','maintenance_customers_crud'),('omar','maintenance_drivers_view'),('omar','suppliermonitoring_view'),('omar','maintenance_haulers_view'),('omar','maintenance_haulers_crud'),('omar','maintenance_products_view'),('omar','maintenance_products_crud'),('omar','maintenance_settings_view'),('omar','maintenance_settings_crud'),('omar','maintenance_source_view'),('omar','maintenance_source_crud'),('omar','tanksounding_locktransactions'),('omar','maintenance_drivers_crud'),('omar','customerdelivery_crud_details'),('omar','customerdelivery_cancel'),('omar','customerdelivery_cancel_with_details'),('omar','customerdelivery_approve_gatepass'),('omar','weighingreport_view'),('omar','maintenance_packaging_view'),('omar','maintenance_packaging_crud'),('omar','maintenance_seal_view'),('omar','maintenance_seal_crud'),('omar','user_maintenance'),('omar','maintenance_supplier_crud'),('omar','maintenance_tod_view'),('omar','maintenance_tod_crud'),('omar','maintenance_terms_view'),('omar','maintenance_terms_crud'),('omar','maintenance_plate_number_view'),('omar','maintenance_plate_number_crud'),('omar','maintenance_supplier_view');
/*!40000 ALTER TABLE `user_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `recid` int NOT NULL AUTO_INCREMENT,
  `user_id` varchar(100) NOT NULL,
  `first_name` varchar(100) NOT NULL,
  `last_name` varchar(100) NOT NULL,
  `full_name` varchar(256) GENERATED ALWAYS AS (concat_ws(_utf8mb4', ',`last_name`,`first_name`)) VIRTUAL,
  `email` varchar(255) DEFAULT NULL,
  `user_password` varchar(100) DEFAULT NULL,
  `pwd` varchar(512) CHARACTER SET utf8 COLLATE utf8_general_ci DEFAULT NULL,
  `login_on_this_ips_only` varchar(1000) DEFAULT NULL,
  `is_cancelled` bit(1) DEFAULT b'0',
  `date_cancelled` datetime DEFAULT NULL,
  `cancelled_by` varchar(100) DEFAULT NULL,
  `cancelled_reason` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`recid`),
  UNIQUE KEY `UK_users_user_id` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` (`recid`, `user_id`, `first_name`, `last_name`, `email`, `user_password`, `pwd`, `login_on_this_ips_only`, `is_cancelled`, `date_cancelled`, `cancelled_by`, `cancelled_reason`) VALUES (2,'test3','first','last',NULL,NULL,'$2a$10$2ju5vBQujdi2AYfJo1HFx.hO5rChpe4e59bWYEDoI1v42R1kqYyiq',NULL,_binary '','2021-07-29 12:12:50','mike','test'),(3,'charles','Charles','Cea',NULL,NULL,'$2a$10$OUUB1ERqYrxT265kV0HpUOojzc4X9LnBlezvFwSYz/XLngNVFGITq',NULL,_binary '\0',NULL,NULL,NULL),(4,'jayarrhernandez.archem','Jay Arr','Hernandez',NULL,NULL,'$2a$10$.qo2lQlOCtrGSHSzaHA/s.KlXVIfvVgpuyR3uMSbg7zTgkIJuH8uW',NULL,_binary '\0',NULL,NULL,NULL),(5,'MarkAlejandro','Mark','Alejandro',NULL,NULL,'$2a$10$Wr5jamr7fE6uPLSYJ/WZXuzqUKftRZlTygGBurmC9t/z315hLBO/O',NULL,_binary '\0',NULL,NULL,NULL),(6,'glenn','Rey Glenn','Temario','',NULL,'$2a$10$mUPkwqy2XGweMx6fd4YBb.DnCq0v6hN84FoDlADVbvm70aXWMybu.',NULL,_binary '\0',NULL,NULL,NULL),(7,'ael','Jun Arnol','Lim',NULL,NULL,'$2a$10$JVF/uWWBRE6TsI/5AbQ4sO19ZLdZDWCAWL1HrKFcqd27hXE1qMv16',NULL,_binary '\0',NULL,NULL,NULL),(8,'vijay','Vijay','Rajaindran',NULL,NULL,'$2a$10$jk.dXpyXs4hjtPvzrJ0hpexUOX7.ZpbEsB.YN7illv6EwWTNt0aFi',NULL,_binary '\0',NULL,NULL,NULL),(9,'mel','Mel','Yabut',NULL,NULL,'$2a$10$ehI7CFMdfO9wd/1hJcpk/u3dFWktUPCEamcQt845Lq0iriOpNtU8e',NULL,_binary '\0',NULL,NULL,NULL),(10,'joemar','Joemar','Carlos',NULL,NULL,'$2a$10$vXbXO.KEpBJXx57xp3q7Setjmq0H2ymMh1lg3bSX1Fgkf7r2T7Xm2',NULL,_binary '\0',NULL,NULL,NULL),(11,'cybelle','Cybelle Mae','Micabalo',NULL,NULL,'$2a$10$TmHPeQn4WZhwbvbSQ6dUguCBE7uaibl6ghJg8HCbTIz.Yt/4TGrYK',NULL,_binary '\0',NULL,NULL,NULL),(19,'mike','Michael','Reyes','reyes_michael_s@yahoo.com',NULL,'$2a$10$qmwtHeTvcWsNhtkWT7.49OM8/L5KZ5Vpi4xf7GBONeyuX.xibNzJq',NULL,_binary '\0',NULL,NULL,NULL),(20,'test2','2','1',NULL,NULL,'$2a$10$kQgvDyNK8HDVNqQdXQkDWezBe./VD8NudjnqdgiKDxaklyNMdpwD6',NULL,_binary '','2021-07-29 12:12:34','mike','test'),(21,'test','test','tet','te@dasdf.com',NULL,'$2a$10$mH5ANATjgYW30c5tEIIHZOSWUwSHZrXaP4/lmsE46mEaV4Kz4b/KG',NULL,_binary '\0',NULL,NULL,NULL),(22,'new','new','new','',NULL,'$2a$10$EHW6YtNcEnphYk0j.aSwbO0HxW0hVAo433AmplFnbG/aCMGSqfyKi',NULL,_binary '\0',NULL,NULL,NULL),(23,'omar','Omar','Mariano','',NULL,'$2a$10$5gBappfEojMwn79yMIy4yejbgoktPATVRah8U8L73xzgnz3pccM2q',NULL,_binary '\0',NULL,NULL,NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'archem_system'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2022-02-02 13:55:02
