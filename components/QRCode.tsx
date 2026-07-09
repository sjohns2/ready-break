"use client";

// Join deep-link QR (the deferred roadmap component). Encodes
// `<origin>/join?code=<accessCode>` so a scan lands on the join screen with the
// access code pre-filled. Uses window.location.origin at runtime, so the same
// component works on localhost, previews, and production without a hardcoded
// domain.

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export function JoinQRCode({ code, size = 240 }: { code: string; size?: number }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const url = origin && code ? `${origin}/join?code=${encodeURIComponent(code)}` : "";

  return (
    <div className="rounded-3xl border-2 border-border bg-white p-5 shadow-lg shadow-primary/10">
      {url ? (
        // High-contrast dark-on-white for reliable scanning.
        <QRCodeSVG value={url} size={size} level="M" marginSize={0} fgColor="#1f2937" bgColor="#ffffff" />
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
