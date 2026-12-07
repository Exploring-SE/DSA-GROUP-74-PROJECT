## Build 1

### Prompt 5: Build 1 prompt (docs/build-2.md)
- **What I asked:**  Write a demo script (`scripts/demo.js`) that walks through a complete booking scenario: an event sells out, a new booking gets rejected, two people are added to the waitlist, an existing booking is cancelled, and the next person in line is identified.
- **What came back:**  A JavaScript script (`scripts/demo.js`) that simulates a "Summer Music Festival" with a capacity of 2 tickets. It sets up basic functions to book tickets, join a waitlist, and cancel a booking, then runs through the full story: Abdulquadri buys both tickets, Grace's booking is refused, Favour and Isaac join the waitlist, Abdulquadri cancels, and Favour is named as the next person in line.
- **What was wrong (or "nothing"):** After a booking was cancelled, the script only printed the name of the next person (`waitlist[0]`) without actually moving them off the waitlist. I fixed this by using `.shift()` to remove the first person from the queue when a spot opens up.
