"use client";

// Sign-in deep-link QR. Encodes the app origin, so a scan lands on the
// sign-in screen. Uses window.location.origin at runtime — the same
// component works on localhost, previews, and production.

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export function SignInQRCode({ size = 240 }: { size?: number }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  return (
    <div className="rounded-3xl border-2 border-border bg-white p-5 shadow-lg shadow-primary/10">
      {origin ? (
        // High-contrast dark-on-white for reliable scanning.
        <QRCodeSVG value={origin} size={size} level="M" marginSize={0} fgColor="#1f2937" bgColor="#ffffff" />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="animate-pulse rounded-xl bg-muted"
          aria-label="Generating QR code"
        />
      )}
    </div>
  );
}
