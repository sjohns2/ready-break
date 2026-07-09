import { Trophy, Sparkles } from "lucide-react";

export function AwardEligibility({
  champion,
  goldenBoot,
}: {
  champion: boolean;
  goldenBoot: boolean;
}) {
  const base =
    "inline-flex items-center gap-1 rounded-full px-3 py-1 font-display text-xs font-semibold";
  return (
    <div className="flex flex-wrap gap-2">
      <span
        className={
          champion
            ? `${base} bg-primary/12 text-primary`
            : `${base} bg-muted text-muted-foreground line-through`
        }
      >
        <Trophy className="h-3 w-3" />
        Champion
      </span>
      <span
        className={
          goldenBoot
            ? `${base} bg-amber-100 text-amber-700`
            : `${base} bg-muted text-muted-foreground line-through`
        }
        title={
          goldenBoot
            ? "Eligible for the Golden Boot (top of Advanced board)"
            : "Make at least one Advanced pick to become eligible"
        }
      >
        <Sparkles className="h-3 w-3" />
        Golden Boot
      </span>
    </div>
  );
}
