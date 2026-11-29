-- KontrataLumina: Contract Expiry Tracker  (Activity #3: database.sql)
-- Developer: Benedict Gamba (BSIT-3A)
--
-- The server imports this file into YOUR database whenever it changes
-- (that resets the tables, so keep your sample data in here).
-- Do NOT add CREATE DATABASE or USE lines; the server picks the database for you.
-- Safe to import twice: every table is dropped first.
--
-- All contract dates are RELATIVE TO THE DAY YOU IMPORT (CURDATE() +/- n days),
-- so the "expiring within 30 days" sample records are always valid.
-- Re-import this file on the day you test in Postman.
--
-- DEMO LOGINS (sample data only)
--   officer@kontratalumina.test      / officer@123   (Procurement officer)
--   head.mayor@kontratalumina.test   / head@123      (Department head, Office of the Mayor)
--   head.gso@kontratalumina.test     / head@123      (Department head, General Services Office)
--   head.mho@kontratalumina.test     / head@123      (Department head, Municipal Health Office)
--   head.pso@kontratalumina.test     / head@123      (Department head, Public Safety Office)

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS renewals;
DROP TABLE IF EXISTS contracts;
DROP TABLE IF EXISTS suppliers;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS departments;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- departments
-- ---------------------------------------------------------------------
CREATE TABLE departments (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- users (login). department_id is NULL for procurement officers.
-- Passwords are bcrypt hashes, never plain text.
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('procurement_officer','department_head') NOT NULL,
  department_id INT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- suppliers
-- ---------------------------------------------------------------------
CREATE TABLE suppliers (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(120) NOT NULL,
  service_type   ENUM('internet','security_guard','janitorial','other') NOT NULL,
  contact_person VARCHAR(100) NULL,
  contact_number VARCHAR(30)  NULL,
  email          VARCHAR(120) NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- contracts
-- A supplier that still has contracts cannot be deleted (ON DELETE RESTRICT
-- is the database safety net; the API checks it first and returns 409).
-- ---------------------------------------------------------------------
CREATE TABLE contracts (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  supplier_id   INT NOT NULL,
  department_id INT NOT NULL,
  title         VARCHAR(150) NOT NULL,
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  amount        DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status        ENUM('active','expired','terminated') NOT NULL DEFAULT 'active',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_contracts_supplier
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_contracts_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_contracts_end_date (end_date),
  INDEX idx_contracts_dept_end (department_id, end_date),
  INDEX idx_contracts_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- renewals (history of every extension of a contract)
-- Deleting a contract removes its renewal history with it.
-- ---------------------------------------------------------------------
CREATE TABLE renewals (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  contract_id       INT NOT NULL,
  renewed_on        DATE NOT NULL,
  previous_end_date DATE NOT NULL,
  new_end_date      DATE NOT NULL,
  amount            DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  remarks           VARCHAR(500) NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_renewals_contract
    FOREIGN KEY (contract_id) REFERENCES contracts(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  INDEX idx_renewals_contract (contract_id, renewed_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- SAMPLE DATA
-- =====================================================================

INSERT INTO departments (id, name) VALUES
  (1, 'Office of the Mayor'),
  (2, 'General Services Office'),
  (3, 'Municipal Health Office'),
  (4, 'Public Safety Office');

-- Passwords: officer@123 (officer) and head@123 (all department heads)
INSERT INTO users (id, name, email, password_hash, role, department_id) VALUES
  (1, 'Maria Lourdes Santos', 'officer@kontratalumina.test',    '$2y$12$3T5Pfbf6Ki1fAKt.IzrWSeoETs8.3hXeDr34mh8zbFoDW8e8MAawC', 'procurement_officer', NULL),
  (2, 'Ramon Dela Pena',      'head.mayor@kontratalumina.test', '$2y$12$wObYpmsg8VbQMK1aWhKDFObc0Mx1pEV53lBg89WA4jS6yesIUeSr.', 'department_head',     1),
  (3, 'Elena Magsaysay',      'head.gso@kontratalumina.test',   '$2y$12$g5vleG3PqKczkm4pOfl0bObM/dx3zad6Ng5GS44YbAHHU7NryCrxu', 'department_head',     2),
  (4, 'Dr. Jose Villanueva',  'head.mho@kontratalumina.test',   '$2y$12$Bn/CwFYFs2Q.e.EPfcZHm.pimRgJg7lbGHUYeCxlJUG8gRAiwtNfm', 'department_head',     3),
  (5, 'Carlos Navarro',       'head.pso@kontratalumina.test',   '$2y$12$pcAS9TBy8eNeBN0LV4AkxuhztlllhLHrX7eZTOA0Iab4adXDi.pga', 'department_head',     4);

-- Supplier 7 has NO contracts  -> deleting it should PASS.
-- Suppliers 1-6 have contracts -> deleting any of them should FAIL (409).
INSERT INTO suppliers (id, name, service_type, contact_person, contact_number, email) VALUES
  (1, 'NetLink Broadband Services', 'internet',       'Paolo Reyes',    '0917-555-0101', 'sales@netlink.example'),
  (2, 'FiberNet Mindanao',          'internet',       'Grace Tan',      '0918-555-0102', 'accounts@fibernet.example'),
  (3, 'Sentinel Guard Agency',      'security_guard', 'Rodel Aquino',   '0919-555-0103', 'ops@sentinel.example'),
  (4, 'IronShield Security',        'security_guard', 'Mark Bautista',  '0920-555-0104', 'contracts@ironshield.example'),
  (5, 'BrightClean Janitorial',     'janitorial',     'Liza Fernandez', '0921-555-0105', 'hello@brightclean.example'),
  (6, 'SparkleWorks Cleaning',      'janitorial',     'Anna Cruz',      '0922-555-0106', 'office@sparkleworks.example'),
  (7, 'Pioneer Pest Control',       'other',          'Jun Ramos',      '0923-555-0107', 'info@pioneerpest.example');

-- Contract end dates relative to the import day:
--   ids 3, 1, 2, 9  expire in 7, 12, 25, 30 days -> "expiring soon" (id 9 = the 30-day boundary: PASS)
--   id 11           expires in 31 days            -> NOT expiring soon (just outside the window: FAIL)
--   id 6            already expired (10 days ago)
--   id 8            terminated
--   id 10           starts in the future
-- Departments: 1 Mayor, 2 General Services, 3 Health, 4 Public Safety
INSERT INTO contracts (id, supplier_id, department_id, title, start_date, end_date, amount, status) VALUES
  (1,  1, 1, 'Municipal Hall Fiber Internet',            DATE_ADD(CURDATE(), INTERVAL -1100 DAY), DATE_ADD(CURDATE(), INTERVAL 12 DAY),   180000.00, 'active'),
  (2,  3, 4, 'Public Market Security Guards',            DATE_ADD(CURDATE(), INTERVAL -700 DAY),  DATE_ADD(CURDATE(), INTERVAL 25 DAY),   960000.00, 'active'),
  (3,  5, 2, 'Municipal Hall Janitorial Services',       DATE_ADD(CURDATE(), INTERVAL -170 DAY),  DATE_ADD(CURDATE(), INTERVAL 7 DAY),    240000.00, 'active'),
  (4,  2, 3, 'Health Office Internet Subscription',      DATE_ADD(CURDATE(), INTERVAL -100 DAY),  DATE_ADD(CURDATE(), INTERVAL 200 DAY),   96000.00, 'active'),
  (5,  4, 3, 'Health Center Security Guards',            DATE_ADD(CURDATE(), INTERVAL -30 DAY),   DATE_ADD(CURDATE(), INTERVAL 335 DAY), 720000.00, 'active'),
  (6,  6, 4, 'Public Safety Building Janitorial',        DATE_ADD(CURDATE(), INTERVAL -800 DAY),  DATE_ADD(CURDATE(), INTERVAL -10 DAY),  210000.00, 'expired'),
  (7,  5, 3, 'Health Center Janitorial Services',        DATE_ADD(CURDATE(), INTERVAL -200 DAY),  DATE_ADD(CURDATE(), INTERVAL 60 DAY),   180000.00, 'active'),
  (8,  3, 1, 'Municipal Hall Security Guards (old)',     DATE_ADD(CURDATE(), INTERVAL -700 DAY),  DATE_ADD(CURDATE(), INTERVAL -30 DAY),  840000.00, 'terminated'),
  (9,  1, 4, 'Public Safety Backup Internet Link',       DATE_ADD(CURDATE(), INTERVAL -335 DAY),  DATE_ADD(CURDATE(), INTERVAL 30 DAY),    72000.00, 'active'),
  (10, 6, 2, 'GSO Annex Janitorial Services',            DATE_ADD(CURDATE(), INTERVAL 5 DAY),     DATE_ADD(CURDATE(), INTERVAL 370 DAY), 228000.00, 'active'),
  (11, 2, 2, 'GSO Internet Subscription',                DATE_ADD(CURDATE(), INTERVAL -334 DAY),  DATE_ADD(CURDATE(), INTERVAL 31 DAY),   108000.00, 'active');

-- Renewal history. Each renewal's previous_end_date is the contract's end date
-- before that renewal, and new_end_date is later than it (rule PASS).
-- The newest renewal of each contract ends on the contract's current end_date.
INSERT INTO renewals (id, contract_id, renewed_on, previous_end_date, new_end_date, amount, remarks) VALUES
  (1, 1, DATE_ADD(CURDATE(), INTERVAL -740 DAY), DATE_ADD(CURDATE(), INTERVAL -735 DAY), DATE_ADD(CURDATE(), INTERVAL -370 DAY), 170000.00, 'First renewal, same monthly rate'),
  (2, 1, DATE_ADD(CURDATE(), INTERVAL -375 DAY), DATE_ADD(CURDATE(), INTERVAL -370 DAY), DATE_ADD(CURDATE(), INTERVAL 12 DAY),   180000.00, 'Second renewal, small rate increase'),
  (3, 2, DATE_ADD(CURDATE(), INTERVAL -340 DAY), DATE_ADD(CURDATE(), INTERVAL -335 DAY), DATE_ADD(CURDATE(), INTERVAL 25 DAY),   960000.00, 'Renewed with two additional guards'),
  (4, 6, DATE_ADD(CURDATE(), INTERVAL -440 DAY), DATE_ADD(CURDATE(), INTERVAL -435 DAY), DATE_ADD(CURDATE(), INTERVAL -10 DAY),  210000.00, 'Renewed for one more year');
