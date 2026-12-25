-- name_key è il nome senza accenti e maiuscole (norm() in public/js/domain.js): impedisce i doppioni.
-- Un PIATTO (es. Tiramisù) raccoglie una o più RICETTE, cioè le sue varianti (Classica, Fit...).
CREATE TABLE dishes (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  name_key   TEXT NOT NULL UNIQUE,
  category   TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE recipes (
  id         TEXT PRIMARY KEY,
  dish_id    TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  variant    TEXT NOT NULL,
  status     TEXT NOT NULL CHECK (status IN ('done','todo')),
  cooked_on  TEXT,            -- data in cui è stata fatta (AAAA-MM-GG)
  parts      INTEGER,         -- in quante parti si divide di solito
  final_g    REAL,            -- peso dopo la cottura; se manca si usa la somma degli ingredienti
  steps      TEXT NOT NULL DEFAULT '',
  notes      TEXT NOT NULL DEFAULT '',
  url        TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_recipes_dish ON recipes(dish_id);

-- Valori per 100 g in JSON: le chiavi sono in public/js/config.js (NUTRIENTS),
-- così aggiungere un nutriente non richiede di cambiare il database.
CREATE TABLE foods (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  piece_g  REAL,
  per100   TEXT NOT NULL
);

CREATE TABLE recipe_ingredients (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  food_id   TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT,
  grams     REAL NOT NULL,
  PRIMARY KEY (recipe_id, position)
);
CREATE INDEX idx_ingredients_food ON recipe_ingredients(food_id);

CREATE TABLE tags (
  id       TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(6)))),
  kind     TEXT NOT NULL,
  name     TEXT NOT NULL,
  name_key TEXT NOT NULL,
  UNIQUE (kind, name_key)
);

CREATE TABLE recipe_tags (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  tag_id    TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (recipe_id, tag_id)
);
CREATE INDEX idx_recipe_tags_tag ON recipe_tags(tag_id);

-- Foto già rimpicciolite dal telefono, in base64 (JPEG).
CREATE TABLE photos (
  recipe_id TEXT PRIMARY KEY REFERENCES recipes(id) ON DELETE CASCADE,
  version   TEXT NOT NULL,
  full      TEXT NOT NULL,
  thumb     TEXT NOT NULL
);

-- Nomi senza accenti: qui basta lower().
WITH t(kind, name) AS (VALUES
  ('dieta','Fit'),('dieta','Proteica'),('dieta','Vegetariana'),('dieta','Vegana'),
  ('dieta','Senza glutine'),('dieta','Senza lattosio'),
  ('come','Veloce'),('come','Senza forno'),('come','Friggitrice ad aria'),
  ('come','Da preparare prima'),('come','Economica'),
  ('occasione','Con ospiti'),('occasione','Feste'),('occasione','Estiva'),('occasione','Invernale'),
  ('fonte','Mia'),('fonte','Famiglia'),('fonte','Sito web'),('fonte','YouTube'),
  ('fonte','Instagram'),('fonte','TikTok'),('fonte','Libro'))
INSERT INTO tags (kind, name, name_key) SELECT kind, name, lower(name) FROM t;
