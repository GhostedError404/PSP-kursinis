# Time Behaviour test results

- Date: 2026-12-10T20:46:41.511Z
- API: http://127.0.0.1:8080 (HTTP → Express → MySQL; with Docker also through nginx)
- Machine: 12th Gen Intel(R) Core(TM) i5-12450H, 12 cores, 8 GB RAM, win32
- Input: 5 ingredients (Bench ingredient 001, Bench ingredient 002, Bench ingredient 003, Bench ingredient 004, Bench ingredient 005) – the most common ones, i.e. the worst case
- Measurements: 3 warm-up + 30 measured requests per size; time is measured on the client from request to the full JSON response

## Success criterion (from stage I)

With 10,000 recipes and 5 ingredients, results are returned **within 2 s**, without errors. Judged by p95 and by how many measurements finished within 2 s.

## Results

| Recipes in household | Recipes shown | p50, ms | p95, ms | max, ms | ≤ 2 s |
|---|---|---|---|---|---|
| 1000 | 24 | 51 | 69 | 70 | 30/30 |
| 5000 | 99 | 104 | 146 | 199 | 30/30 |
| 10000 | 172 | 185 | 276 | 302 | 30/30 |

**Conclusion: target met – p95 = 276 ms ≤ 2000 ms.**
