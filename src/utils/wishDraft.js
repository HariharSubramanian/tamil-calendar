// ===========================================================================
// src/utils/wishDraft.js
// A wish changed on the page that sends it, for this year only. It is kept in
// sessionStorage, because Android may close the app while WhatsApp is open. If the
// storage is blocked, the change lasts until the page is closed.
// ===========================================================================

const PREFIX = "ninaivootal-wish-";

// The changed wish, or null. An empty one doesn't count. It no longer counts for another date, or once the saved
// wish was changed on the form.
export function readDraft(id, date, saved) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(PREFIX + id));
    const counts =
      draft?.date === date && draft.saved === saved && draft.text.trim();
    return counts ? draft.text : null;
  } catch {
    return null;
  }
}

export function keepDraft(id, date, saved, text) {
  try {
    sessionStorage.setItem(PREFIX + id, JSON.stringify({ date, saved, text }));
  } catch {
    // Not kept, but it still counts on this page.
  }
}

export function forgetDraft(id) {
  try {
    sessionStorage.removeItem(PREFIX + id);
  } catch {
    // Then nothing was kept either.
  }
}

// When somebody signs out.
export function forgetAllDrafts() {
  try {
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Then nothing was kept either.
  }
}
