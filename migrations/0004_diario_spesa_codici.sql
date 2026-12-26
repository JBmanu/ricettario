-- DIARIO: ogni volta che cucini una ricetta. Data e voto stanno solo qui.
-- Una ricetta è "fatta" se ha almeno una riga, altrimenti è "da provare": non c'è un campo a parte da tenere allineato.
CREATE TABLE cooks (
  id         TEXT PRIMARY KEY,
  recipe_id  TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  cooked_on  TEXT,            -- AAAA-MM-GG, NULL se non te la ricordi
  rating     INTEGER CHECK (rating BETWEEN 1 AND 5),
  note       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_cooks_recipe ON cooks(recipe_id);
INSERT INTO cooks (id, recipe_id, cooked_on, rating, created_at)
  SELECT lower(hex(randomblob(6))), id, cooked_on, rating, created_at FROM recipes WHERE status = 'done';
ALTER TABLE recipes DROP COLUMN status;
ALTER TABLE recipes DROP COLUMN cooked_on;
ALTER TABLE recipes DROP COLUMN rating;

-- Le "parti" diventano le persone per cui sono le dosi.
ALTER TABLE recipes RENAME COLUMN parts TO people;

-- Ingredienti trovati con codice a barre o ricerca online.
ALTER TABLE foods ADD COLUMN barcode TEXT;
ALTER TABLE foods ADD COLUMN source TEXT;
CREATE UNIQUE INDEX idx_foods_barcode ON foods(barcode);

-- SPESA: si salvano solo le ricette scelte e quanto farne; le quantità si calcolano dagli ingredienti.
CREATE TABLE shopping_recipes (
  recipe_id TEXT PRIMARY KEY REFERENCES recipes(id) ON DELETE CASCADE,
  factor    REAL NOT NULL CHECK (factor > 0)   -- 1 = le dosi della ricetta
);
CREATE TABLE shopping_checks (
  food_id TEXT PRIMARY KEY REFERENCES foods(id) ON DELETE CASCADE,
  grams   REAL NOT NULL                        -- quanto ne hai preso: se poi ne serve di più torna da comprare
);
CREATE TABLE shopping_extras (
  id      TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0
);
