SET NAMES utf8mb4;

INSERT INTO households (id, name) VALUES
  (1, 'Petraitis family'),
  (2, 'Kazlauskas family');

INSERT INTO users (household_id, email, password_hash, display_name, role) VALUES
  (1, 'jonas@petraiciai.test', '$2a$10$HtgfvQQrY9/LOZyT22yP6eEz7YQXuPTcxVNIWpBamonUOE/77Wpde', 'Jonas Petraitis', 'owner'),
  (1, 'ona@petraiciai.test',   '$2a$10$HtgfvQQrY9/LOZyT22yP6eEz7YQXuPTcxVNIWpBamonUOE/77Wpde', 'Ona Petraitienė', 'member'),
  (2, 'rasa@kazlauskai.test',  '$2a$10$HtgfvQQrY9/LOZyT22yP6eEz7YQXuPTcxVNIWpBamonUOE/77Wpde', 'Rasa Kazlauskienė', 'owner'),
  (2, 'tomas@kazlauskai.test', '$2a$10$HtgfvQQrY9/LOZyT22yP6eEz7YQXuPTcxVNIWpBamonUOE/77Wpde', 'Tomas Kazlauskas', 'member');

INSERT INTO household_settings (household_id, min_match_percent, scoring_strategy) VALUES
  (1, 50, 'ratio'),
  (2, 50, 'ratio');

INSERT IGNORE INTO ingredients (name, is_staple) VALUES
  ('Chicken', FALSE), ('Rice', FALSE), ('Carrots', FALSE), ('Onion', FALSE),
  ('Potatoes', FALSE), ('Cucumber', FALSE), ('Bell Pepper', FALSE), ('Pasta', FALSE),
  ('Cheese', FALSE), ('Eggs', FALSE), ('Milk', FALSE), ('Flour', FALSE),
  ('Tomatoes', FALSE), ('Garlic', FALSE), ('Beef', FALSE), ('Cabbage', FALSE),
  ('Sour Cream', FALSE), ('Butter', FALSE), ('Beetroot', FALSE), ('Kefir', FALSE),
  ('Dill', FALSE),
  ('Oil', TRUE), ('Salt', TRUE);

