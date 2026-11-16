USE recipes_match;

INSERT INTO ingredients (name) VALUES
  ('Vištiena'), ('Ryžiai'), ('Morka'), ('Svogūnas'), ('Bulvės'),
  ('Agurkas'), ('Paprika'), ('Makaronai'), ('Sūris'), ('Kiaušiniai'),
  ('Pienas'), ('Miltai'), ('Pomidorai'), ('Česnakas'), ('Aliejus'),
  ('Jautiena'), ('Kopūstai'), ('Grietinė');

INSERT INTO recipes (name) VALUES
  ('Vištienos troškinys'),
  ('Vištienos salotos'),
  ('Vištienos kepsnys'),
  ('Vištienos plovas'),
  ('Makaronai su sūriu'),
  ('Įdaryti paprikos'),
  ('Blynai'),
  ('Omletas su sūriu'),
  ('Bulvių košė'),
  ('Jautienos troškinys'),
  ('Pomidorų sriuba'),
  ('Kopūstų troškinys');

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Vištiena','Ryžiai','Morka','Svogūnas')
WHERE r.name = 'Vištienos troškinys';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Vištiena','Ryžiai','Agurkas','Paprika')
WHERE r.name = 'Vištienos salotos';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Vištiena','Bulvės','Morka')
WHERE r.name = 'Vištienos kepsnys';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Vištiena','Ryžiai','Morka','Svogūnas','Česnakas')
WHERE r.name = 'Vištienos plovas';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Makaronai','Sūris')
WHERE r.name = 'Makaronai su sūriu';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Paprika','Ryžiai','Jautiena','Svogūnas','Pomidorai')
WHERE r.name = 'Įdaryti paprikos';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Miltai','Pienas','Kiaušiniai')
WHERE r.name = 'Blynai';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Kiaušiniai','Pienas','Sūris')
WHERE r.name = 'Omletas su sūriu';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Bulvės','Pienas')
WHERE r.name = 'Bulvių košė';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Jautiena','Bulvės','Morka','Svogūnas')
WHERE r.name = 'Jautienos troškinys';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Pomidorai','Svogūnas','Česnakas','Grietinė')
WHERE r.name = 'Pomidorų sriuba';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id FROM recipes r JOIN ingredients i
  ON i.name IN ('Kopūstai','Morka','Svogūnas','Bulvės')
WHERE r.name = 'Kopūstų troškinys';
