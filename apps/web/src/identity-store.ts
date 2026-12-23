import { type Identity, parseIdentity } from "@pazar/shared";

const KEY = "pazar.identity";

export function loadIdentity(storage: Storage | null): Identity | null {
  try {
    return parseIdentity(JSON.parse(storage?.getItem(KEY) ?? "null"));
  } catch {
    return null; // Blocked storage or damaged data: start fresh.
  }
}

export function saveIdentity(storage: Storage | null, identity: Identity): void {
  try {
    storage?.setItem(KEY, JSON.stringify(identity));
  } catch {
    // Blocked or full storage only means we will ask again next time.
  }
}

/** Even reading `localStorage` throws in some private modes. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
