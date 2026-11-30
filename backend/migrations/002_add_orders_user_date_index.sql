USE mazapin;

SET @orders_user_date_index_exists = (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'orders'
    AND index_name = 'idx_orders_user_date'
);
SET @orders_user_date_index_migration = IF(
  @orders_user_date_index_exists = 0,
  'ALTER TABLE orders ADD INDEX idx_orders_user_date (user_id, date)',
  'SELECT 1'
);
PREPARE orders_user_date_index_statement FROM @orders_user_date_index_migration;
EXECUTE orders_user_date_index_statement;
DEALLOCATE PREPARE orders_user_date_index_statement;
