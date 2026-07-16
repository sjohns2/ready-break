"use client";

// "Scan to sign in" page, Board style — leave it open by the time clock or
// screenshot it for the group chat.

import { SectionLabel } from "@/components/board/core";
import { PaperCard } from "@/components/board/pieces";
import { AppScene, Wordmark } from "@/components/board/scene";
import { SignInQRCode } from "@/components/QRCode";

export default function QRPage() {
  return (
    <AppScene>
      <main style={{ maxWidth: 390, margin: "0 auto", minHeight: "100vh", padding: "0 18px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
        <Wordmark />
        <PaperCard style={{ textAlign: "center" }}>
          <SectionLabel on="question" style={{ fontSize: 11 }}>SCAN TO JOIN THE HUDDLE</SectionLabel>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
            <SignInQRCode size={220} />
          </div>
          <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 12 }}>
            Point your camera here, then sign in with your employee ID + PIN.
          </div>
        </PaperCard>
      </main>
    </AppScene>
  );
}
