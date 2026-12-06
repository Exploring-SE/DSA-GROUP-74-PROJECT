# AI log

Every time you give an AI tool a significant prompt, add an entry. Three lines each.
"Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.

## Build 1

### Prompt 1: Build 1 prompt (docs/build-1.md)
- **What I asked:** Create a custom DomainError class that extends the standard JavaScript Error class and includes a machine-readable error code property (such as VALIDATION, NOT_FOUND, or SOLD_OUT).
- **What came back:** A JavaScript file (errors.js) that creates and exports DomainError based on the built-in Error. When a new error is created, it sets the error message, names it "DomainError", and saves the error code.
- **What was wrong (or "nothing"):** Nothing — errors.js works as expected.

### Prompt 2: Build 1 prompt (docs/build-1.md)
- **What I asked:** Write two functions, newId() and newReference(), using Node's built-in crypto module instead of Math.random() to securely generate unique IDs and short, readable booking codes.
- **What came back:** A JavaScript module (ids.js) importing randomUUID and randomInt from node:crypto. It implemented newId() to return a standard UUID, and newReference() to generate an 8-character code from a custom alphabet that omits easily confused characters (0, 1, I, and O).
- **What was wrong (or "nothing"):** ids.js met the requirements: cryptographic IDs, a short readable reference code, and no Math.random usage. 


