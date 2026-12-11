# Vision evaluation

Run 2026-12-11T09:42:22.589Z · model gemini-3.5-flash-lite · 15 photos

Each photo was resized to a 768 px long edge, encoded at JPEG quality 70 and sent to a local Worker (`POST /v1/vision/identify`). Correct = the matched company contains the expected company, a coin match with the expected symbol for crypto, or `kind: commodity` for gold. Photos named `multi-*` hold several brands and are not counted.

| Photo | Expected | kind | company | ticker | match id | Correct? | ms |
| --- | --- | --- | --- | --- | --- | --- | ---: |
| apple-1.jpg | Apple | HTTP 502 · vision_provider_error | — | — | — | No | 4411 |
| apple-2.jpg | Apple | stock | Apple Inc. | AAPL | apple | Yes | 1513 |
| apple-3.jpg | Apple | HTTP 502 · vision_provider_error | — | — | — | No | 1684 |
| coca-cola-1.jpg | Coca-Cola | HTTP 502 · vision_provider_error | — | — | — | No | 3395 |
| coca-cola-2.jpg | Coca-Cola | stock | The Coca-Cola Company | KO | coca-cola | Yes | 4312 |
| coca-cola-3.jpg | Coca-Cola | stock | The Coca-Cola Company | KO | coca-cola | Yes | 1498 |
| coca-cola-4.jpg | Coca-Cola | HTTP 502 · vision_provider_error | — | — | — | No | 2608 |
| coca-cola-5.jpg | Coca-Cola | stock | The Coca-Cola Company | KO | coca-cola | Yes | 2415 |
| microsoft-1.jpg | Microsoft | stock | Microsoft Corporation | MSFT | microsoft | Yes | 3236 |
| microsoft-2.jpg | Microsoft | stock | Microsoft Corporation | MSFT | microsoft | Yes | 3504 |
| microsoft-3.jpg | Microsoft | stock | Microsoft Corporation | MSFT | microsoft | Yes | 3324 |
| tesla-1.jpg | Tesla | stock | Tesla Inc. | TSLA | tesla | Yes | 3011 |
| tesla-2.jpg | Tesla | HTTP 502 · vision_provider_error | — | — | — | No | 4948 |
| tesla-3.jpg | Tesla | stock | Tesla, Inc. | TSLA | tesla | Yes | 2854 |
| tesla-4.jpg | Tesla | stock | Tesla, Inc. | TSLA | tesla | Yes | 1690 |

**Single-brand accuracy:** 10/15 = 66.7%

**Accuracy among HTTP 200 responses:** 10/10 = 100%

**Median latency:** 3011 ms (all 15 requests, measured from this PC to the local Worker, including Gemini and CoinGecko calls)

The corpus used single-brand photographs of Apple, Coca-Cola, Microsoft and Tesla sourced from Wikimedia Commons and Unsplash. The source manifest is `VISION_EVAL_SOURCES.txt` alongside the local photos.

| Round | UTC | Photos | Correct | Failed provider requests | Median |
| --- | --- | ---: | ---: | ---: | ---: |
| Initial | 2026-12-11 09:16:10 | 12 | 11 (91.7%) | 1 HTTP 504 | 3,080 ms |
| Expanded corpus | 2026-12-11 09:38:52 | 15 | 11 (73.3%) | 4 HTTP 502 | 3,135 ms |
| Final | 2026-12-11 09:42:22 | 15 | 10 (66.7%) | 5 HTTP 502 | 3,011 ms |

Every HTTP 200 response matched its label in all three rounds. The expanded rounds missed the end-to-end threshold because the provider returned errors before identification. The recognition prompt and model stayed the same.
