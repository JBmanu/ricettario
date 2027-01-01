-- PARTI di una ricetta (es. tiramisù: biscotto, crema, bagna). Ingredienti e passaggi dicono a quale appartengono.
-- Una ricetta non divisa non ha righe qui e usa sempre la parte 0.
CREATE TABLE recipe_parts (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  name      TEXT NOT NULL,
  PRIMARY KEY (recipe_id, position)
);
ALTER TABLE recipe_ingredients ADD COLUMN part INTEGER NOT NULL DEFAULT 0;
ALTER TABLE recipe_steps ADD COLUMN part INTEGER NOT NULL DEFAULT 0;
