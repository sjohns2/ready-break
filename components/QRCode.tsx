"use client";

// Sign-in deep-link QR as a Board piece. Encodes the app origin, so a scan
// lands on the sign-in screen. Uses window.location.origin at runtime — the
// same component works on localhost, previews, and production.

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export function SignInQRCode({ size = 240 }: { size?: number }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  return (
    <div style={{
      display: "inline-block",
      background: "#ffffff", // QR needs a true-white quiet zone to scan
      border: "var(--border-piece)",
      borderRadius: "var(--radius-card)",
      boxShadow: "var(--shadow-card)",
      padding: 18,
    }}>
      {origin ? (
        // High-contrast dark-on-white for reliable scanning.
        <QRCodeSVG value={origin} size={size} level="M" marginSize={0} fgColor="#10142e" bgColor="#ffffff" />
      ) : (
        <div style={{ width: size, height: size, background: "var(--paper-2)", borderRadius: 8 }} aria-label="Generating QR code" />
      )}
    </div>
  );
}