CREATE TABLE seed_items (
  household_id    INT UNSIGNED NULL,
  recipe_name     VARCHAR(150) NOT NULL,
  ingredient_name VARCHAR(100) NOT NULL
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

INSERT INTO seed_items (household_id, recipe_name, ingredient_name) VALUES
  (NULL, 'Chicken Stew', 'Chicken'), (NULL, 'Chicken Stew', 'Rice'),
  (NULL, 'Chicken Stew', 'Carrots'), (NULL, 'Chicken Stew', 'Onion'),

  (NULL, 'Chicken Salad', 'Chicken'),  (NULL, 'Chicken Salad', 'Rice'),
  (NULL, 'Chicken Salad', 'Cucumber'), (NULL, 'Chicken Salad', 'Bell Pepper'),

  (NULL, 'Roast Chicken', 'Chicken'), (NULL, 'Roast Chicken', 'Potatoes'),
  (NULL, 'Roast Chicken', 'Carrots'), (NULL, 'Roast Chicken', 'Oil'),
  (NULL, 'Roast Chicken', 'Salt'),

  (NULL, 'Chicken Pilaf', 'Chicken'), (NULL, 'Chicken Pilaf', 'Rice'),
  (NULL, 'Chicken Pilaf', 'Carrots'), (NULL, 'Chicken Pilaf', 'Onion'),
  (NULL, 'Chicken Pilaf', 'Garlic'),  (NULL, 'Chicken Pilaf', 'Oil'),

  (NULL, 'Mac and Cheese', 'Pasta'), (NULL, 'Mac and Cheese', 'Cheese'),

  (NULL, 'Stuffed Peppers', 'Bell Pepper'), (NULL, 'Stuffed Peppers', 'Rice'),
  (NULL, 'Stuffed Peppers', 'Beef'),        (NULL, 'Stuffed Peppers', 'Onion'),
  (NULL, 'Stuffed Peppers', 'Tomatoes'),

  (NULL, 'Thin Pancakes', 'Flour'), (NULL, 'Thin Pancakes', 'Milk'), (NULL, 'Thin Pancakes', 'Eggs'),
  (NULL, 'Thin Pancakes', 'Oil'),   (NULL, 'Thin Pancakes', 'Salt'),

  (NULL, 'Cheese Omelette', 'Eggs'),   (NULL, 'Cheese Omelette', 'Milk'),
  (NULL, 'Cheese Omelette', 'Cheese'), (NULL, 'Cheese Omelette', 'Salt'),

  (NULL, 'Mashed Potatoes', 'Potatoes'), (NULL, 'Mashed Potatoes', 'Milk'),
  (NULL, 'Mashed Potatoes', 'Butter'),   (NULL, 'Mashed Potatoes', 'Salt'),

  (NULL, 'Beef Stew', 'Beef'),    (NULL, 'Beef Stew', 'Potatoes'),
  (NULL, 'Beef Stew', 'Carrots'), (NULL, 'Beef Stew', 'Onion'),

  (NULL, 'Tomato Soup', 'Tomatoes'), (NULL, 'Tomato Soup', 'Onion'),
  (NULL, 'Tomato Soup', 'Garlic'),   (NULL, 'Tomato Soup', 'Sour Cream'),

  (NULL, 'Cabbage Stew', 'Cabbage'), (NULL, 'Cabbage Stew', 'Carrots'),
  (NULL, 'Cabbage Stew', 'Onion'),   (NULL, 'Cabbage Stew', 'Potatoes'),

  (1, 'Potato Dumplings', 'Potatoes'),   (1, 'Potato Dumplings', 'Beef'), (1, 'Potato Dumplings', 'Onion'),
  (1, 'Potato Dumplings', 'Sour Cream'), (1, 'Potato Dumplings', 'Salt'),

  (2, 'Cold Beetroot Soup', 'Beetroot'), (2, 'Cold Beetroot Soup', 'Kefir'),
  (2, 'Cold Beetroot Soup', 'Cucumber'), (2, 'Cold Beetroot Soup', 'Eggs'),
  (2, 'Cold Beetroot Soup', 'Dill');

INSERT INTO recipes (household_id, name)
SELECT DISTINCT h.id, s.recipe_name
  FROM seed_items s
  JOIN households h ON s.household_id IS NULL OR s.household_id = h.id
 ORDER BY h.id, s.recipe_name;

INSERT INTO recipe_ingredients (recipe_id, ingredient_id)
SELECT r.id, i.id
  FROM seed_items s
  JOIN recipes r     ON r.name = s.recipe_name
                    AND r.household_id IS NOT NULL
                    AND (s.household_id IS NULL OR s.household_id = r.household_id)
  JOIN ingredients i ON i.name = s.ingredient_name;

DROP TABLE seed_items;

CREATE TABLE seed_details (
  recipe_name  VARCHAR(150) NOT NULL,
  category     VARCHAR(60) NOT NULL,
  instructions TEXT NOT NULL
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

INSERT INTO seed_details (recipe_name, category, instructions) VALUES
  ('Chicken Stew', 'Chicken', 'Cut the chicken into pieces and brown it in a pot. Add the chopped onion and carrots and fry for 5 minutes. Add the washed rice, pour in twice as much water and simmer, covered, for about 20 minutes until the rice is soft.'),
  ('Chicken Salad', 'Chicken', 'Cook the rice and let it cool. Boil or fry the chicken and cut it into cubes. Chop the cucumber and bell pepper, mix everything together and season to taste.'),
  ('Roast Chicken', 'Chicken', 'Cut the potatoes and carrots into large chunks and toss them with oil and salt. Place the salted chicken on top. Roast at 200 °C for 45–50 minutes until the chicken is golden.'),
  ('Chicken Pilaf', 'Chicken', 'Brown the chicken pieces in oil, then add the onion and grated carrots. Add a whole head of garlic, add the rice and pour in water to 1 cm above the rice. Simmer on low heat without stirring for 30 minutes.'),
  ('Mac and Cheese', 'Pasta', 'Cook the pasta in salted water. Drain, then mix the hot pasta with grated cheese until it melts.'),
  ('Stuffed Peppers', 'Beef', 'Cut the tops off the peppers and remove the seeds. Mix minced beef, half-cooked rice and chopped onion, and stuff the peppers. Place them in a pot, cover with crushed tomatoes and simmer for 40 minutes.'),
  ('Thin Pancakes', 'Breakfast', 'Whisk the eggs with a pinch of salt, add the milk and gradually whisk in the flour until smooth. Stir in a spoonful of oil. Fry thin pancakes in a hot pan on both sides.'),
  ('Cheese Omelette', 'Breakfast', 'Whisk the eggs with milk and salt. Pour into a hot pan and cook over medium heat. When the bottom has set, sprinkle with grated cheese, fold and cook for another minute.'),
  ('Mashed Potatoes', 'Side', 'Peel the potatoes and boil them in salted water. Drain and mash, add butter and gradually pour in warm milk until fluffy.'),
  ('Beef Stew', 'Beef', 'Cut the beef into cubes and brown it. Add the onion, cover with water and simmer for 1 hour. Add the potatoes and carrots and simmer for another 30 minutes.'),
  ('Tomato Soup', 'Starter', 'Fry the onion and garlic, add the chopped tomatoes and simmer for 15 minutes. Add water, cook for 10 more minutes and blend. Serve with a spoonful of sour cream.'),
  ('Cabbage Stew', 'Vegetarian', 'Cut the cabbage into strips. Fry the onion and carrots, then add the cabbage and sliced potatoes. Add a cup of water and simmer, covered, for 40 minutes.'),
  ('Potato Dumplings', 'Lithuanian', 'Grate part of the potatoes and squeeze out the liquid; boil and mash the rest, then mix with salt. Make a filling from the beef and onion. Shape the dumplings around the filling and boil them in salted water for 25 minutes. Serve with sour cream.'),
  ('Cold Beetroot Soup', 'Lithuanian', 'Boil the beetroot, let it cool and grate it. Chop the cucumber and dill. Pour cold kefir over everything and stir. Serve with a hard-boiled egg and hot potatoes.');

UPDATE recipes r JOIN seed_details d ON d.recipe_name = r.name
   SET r.category = d.category, r.instructions = d.instructions
 WHERE r.household_id IS NOT NULL;

DROP TABLE seed_details;
