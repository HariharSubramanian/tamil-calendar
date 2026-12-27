// ===========================================================================
// src/firebase/confirmWithGoogle.js
// The Google window that confirms who is deleting the account. In a file of its
// own so that the screen tests can replace it.
//
// Call it straight from the tap, before anything is awaited, or the browser may
// block the window.
// ===========================================================================

import { GoogleAuthProvider, reauthenticateWithPopup } from "firebase/auth";

export function confirmWithGoogle(user) {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ login_hint: user.email });
  return reauthenticateWithPopup(user, provider);
}
