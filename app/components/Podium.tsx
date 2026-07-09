"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type PodiumPlayer = {
  name: string;
  initials: string;
  avatarColor: string;
  points: number;
  me: boolean;
};

type Props = {
  first?: PodiumPlayer;
  second?: PodiumPlayer;
  third?: PodiumPlayer;
  accentColor?: string;
};

// Top-3 podium: 2nd / 1st / 3rd with pedestals of decreasing height, a crown
// on 1st and 🥈/🥉 medals on the rest. The "you" avatar gets a gold ring.
export function Podium({ first, second, third, accentColor = "#FF5A5F" }: Props) {
  return (
    <div className="mt-px flex items-end justify-center gap-2 rounded-[22px] border border-border-soft bg-gradient-to-b from-card to-background px-3 pb-3.5 pt-4">
      <Step
        player={second}
        place={2}
        medal="🥈"
        avatarSize={48}
        avatarText="text-base"
        pointsCls="text-fg-subtle text-sm"
        pedestalCls="h-11 bg-gradient-to-b from-[#E7E0D6] to-[#D9CFC0] text-base"
        accentColor={accentColor}
      />
      <Step
        player={first}
        place={1}
        crown
        avatarSize={58}
        avatarText="text-[19px]"
        pointsCls="text-amber-ink text-base"
        pedestalCls="h-[62px] bg-gradient-to-b from-[#FBBF24] to-[#F59E0B] text-xl shadow-[0_-2px_10px_rgba(251,191,36,.3)]"
        accentColor={accentColor}
      />
      <Step
        player={third}
        place={3}
        medal="🥉"
        avatarSize={48}
        avatarText="text-base"
        pointsCls="text-fg-subtle text-sm"
        pedestalCls="h-[34px] bg-gradient-to-b from-[#E8B587] to-[#D89B62] text-[15px]"
        accentColor={accentColor}
      />
    </div>
  );
}

type StepProps = {
  player?: PodiumPlayer;
  place: number;
  medal?: string;
  crown?: boolean;
  avatarSize: number;
  avatarText: string;
  pointsCls: string;
  pedestalCls: string;
  accentColor: string;
};

function Step({
  player,
  place,
  medal,
  crown,
  avatarSize,
  avatarText,
  pointsCls,
  pedestalCls,
  accentColor,
}: StepProps) {
  const bg = player?.me ? accentColor : player?.avatarColor ?? "#E7E0D6";
  const ring = player?.me ? "3px solid var(--amber)" : "3px solid var(--card)";

  return (
    <div className="flex flex-1 flex-col items-center gap-1.5">
      {crown ? (
        <div className="text-base leading-none">👑</div>
      ) : (
        <div className="h-4" aria-hidden />
      )}
      <div className="relative">
        <div
          className={cn(
            "flex items-center justify-center rounded-full font-display font-bold text-white",
            avatarText,
            place === 1 && "shadow-[0_6px_16px_rgba(251,191,36,.4)]",
          )}
          style={{
            width: avatarSize,
            height: avatarSize,
            background: bg,
            border: ring,
          }}
        >
          {player?.initials ?? "—"}
        </div>
        {medal && (
          <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 text-[15px]">
            {medal}
          </div>
        )}
      </div>
      <div className="mt-1 text-center font-display text-[11px] font-semibold leading-[1.1] text-foreground">
        {player?.name ?? "—"}
      </div>
      <div className={cn("font-display font-bold", pointsCls)}>
        {player?.points ?? ""}
      </div>
      <motion.div
        initial={{ height: 0 }}
        animate={{ height: "auto" }}
        transition={{ type: "spring", stiffness: 120, damping: 18, delay: 0.05 }}
        className="w-full"
      >
        <div
          className={cn(
            "flex w-full items-start justify-center rounded-t-[10px] pt-1.5 font-display font-bold text-white",
            pedestalCls,
          )}
        >
          {place}
        </div>
      </motion.div>
    </div>
  );
}
