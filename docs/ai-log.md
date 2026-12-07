AI log
Every time you give an AI tool a significant prompt, add an entry. Three lines each. "Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.
Build 1
<!-- Prompt 1: Build 2 prompt (docs/build-2.md)

    What I asked:
    What came back:
    What was wrong (or "nothing"): -->

Prompt 1(Task 3 – FIFO Linked-List Queue): Asked GitHub Copilot to implement src/domain/waitlistQueue.js as a FIFO queue using a linked list and private class fields. The implementation was required to provide O(1) enqueue, dequeue, peek and size operations without using Array.shift().

What Came back: Copilot generated the Queue class and its linked-list implementation.

What was wrong (or "nothing"): Reviewed the implementation, particularly the head and tail updates, empty-queue handling and size tracking. [Document any actual issue discovered and the correction made. If none, state: No issues were found during review, and no corrections were necessary.]
Prompt 1(Task 6 – Booking Lookup Performance Benchmark)
What I asked: Asked the AI coding tool to implement `scripts/benchmark-lookup.js` to compare the performance of `Array.find()` and `Map.get()` using 100,000 sample bookings and 500 lookup operations.

What came back: The AI generated a benchmark using the same booking records in an Array and a Map, with unique references created using `randomUUID()` and execution times measured using `performance` from `node:perf_hooks`.

What was wrong (or "nothing"): Reviewed the sample data generation, lookup targets, timing logic and result validation. No issues were found, so no corrections were necessary.

**Verification:** Ran the benchmark command and confirmed that both lookup methods returned the expected records. The results demonstrated the difference between O(n) array searching and expected O(1) Map lookup. PowerShell blocked the `npm` wrapper due to its execution policy, so the equivalent `npm.cmd run benchmark` command was used successfully.
