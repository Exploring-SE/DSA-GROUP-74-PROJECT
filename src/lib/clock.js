function toMilliseconds(value) {
  if (value instanceof Date) {
    value = value.getTime();
  } else if (typeof value === 'string') {
    value = Date.parse(value);
  }

  if (!Number.isFinite(value)) {
    throw new TypeError('Clock time must be a valid date or number.');
  }

  return value;
}

export function createClock(initialNow) {
  let provider;
  let fixedNow;

  if (initialNow === undefined) {
    provider = Date.now;
  } else if (typeof initialNow === 'function') {
    provider = initialNow;
  } else if (
    initialNow &&
    typeof initialNow === 'object' &&
    !(initialNow instanceof Date)
  ) {
    if (typeof initialNow.now === 'function') {
      provider = initialNow.now;
    } else if (Object.hasOwn(initialNow, 'initialNow')) {
      fixedNow = toMilliseconds(initialNow.initialNow);
    } else if (Object.hasOwn(initialNow, 'fixedNow')) {
      fixedNow = toMilliseconds(initialNow.fixedNow);
    } else if (Object.hasOwn(initialNow, 'now')) {
      fixedNow = toMilliseconds(initialNow.now);
    } else {
      fixedNow = toMilliseconds(Date.now());
    }
  } else {
    fixedNow = toMilliseconds(initialNow);
  }

  function now() {
    return provider ? toMilliseconds(provider()) : fixedNow;
  }

  function setNow(value) {
    fixedNow = toMilliseconds(value);
    provider = undefined;
    return fixedNow;
  }

  return {
    now,
    setNow,
    set: setNow,
    advanceBy(milliseconds) {
      if (!Number.isFinite(milliseconds)) {
        throw new TypeError('Clock advance time must be a finite number.');
      }
      return setNow(now() + milliseconds);
    },
  };
}

export const clock = createClock();
