-- Esquema de la base de datos Mazapin
-- crea la base de datos y las tablas necesarias para productos, usuarios y pedidos

CREATE DATABASE IF NOT EXISTS mazapin CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mazapin;

CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(190) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(120) NOT NULL,
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  vendor_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  stock INT NOT NULL DEFAULT 0,
  badge VARCHAR(80),
  image VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

SET @image_column_exists = (
  SELECT COUNT(*)
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'products'
    AND column_name = 'image'
);
SET @image_column_migration = IF(
  @image_column_exists = 0,
  'ALTER TABLE products ADD COLUMN image VARCHAR(255)',
  'SELECT 1'
);
PREPARE image_column_statement FROM @image_column_migration;
EXECUTE image_column_statement;
DEALLOCATE PREPARE image_column_statement;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(190) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(128) NOT NULL,
  role ENUM('customer', 'vendor', 'admin') NOT NULL DEFAULT 'customer',
  status ENUM('enabled', 'disabled') NOT NULL DEFAULT 'enabled',
  wearable_pairing_code VARCHAR(32) NULL UNIQUE,
  require_password_change BOOLEAN NOT NULL DEFAULT FALSE,
  last_login DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wearable_devices (
  device_id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  credential_hash CHAR(64) NOT NULL,
  device_name VARCHAR(120) NOT NULL DEFAULT 'Mazapin Wear',
  paired_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TIMESTAMP NULL,
  revoked_at TIMESTAMP NULL,
  UNIQUE KEY uq_wearable_device_credential (credential_hash),
  INDEX idx_wearable_devices_user_active (user_id, revoked_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS wearable_notifications (
  id VARCHAR(64) PRIMARY KEY,
  event_key VARCHAR(128) NOT NULL UNIQUE,
  user_id VARCHAR(64) NOT NULL,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(190) NOT NULL,
  message VARCHAR(1000) NOT NULL,
  product_id VARCHAR(64) NULL,
  product_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wearable_notifications_user_created (user_id, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS wearable_notification_deliveries (
  notification_id VARCHAR(64) NOT NULL,
  device_id VARCHAR(64) NOT NULL,
  delivered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id, device_id),
  FOREIGN KEY (notification_id) REFERENCES wearable_notifications(id) ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY (device_id) REFERENCES wearable_devices(device_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS reportes (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  equipo VARCHAR(190) NOT NULL,
  descripcion TEXT NOT NULL,
  prioridad ENUM('Baja', 'Media', 'Alta') NOT NULL DEFAULT 'Media',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_reportes_user_created (user_id, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(64) PRIMARY KEY,
  product_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  title VARCHAR(190) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  method VARCHAR(80) NOT NULL,
  order_type ENUM('retail', 'wholesale') NOT NULL DEFAULT 'retail',
  date DATETIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_orders_user_date (user_id, date),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS cart_items (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  product_id VARCHAR(64) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  reserved BOOLEAN NOT NULL DEFAULT FALSE,
  reservation_order_id VARCHAR(64) NULL,
  source ENUM('web', 'wearable') NOT NULL DEFAULT 'web',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_product (user_id, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT IGNORE INTO products (id, title, description, category, price, vendor_price, stock, badge, image)
VALUES
  ('prod-001', 'Mazapán Clásico', 'Mazapán tradicional con sabor a almendra y miel.', 'Clásicos', 3.50, 1.65, 98, 'Top', 'https://images.unsplash.com/photo-1517678032254-fa7be35a5d2c?auto=format&fit=crop&w=1200&q=80'),
  ('prod-002', 'Mazapán Premium', 'Mazapán relleno de frutos secos y cobertura de chocolate.', 'Premium', 5.90, 2.90, 56, 'Premium', 'https://images.unsplash.com/photo-1511689981-6500f673a0f7?auto=format&fit=crop&w=1200&q=80'),
  ('prod-003', 'Mazapán Especial', 'Mazapán gourmet con relleno cítrico de naranja y especias.', 'Especiales', 6.20, 3.20, 34, 'Nuevo', 'https://images.unsplash.com/photo-1587614382346-4ec4b4e281f8?auto=format&fit=crop&w=1200&q=80');
