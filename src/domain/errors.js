export class DomainError extends Error {
  constructor(message, code) {
    // Give the error its message.
    super(message);
    // Save the error's name and code.
    this.name = "DomainError";
    this.code = code;
  }
}
