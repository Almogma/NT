# Performance

Phone-size browser. Slow means a processor four times slower, 1.6 Mbps and 150 ms delay. The machine was shared with other tests, so differences under a second mean little.

## Pages, 346 suppliers

| Page | KB / requests | Heading, fast | Heading, slow | After, fast | After, slow |
|---|---|---|---|---|---|
| Home, Naruto | 1,538 / 87 | 0.6 s | 6.8 s | no clear change | about 6.7 s |
| Reliable | 1,294 / 62 | 0.3 s | 5.7 s | not measured again | not measured again |
| Hunter | 1,335 / 62 | 0.4 to 0.9 s | 6.1 to 6.6 s | 0.4 to 0.5 s | 6.0 to 6.4 s |
| Stores | 1,327 / 74 | 0.7 to 1.2 s | 7.9 to 8.9 s | 0.6 s | 6.5 to 7.5 s |
| Home, One Piece | 1,456 / 77 | 0.4 s | 6.6 s | not measured again | not measured again |

| Screen | Elements before | After | Height before | After |
|---|---|---|---|---|
| Stores | 59,262 | 4,142 | same | same |
| Ended opportunities | 25,508 | 2,148 | 132,910 px | 8,330 px |
| Product NT-01 English | 14,565 | 2,858 | 84,803 px | 17,872 px |
| Run history | 8,895 | 959 | 67,459 px | 4,965 px |
| Prices | 8,686 | 1,007 | same | same |

Time blocked by typing three letters: stores 765 to 104 ms (slow phone 4,442 to 480), hunter 525 to 0 (1,849 to 165).

## With more suppliers

Synthetic copies, never published. **Measured before the corrections and not repeated**; the elements drawn no longer grow with the number of shops, the download still does.

| Suppliers | Data, compressed | Home, slow | Stores, fast / slow | First key, fast / slow |
|---|---|---|---|---|
| 346 | 366 KB | 6.8 s | 0.7 / 8.9 s | 0.22 / 1.0 s |
| 500 | 532 KB | 7.8 s | 0.9 / 9.7 s | 0.29 / 1.4 s |
| 1,000 | 1.06 MB | 11.0 s | 1.4 / 14.9 s | 0.53 / 2.5 s |
| 5,000 | 5.3 MB | 38.8 s | 6.5 / 59.2 s | 3.1 s / not run |
| 10,000 | 10.6 MB | 82.4 s | 15.8 s / none in 90 s | not run |

| Backend, one pass without reading pages | Whole, CPU | Peak memory | Largest file |
|---|---|---|---|
| 346 suppliers, 272 offers | 0.7 s | 183 MB | 1.6 MB |
| 1,000 / 785 | 1.8 s | 254 MB | 4.6 MB |
| 5,000 / 3,926 | 15.3 s | 704 MB | 22.7 MB |
| 10,000 / 7,857 | 49.1 s | 1,235 MB | 45.4 MB |

**The first bottleneck is the phone, not the server.** The supplier data should be split into a list and details before 1,000 shops (UX-13). It was not done here, because search, scores and reports all read the full text, and such a rewrite is not safe beside this many corrections.

## Monitoring and alerts

- Whole pass: median 29.9 minutes. Short pass: 3.0.
- About 24 pages in a pass over 174 watches. Ten times the watches would mean each page is read ten times less often (an estimate).
- Alerts: 67 seconds on average from the event to Telegram's confirmation; 2,001 events at once were all sent in a copy.
- The corrections add about 24 KB for each game to the saved state.

## Not measured

- A real phone, Safari, Firefox, and the service worker's second visit.
- API and database under load: production has no API server, and the live databases were not opened.
- Many readers at once: the site is static files at GitHub.
