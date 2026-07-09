"use client";

import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Props = {
  title: string;
  /** Accessible label for the ⓘ trigger. Defaults to the title. */
  triggerLabel?: string;
  triggerClassName?: string;
  children: ReactNode;
};

// A small tappable ⓘ that opens an info dialog — used for the lock schedule
// on the dashboard and the scoring explainer on the picks screen.
export function InfoDialog({
  title,
  triggerLabel,
  triggerClassName,
  children,
}: Props) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={triggerLabel ?? title}
          className={cn(
            "inline-flex h-6 w-6 items-center justify-center rounded-full text-fg-faint transition-colors hover:text-foreground",
            triggerClassName,
          )}
        >
          <Info className="h-4 w-4" />
        </button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="max-w-[calc(100%-2rem)] rounded-[20px] sm:max-w-sm"
      >
        <DialogHeader>
          <DialogTitle className="text-left font-display">{title}</DialogTitle>
        </DialogHeader>
        <div className="text-sm text-foreground">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
