-- Voto personale della ricetta, da 1 a 5 (significati in public/js/config.js, RATINGS). NULL = senza voto.
ALTER TABLE recipes ADD COLUMN rating INTEGER CHECK (rating BETWEEN 1 AND 5);
