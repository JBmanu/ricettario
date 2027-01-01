-- Il procedimento diventa un elenco di passaggi. Ognuno può avere metodo (un tag del gruppo "cottura"), gradi e minuti.
CREATE TABLE recipe_steps (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  text      TEXT NOT NULL,
  method_id TEXT REFERENCES tags(id) ON DELETE SET NULL,
  temp      REAL,   -- °C
  minutes   REAL,
  PRIMARY KEY (recipe_id, position)
);
CREATE INDEX idx_steps_method ON recipe_steps(method_id);

-- I testi già scritti avevano un passaggio per riga.
WITH RECURSIVE lines(recipe_id, n, line, rest) AS (
  SELECT id, -1, '', replace(steps, char(13), '') || char(10) FROM recipes WHERE trim(steps) <> ''
  UNION ALL
  SELECT recipe_id, n + 1, substr(rest, 1, instr(rest, char(10)) - 1), substr(rest, instr(rest, char(10)) + 1) FROM lines WHERE rest <> ''
)
INSERT INTO recipe_steps (recipe_id, position, text)
  SELECT recipe_id, row_number() OVER (PARTITION BY recipe_id ORDER BY n) - 1, trim(line) FROM lines WHERE n >= 0 AND trim(line) <> '';
ALTER TABLE recipes DROP COLUMN steps;

-- Nomi senza accenti: qui basta lower().
WITH t(name) AS (VALUES ('Forno'),('Padella'),('Bollitura'),('Fuoco lento'),('Vapore'),('Griglia'),('Frittura'),('Friggitrice ad aria'),
  ('Microonde'),('Pentola a pressione'),('Bagnomaria'),('Riposo'),('Lievitazione'),('Frigorifero'))
INSERT INTO tags (kind, name, name_key) SELECT 'cottura', name, lower(name) FROM t;

-- "Friggitrice ad aria" era un tag generico: passa al passaggio che la nomina. Dove nessun passaggio la nomina resta il vecchio tag.
UPDATE recipe_steps SET method_id = (SELECT id FROM tags WHERE kind = 'cottura' AND name_key = 'friggitrice ad aria')
  WHERE lower(text) LIKE '%friggitrice%' AND recipe_id IN (SELECT rt.recipe_id FROM recipe_tags rt JOIN tags t ON t.id = rt.tag_id WHERE t.kind = 'come' AND t.name_key = 'friggitrice ad aria');
DELETE FROM recipe_tags WHERE tag_id IN (SELECT id FROM tags WHERE kind = 'come' AND name_key = 'friggitrice ad aria')
  AND recipe_id IN (SELECT recipe_id FROM recipe_steps WHERE method_id IS NOT NULL);
DELETE FROM tags WHERE kind = 'come' AND name_key = 'friggitrice ad aria' AND id NOT IN (SELECT tag_id FROM recipe_tags);
