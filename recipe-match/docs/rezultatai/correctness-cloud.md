# Correctness test results

- Date: 2026-12-10T21:03:14.532Z
- Mode: running system https://app-production-753a60b5.up.railway.app (MySQL)
- Node.js: v20.20.2
- Cases file: `backend/test/correctness/cases.json` (expected results calculated by hand)

## Success criterion (from stage I)

1. For the recipe "Chicken, Rice, Onion, Carrots" with the input "Chicken, Rice, Onion" the system calculates **75 %** and ranks it above recipes with lower scores (case K01).
2. In **all** prepared cases the system's result (recipes, percentages, order, warning) matches the hand calculation.

## Result

**17 / 17 cases matched (100.0 %).** K01: 75 %, ranked first ✅.

**Conclusion: target met.**

| ID | Case | Settings | Input | Expected | Actual | |
|---|---|---|---|---|---|---|
| K01 | Stage I quality scenario: 3 of 4 = 75 %, ranked above lower scores | ratio, 50 %, public catalogue: off | `Chicken`, `Rice`, `Onion` | Chicken Stew 75 %, Chicken Salad 50 %, Chicken Pilaf 50 % | Chicken Stew 75 %, Chicken Salad 50 %, Chicken Pilaf 50 % | ✅ |
| K02 | Stage I normal case: Mac and Cheese not shown | ratio, 50 %, public catalogue: off | `Chicken`, `Rice`, `Carrots` | Chicken Stew 75 %, Chicken Salad 50 %, Chicken Pilaf 50 % | Chicken Stew 75 %, Chicken Salad 50 %, Chicken Pilaf 50 % | ✅ |
| K03 | Equal score and missing count – ordered by name | ratio, 50 %, public catalogue: off | `Chicken`, `Rice` | Chicken Salad 50 %, Chicken Stew 50 % | Chicken Salad 50 %, Chicken Stew 50 % | ✅ |
| K04 | Stage I input example "chicken, potatoes, carrots" | ratio, 50 %, public catalogue: off | `Chicken`, `Potatoes`, `Carrots` | Roast Chicken 60 %, Beef Stew 50 %, Cabbage Stew 50 %, Chicken Stew 50 % | Roast Chicken 60 %, Beef Stew 50 %, Cabbage Stew 50 %, Chicken Stew 50 % | ✅ |
| K05 | Same as K04, strategy ignore_staples | ignore_staples, 50 %, public catalogue: off | `Chicken`, `Potatoes`, `Carrots` | Roast Chicken 100 %, Beef Stew 50 %, Cabbage Stew 50 %, Chicken Stew 50 % | Roast Chicken 100 %, Beef Stew 50 %, Cabbage Stew 50 %, Chicken Stew 50 % | ✅ |
| K06 | Thin Pancakes, ratio | ratio, 50 %, public catalogue: off | `Flour`, `Milk`, `Eggs` | Thin Pancakes 60 %, Cheese Omelette 50 % | Thin Pancakes 60 %, Cheese Omelette 50 % | ✅ |
| K07 | Thin Pancakes, ignore_staples | ignore_staples, 50 %, public catalogue: off | `Flour`, `Milk`, `Eggs` | Thin Pancakes 100 %, Cheese Omelette 66 % | Thin Pancakes 100 %, Cheese Omelette 66 % | ✅ |
| K08 | Threshold 60 % includes exactly 60 % | ratio, 60 %, public catalogue: off | `Flour`, `Milk`, `Eggs` | Thin Pancakes 60 % | Thin Pancakes 60 % | ✅ |
| K09 | Threshold 61 % – nothing shown | ratio, 61 %, public catalogue: off | `Flour`, `Milk`, `Eggs` | (empty) | (empty) | ✅ |
| K10 | Threshold 66 %: 2/3 (66.67 %) included | ignore_staples, 66 %, public catalogue: off | `Flour`, `Milk`, `Eggs` | Thin Pancakes 100 %, Cheese Omelette 66 % | Thin Pancakes 100 %, Cheese Omelette 66 % | ✅ |
| K11 | Threshold 67 %: 2/3 (66.67 %) excluded | ignore_staples, 67 %, public catalogue: off | `Flour`, `Milk`, `Eggs` | Thin Pancakes 100 % | Thin Pancakes 100 % | ✅ |
| K12 | Case, whitespace and duplicates do not matter | ratio, 50 %, public catalogue: off | `  pasta `, `CHEESE`, `Cheese` | Mac and Cheese 100 % | Mac and Cheese 100 % | ✅ |
| K13 | An ingredient that is not in the catalogue | ratio, 50 %, public catalogue: off | `Pineapple` | (empty) | (empty) | ✅ |
| K14 | Many recipes: ordering by score, missing count and name | ratio, 50 %, public catalogue: off | `Potatoes`, `Beef`, `Onion`, `Sour Cream`, `Carrots`, `Tomatoes`, `Garlic` | Beef Stew 100 %, Tomato Soup 100 %, Potato Dumplings 80 %, Cabbage Stew 75 %, Stuffed Peppers 60 %, Chicken Stew 50 %, Chicken Pilaf 50 % | Beef Stew 100 %, Tomato Soup 100 %, Potato Dumplings 80 %, Cabbage Stew 75 %, Stuffed Peppers 60 %, Chicken Stew 50 %, Chicken Pilaf 50 % | ✅ |
| K15 | Same as K14, ignore_staples | ignore_staples, 50 %, public catalogue: off | `Potatoes`, `Beef`, `Onion`, `Sour Cream`, `Carrots`, `Tomatoes`, `Garlic` | Beef Stew 100 %, Potato Dumplings 100 %, Tomato Soup 100 %, Cabbage Stew 75 %, Roast Chicken 66 %, Chicken Pilaf 60 %, Stuffed Peppers 60 %, Chicken Stew 50 % | Beef Stew 100 %, Potato Dumplings 100 %, Tomato Soup 100 %, Cabbage Stew 75 %, Roast Chicken 66 %, Chicken Pilaf 60 %, Stuffed Peppers 60 %, Chicken Stew 50 % | ✅ |
| K16 | Stage I error scenario: empty list | ratio, 50 %, public catalogue: off | (empty) | HTTP 400 | HTTP 400 | ✅ |
| K17 | Whitespace only counts as an empty list | ratio, 50 %, public catalogue: off | `   `, `` | HTTP 400 | HTTP 400 | ✅ |
