SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS household_invites (
  code         CHAR(12) NOT NULL PRIMARY KEY,
  household_id INT UNSIGNED NOT NULL,
  created_by   INT UNSIGNED NOT NULL,
  expires_at   DATETIME NOT NULL,
  used_by      INT UNSIGNED NULL,
  used_at      DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_invites_household (household_id),
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (used_by) REFERENCES users(id) ON DELETE SET NULL
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limit_hits (
  bucket     VARCHAR(255) NOT NULL PRIMARY KEY,
  hits       INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX idx_rate_limit_expires (expires_at)
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
