"use client";

// Public "scan to sign in" page — leave it open on a screen by the time
// clock, or screenshot it for the group chat.

import { SignInQRCode } from "../../components/QRCode";

export default function QRPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <div className="font-display text-3xl font-bold text-primary">🏈 Ready? Break!</div>
      <p className="mt-1 text-sm font-semibold text-muted-foreground">
        Your daily team huddle, on your phone
      </p>

      <h1 className="mt-7 text-2xl font-semibold tracking-tight">Scan to sign in 📱</h1>
      <p className="mt-1 text-sm font-semibold text-muted-foreground">
        Point your camera here, then sign in with your employee ID + PIN.
      </p>

      <div className="mt-5">
        <SignInQRCode />
      </div>
    </main>
  );
}
