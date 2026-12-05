Prompt 1(Task 6 – Booking Lookup Performance Benchmark)
What I asked: Asked the AI coding tool to implement `scripts/benchmark-lookup.js` to compare the performance of `Array.find()` and `Map.get()` using 100,000 sample bookings and 500 lookup operations.

What came back: The AI generated a benchmark using the same booking records in an Array and a Map, with unique references created using `randomUUID()` and execution times measured using `performance` from `node:perf_hooks`.

What was wrong (or "nothing"): Reviewed the sample data generation, lookup targets, timing logic and result validation. No issues were found, so no corrections were necessary.

**Verification:** Ran the benchmark command and confirmed that both lookup methods returned the expected records. The results demonstrated the difference between O(n) array searching and expected O(1) Map lookup. PowerShell blocked the `npm` wrapper due to its execution policy, so the equivalent `npm.cmd run benchmark` command was used successfully.
