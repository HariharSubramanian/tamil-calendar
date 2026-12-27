// src/components/SignOutButton.jsx
import { signOut } from "firebase/auth";
import { auth } from "../firebase/config";
import Button from "./Button";

export default function SignOutButton() {
  return <Button onClick={() => signOut(auth)}>Sign out</Button>;
}
