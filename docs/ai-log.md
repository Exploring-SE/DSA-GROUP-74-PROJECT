## Build 2

### Prompt 1: Build 2 prompt (docs/build-2.md)
- **What I asked:** Write a custom `mergeSort` function from scratch without using JavaScript's built-in `.sort()` method. It needs to keep equal items in their original order, return a brand-new array, and leave the original array completely unchanged.
- **What came back:** A JavaScript file (`sorting.js`) containing a `merge` helper function and the main `mergeSort` function. It splits the list in half over and over using `.slice()`, then merges the pieces back together in order into a new list.
- **What was wrong (or "nothing"):** I did not find anything wrong. It returns a new array, is non-mutating, is stable, and does not call `Array.prototype.sort`.

