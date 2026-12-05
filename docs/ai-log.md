# AI log

Every time you give an AI tool a significant prompt, add an entry. Three lines each.
"Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.

## Build 1

### Prompt 2: Build 1 prompt (docs/build-1.md)
- **What I asked:** Write two functions, newId() and newReference(), using Node's built-in crypto module instead of Math.random() to securely generate unique IDs and short, readable booking codes.
- **What came back:** A JavaScript module (ids.js) importing randomUUID and randomInt from node:crypto. It implemented newId() to return a standard UUID, and newReference() to generate an 8-character code from a custom alphabet that omits easily confused characters (0, 1, I, and O).
- **What was wrong (or "nothing"):** ids.js met the requirements: cryptographic IDs, a short readable reference code, and no Math.random usage. 


