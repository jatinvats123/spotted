# Vision evaluation

Run 2026-12-11T09:16:10.404Z · model gemini-3.5-flash-lite · 12 photos

Each photo was resized to a 768 px long edge at JPEG quality 70 (as the app does) and sent to a local Worker (`POST /v1/vision/identify`). Correct = the matched company contains the expected company, a coin match with the expected symbol for crypto, or `kind: commodity` for gold. Photos named `multi-*` hold several brands and are not counted.

| Photo | Expected | kind | company | ticker | match id | Correct? | ms |
| --- | --- | --- | --- | --- | --- | --- | ---: |
| apple-1.jpg | Apple | HTTP 504 | — | — | — | No | 20301 |
| apple-2.jpg | Apple | stock | Apple Inc. | AAPL | apple | Yes | 4246 |
| apple-3.jpg | Apple | stock | Apple Inc. | AAPL | apple | Yes | 1892 |
| coca-cola-1.jpg | Coca-Cola | stock | The Coca-Cola Company | KO | coca-cola | Yes | 2798 |
| coca-cola-2.jpg | Coca-Cola | stock | The Coca-Cola Company | KO | coca-cola | Yes | 3248 |
| coca-cola-3.jpg | Coca-Cola | stock | The Coca-Cola Company | KO | coca-cola | Yes | 5102 |
| coca-cola-4.jpg | Coca-Cola | stock | The Coca-Cola Company | KO | coca-cola | Yes | 3221 |
| coca-cola-5.jpg | Coca-Cola | stock | The Coca-Cola Company | KO | coca-cola | Yes | 2938 |
| tesla-1.jpg | Tesla | stock | Tesla, Inc. | TSLA | tesla | Yes | 5711 |
| tesla-2.jpg | Tesla | stock | Tesla, Inc. | TSLA | tesla | Yes | 2921 |
| tesla-3.jpg | Tesla | stock | Tesla, Inc. | TSLA | tesla | Yes | 2256 |
| tesla-4.jpg | Tesla | stock | Tesla, Inc. | TSLA | tesla | Yes | 2807 |

**Single-brand accuracy:** 11/12 = 91.7%

**Median latency:** 3080 ms (all 12 requests, measured from this PC to the local Worker, including Gemini and CoinGecko calls)

The corpus used single-brand photographs of Apple, Coca-Cola and Tesla from Wikimedia Commons and Unsplash. The source manifest is saved as `VISION_EVAL_SOURCES.txt` alongside the local photos. The HTTP 504 counted as an incorrect result. The other 11 requests returned the expected match.
