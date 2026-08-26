"use client";

// Approvals queue (per manager.html): pending shout-outs as ShoutoutCards
// with ✓ APPROVE / ✕ DISMISS, plus a manager composer that skips the queue.

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { BoardButton, SectionLabel, TextField } from "@/components/board/core";
import { PaperCard, ShoutoutCard } from "@/components/board/pieces";
import { errorMessage } from "@/lib/errors";
import { localDateString } from "../../convex/lib/huddle";

export function Approvals({ adminId }: { adminId: Id<"admins"> }) {
  const pending = useQuery(api.shoutouts.listPending, { adminId }) ?? [];
  const posted = useQuery(api.shoutouts.listApproved, { limit: 6 }) ?? [];
  const approve = useMutation(api.shoutouts.approve);
  const dismiss = useMutation(api.shoutouts.dismiss);
  const managerPost = useMutation(api.shoutouts.managerPost);

  const [to, setTo] = useState("");
  const [message, setMessage] = useState("");
  const [award, setAward] = useState("");

  return (
    <>
      <PaperCard>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <SectionLabel on="question">APPROVALS</SectionLabel>
          <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
            {pending.length ? `${pending.length} shout-out${pending.length > 1 ? "s" : ""} waiting` : "queue clear 🎉"}
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 10 }}>
          {pending.map((s) => (
            <div key={s._id} style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              <ShoutoutCard name={s.to} quote={s.message} from={s.from} meta={s.date.slice(5).replace("-", "/")} />
              <div style={{ display: "flex", gap: 7 }}>
                <BoardButton
                  size="sm"
                  onClick={() =>
                    void approve({ adminId, shoutoutId: s._id })
                      .then(() => toast.success("On the Board 👏"))
                      .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't approve.")))
                  }
                >
                  ✓ APPROVE
                </BoardButton>
                <BoardButton
                  variant="paper"
                  size="sm"
                  onClick={() =>
                    void dismiss({ adminId, shoutoutId: s._id })
                      .then(() => toast.message("Dismissed."))
                      .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't dismiss.")))
                  }
                >
                  ✕ DISMISS
                </BoardButton>
              </div>
            </div>
          ))}
          {!pending.length && (
            <div style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
              Nothing waiting — nice crew you&apos;ve got.
            </div>
          )}
        </div>
      </PaperCard>

      <PaperCard>
        <SectionLabel on="question">POST ONE YOURSELF</SectionLabel>
        <form
          style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!to.trim() || !message.trim()) return;
            void managerPost({
              adminId,
              to,
              message,
              award: award.trim() || undefined,
              date: localDateString(new Date()),
            })
              .then(() => { setTo(""); setMessage(""); setAward(""); toast.success("Posted straight to the Board 👏"); })
              .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't post it.")));
          }}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <TextField placeholder="Who" style={{ flex: 1, minWidth: 140 }} value={to} onChange={setTo} required />
            <TextField placeholder="Award (optional, e.g. ⭐ team player)" style={{ flex: 1.4, minWidth: 180 }} value={award} onChange={setAward} />
          </div>
          <TextField placeholder="For what?" value={message} onChange={setMessage} maxLength={280} required />
          <BoardButton type="submit" size="sm" style={{ alignSelf: "flex-start" }}>SEND 👏</BoardButton>
        </form>
      </PaperCard>

      {posted.length > 0 && (
        <PaperCard>
          <SectionLabel on="question">LIVE ON THE BOARD</SectionLabel>
          <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 10 }}>
            {posted.map((s) => (
              <div key={s.shoutoutId} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <ShoutoutCard name={s.to} quote={s.message} from={s.from} award={s.award ?? undefined} claps={s.claps} />
                </div>
                <BoardButton
                  variant="paper"
                  size="sm"
                  ariaLabel="Remove from the Board"
                  onClick={() =>
                    void dismiss({ adminId, shoutoutId: s.shoutoutId })
                      .then(() => toast.message("Removed."))
                      .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't remove.")))
                  }
                >
                  ✕
                </BoardButton>
              </div>
            ))}
          </div>
        </PaperCard>
      )}
    </>
  );
}
