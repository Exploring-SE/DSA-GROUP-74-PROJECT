import { randomInt, randomUUID } from "node:crypto";

const REFERENCE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const REFERENCE_LENGTH = 8;

export function newId() {
  return randomUUID();
}

export function newReference() {
  let reference = "";

  for (let index = 0; index < REFERENCE_LENGTH; index = index + 1) {
    reference = reference + REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  }

  return reference;
}
