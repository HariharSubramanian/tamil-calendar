// ===========================================================================
// src/utils/deviceChoice.js
// A choice in Settings that is kept in this browser only (localStorage), never in
// Firestore. Other open tabs follow at once. If the storage is blocked, the choice
// lasts until the page is closed; if it holds anything unexpected, `fallback` counts.
// ===========================================================================

import { useSyncExternalStore } from "react";

export function deviceChoice(key, values, fallback) {
  const listeners = new Set();

  function read() {
    try {
      const saved = localStorage.getItem(key);
      return values.includes(saved) ? saved : fallback;
    } catch {
      return fallback;
    }
  }
  let current = read();

  function change(value) {
    current = value;
    listeners.forEach((listener) => listener());
  }

  // Sent only to the other tabs. The key is null when everything was cleared.
  window.addEventListener("storage", (e) => {
    if (e.key === key || e.key === null) change(read());
  });

  return {
    get: () => current,
    set(value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        // Not remembered, but it still counts on this page.
      }
      change(value);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const useDeviceChoice = (choice) =>
  useSyncExternalStore(choice.subscribe, choice.get);
