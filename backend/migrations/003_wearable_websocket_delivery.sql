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
