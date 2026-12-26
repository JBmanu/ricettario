-- Ricette di prova SOLO per il database locale (npm run db:demo:local).
INSERT INTO dishes (id,name,name_key,category) VALUES ('d-tira','Tiramisù','tiramisu','dolci'),('d-carb','Carbonara','carbonara','primi'),('d-pesto','Pesto','pesto','salse');
INSERT INTO recipes (id,dish_id,variant,people,steps,notes,url) VALUES
 ('r-tira1','d-tira','Classica',8,'Monta i tuorli con lo zucchero finché sono chiari.
Unisci il mascarpone, poi gli albumi montati a neve.
Alterna savoiardi bagnati nel caffè e crema.
Riposo in frigo 6 ore, poi cacao.','Meglio il giorno dopo.',''),
 ('r-tira2','d-tira','Fit',6,'Frulla yogurt, ricotta ed eritritolo.
Componi gli strati e lascia riposare 4 ore.','',''),
 ('r-carb','d-carb','Classica',2,'','',''),
 ('r-pesto','d-pesto','Classica',NULL,'','','https://example.com/pesto');
WITH v(r,p,n,g) AS (VALUES
 ('r-tira1',0,'Mascarpone',500),
 ('r-tira1',1,'Savoiardi',300),
 ('r-tira1',2,'Uova intere',220),
 ('r-tira1',3,'Zucchero',100),
 ('r-tira1',4,'Caffè espresso (bevanda)',300),
 ('r-tira1',5,'Cacao amaro in polvere',10),
 ('r-tira2',0,'Yogurt greco 0%',400),
 ('r-tira2',1,'Ricotta vaccina',250),
 ('r-tira2',2,'Savoiardi',120),
 ('r-tira2',3,'Eritritolo',40),
 ('r-tira2',4,'Caffè espresso (bevanda)',200),
 ('r-tira2',5,'Cacao amaro in polvere',10),
 ('r-carb',0,'Pasta di semola (cruda)',180),
 ('r-carb',1,'Guanciale',80),
 ('r-carb',2,'Tuorlo',72),
 ('r-carb',3,'Pecorino Romano',50))
INSERT INTO recipe_ingredients (recipe_id,position,food_id,grams) SELECT r,p,f.id,g FROM v JOIN foods f ON f.name=n;
WITH v(r,n) AS (VALUES
 ('r-tira2','Fit'),
 ('r-tira2','Vegetariana'),
 ('r-tira1','Famiglia'),
 ('r-tira1','Senza forno'),
 ('r-carb','Veloce'))
INSERT INTO recipe_tags (recipe_id,tag_id) SELECT r,t.id FROM v JOIN tags t ON t.name=n;
INSERT INTO cooks (id,recipe_id,cooked_on,rating,note) VALUES ('c-1','r-tira1','2026-12-20',4,''),('c-2','r-tira2','2026-12-22',NULL,''),('c-3','r-carb','2026-12-10',NULL,'');
