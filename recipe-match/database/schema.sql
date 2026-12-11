SET NAMES utf8mb4;

DROP TABLE IF EXISTS household_invites;
DROP TABLE IF EXISTS rate_limit_hits;
DROP TABLE IF EXISTS recipe_ingredients;
DROP TABLE IF EXISTS recipes;
DROP TABLE IF EXISTS ingredients;
DROP TABLE IF EXISTS household_settings;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS households;

CREATE TABLE households (
  id   INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  household_id  INT UNSIGNED NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  display_name  VARCHAR(100) NOT NULL,
  role          ENUM('owner', 'member') NOT NULL DEFAULT 'member',
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE household_settings (
  household_id           INT UNSIGNED NOT NULL PRIMARY KEY,
  min_match_percent      TINYINT UNSIGNED NOT NULL DEFAULT 50,
  scoring_strategy       VARCHAR(40) NOT NULL DEFAULT 'ratio',
  include_public_recipes BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  CHECK (min_match_percent BETWEEN 1 AND 100)
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE ingredients (
  id        INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(100) NOT NULL UNIQUE,
  is_staple BOOLEAN NOT NULL DEFAULT FALSE
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE recipes (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  household_id INT UNSIGNED NULL,
  name         VARCHAR(150) NOT NULL,
  category     VARCHAR(60) NULL,
  instructions TEXT NULL,
  image_url    VARCHAR(500) NULL,
  source_url   VARCHAR(500) NULL,
  INDEX idx_recipes_household (household_id),
  INDEX idx_recipes_category (category),
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE recipe_ingredients (
  recipe_id     INT UNSIGNED NOT NULL,
  ingredient_id INT UNSIGNED NOT NULL,
  measure       VARCHAR(200) NULL,
  PRIMARY KEY (recipe_id, ingredient_id),
  INDEX idx_recipe_ingredients_ingredient (ingredient_id, recipe_id),
  FOREIGN KEY (recipe_id)     REFERENCES recipes(id)     ON DELETE CASCADE,
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
