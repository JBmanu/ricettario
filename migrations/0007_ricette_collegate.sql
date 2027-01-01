-- Una parte può essere un'altra ricetta, collegata: ingredienti e passaggi restano scritti solo lì.
-- grams = quanta se ne usa (peso della ricetta finita); NULL = tutta.
-- Il vincolo impedisce di eliminare una ricetta ancora collegata: prima l'app la trasforma in copia dove serve.
ALTER TABLE recipe_parts ADD COLUMN source_id TEXT REFERENCES recipes(id);
ALTER TABLE recipe_parts ADD COLUMN grams REAL;
CREATE INDEX idx_parts_source ON recipe_parts(source_id);
