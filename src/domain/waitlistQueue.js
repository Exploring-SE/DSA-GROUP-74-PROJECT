export class Queue {
  #head = null;
  #tail = null;
  #size = 0;

  enqueue(value) {
    const newNode = { value, next: null };

    // Link the new node after the current tail in O(1) time.
    if (this.#tail === null) {
      this.#head = newNode;
    } else {
      this.#tail.next = newNode;
    }

    this.#tail = newNode;
    this.#size += 1;
  }

  dequeue() {
    if (this.#head === null) {
      return undefined;
    }

    const removedNode = this.#head;
    this.#head = removedNode.next;
    this.#size -= 1;

    // If the queue is now empty, both ends must be reset in O(1) time.
    if (this.#head === null) {
      this.#tail = null;
    }

    return removedNode.value;
  }

  peek() {
    // Reading the first node is O(1) and does not remove it.
    return this.#head?.value;
  }

  get size() {
    // The count is stored, so returning it is O(1).
    return this.#size;
  }
}
