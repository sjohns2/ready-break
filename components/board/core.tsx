"use client";

// The Board — core pieces (ported from the design project's components/core).
// Visual contracts are verbatim from the design system; the only additions
// are functional props the mockups didn't need (form types, disabled, aria).

import React, { useState, type CSSProperties, type ReactNode } from "react";

/** Square badge / pill. Variants: live, new, pill (on-scene translucent), chip. */
export function Badge({
  children,
  variant = "new",
  style,
}: {
  children: ReactNode;
  variant?: "live" | "new" | "pill" | "chip";
  style?: CSSProperties;
}) {
  const variants: Record<string, CSSProperties> = {
    live: {
      background: "var(--live-bg)", color: "var(--on-live)",
      border: "var(--border-row)", borderRadius: "var(--radius-tile-sm)", padding: "2px 8px",
    },
    new: {
      background: "var(--primary)", color: "var(--on-primary)",
      border: "var(--border-chip)", borderRadius: "var(--radius-tile-sm)", padding: "2px 7px",
    },
    pill: {
      background: "rgba(255,255,255,0.1)", color: "var(--text-on-scene)",
      border: "2px solid rgba(255,255,255,0.35)", borderRadius: "var(--radius-pill)", padding: "4px 10px",
    },
    chip: {
      background: "var(--paper)", color: "var(--ink-on-paper)",
      border: "var(--border-chip)", borderRadius: "var(--radius-pill)", padding: "3px 10px",
      boxShadow: "var(--shadow-chip)",
    },
  };
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      font: "var(--text-badge)", fontFamily: "var(--font-display)",
      textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap",
      ...(variants[variant] || variants.new),
      ...style,
    }}>
      {children}
    </span>
  );
}

/** Chunky game-piece button. Variants: primary (accent bg), ink (dark), paper (white), feature.
    Presses depress into the shadow; hover lifts slightly (per the Board spec). */
export function BoardButton({
  children,
  variant = "primary",
  size = "md",
  type = "button",
  disabled = false,
  style,
  onClick,
  ariaLabel,
  ariaPressed,
}: {
  children: ReactNode;
  variant?: "primary" | "ink" | "paper" | "feature";
  size?: "md" | "sm";
  type?: "button" | "submit";
  disabled?: boolean;
  style?: CSSProperties;
  onClick?: () => void;
  ariaLabel?: string;
  ariaPressed?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  const [hover, setHover] = useState(false);
  const palettes: Record<string, CSSProperties> = {
    primary: { background: "var(--primary)", color: "var(--on-primary)" },
    ink: { background: "var(--ink)", color: "var(--paper)" },
    paper: { background: "var(--paper)", color: "var(--ink-on-paper)" },
    feature: { background: "var(--slab-feature-btn-bg)", color: "var(--slab-feature-btn-text)" },
  };
  const sizes: Record<string, CSSProperties> = {
    md: { font: "var(--text-btn)", padding: "11px 18px" },
    sm: { font: "var(--text-badge)", padding: "8px 13px" },
  };
  const lift = hover && !pressed && !disabled;
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      onPointerDown={() => !disabled && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => {
        setPressed(false);
        setHover(false);
      }}
      style={{
        ...(palettes[variant] || palettes.primary),
        ...(sizes[size] || sizes.md),
        fontFamily: "var(--font-display)",
        border: "var(--border-row)",
        borderRadius: "var(--radius-btn)",
        boxShadow: pressed
          ? "1px 1px 0 var(--shadow-color)"
          : lift
            ? "4px 4px 0 var(--shadow-color)"
            : "var(--shadow-row)",
        transform: pressed ? "translate(2px, 2px)" : lift ? "translate(-1px, -1px)" : "none",
        transition: "transform 120ms ease-out, box-shadow 120ms ease-out",
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.55 : 1,
        textTransform: "uppercase",
        letterSpacing: "0.02em",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

/** Input well on a paper piece: recessed paper-2 fill, ink border. Keyboard
    focus gets the global focus-visible ring (no outline suppression). */
export function TextField({
  placeholder,
  value,
  onChange,
  style,
  id,
  name,
  type = "text",
  inputMode,
  maxLength,
  autoCapitalize,
  autoComplete,
  spellCheck,
  ariaLabel,
  required,
}: {
  placeholder?: string;
  value: string;
  onChange?: (v: string) => void;
  style?: CSSProperties;
  id?: string;
  name?: string;
  type?: string;
  inputMode?: "text" | "numeric";
  maxLength?: number;
  autoCapitalize?: string;
  autoComplete?: string;
  spellCheck?: boolean;
  ariaLabel?: string;
  required?: boolean;
}) {
  return (
    <input
      id={id}
      name={name}
      type={type}
      inputMode={inputMode}
      maxLength={maxLength}
      autoCapitalize={autoCapitalize}
      autoComplete={autoComplete}
      spellCheck={spellCheck}
      aria-label={ariaLabel}
      required={required}
      value={value}
      placeholder={placeholder}
      onChange={onChange ? (e) => onChange(e.target.value) : undefined}
      style={{
        background: "var(--paper-2)",
        border: "var(--border-row)",
        borderRadius: "var(--radius-field)",
        padding: "10px 13px",
        font: "var(--text-sub)",
        fontSize: 14,
        fontFamily: "var(--font-display)",
        color: "var(--ink-on-paper)",
        minWidth: 0,
        width: "100%",
        boxSizing: "border-box",
        ...style,
      }}
    />
  );
}

/** Multi-line input well — same recessed look as TextField (app addition). */
export function TextArea({
  placeholder,
  value,
  onChange,
  rows = 3,
  style,
  id,
  maxLength,
  ariaLabel,
}: {
  placeholder?: string;
  value: string;
  onChange?: (v: string) => void;
  rows?: number;
  style?: CSSProperties;
  id?: string;
  maxLength?: number;
  ariaLabel?: string;
}) {
  return (
    <textarea
      id={id}
      rows={rows}
      maxLength={maxLength}
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      onChange={onChange ? (e) => onChange(e.target.value) : undefined}
      style={{
        background: "var(--paper-2)",
        border: "var(--border-row)",
        borderRadius: "var(--radius-field)",
        padding: "10px 13px",
        font: "var(--text-sub)",
        fontSize: 14,
        fontFamily: "var(--font-display)",
        color: "var(--ink-on-paper)",
        minWidth: 0,
        width: "100%",
        boxSizing: "border-box",
        resize: "vertical",
        ...style,
      }}
    />
  );
}

/** ALL-CAPS tracked section header — the personality carrier ("STUFF WORTH
    KNOWING"). Renders a real heading (`as="h2"`) when it titles a section so
    screen readers get page structure; defaults to a div for inline kickers. */
export function SectionLabel({
  children,
  on = "scene",
  as: Tag = "div",
  style,
}: {
  children: ReactNode;
  on?: "scene" | "paper" | "question";
  as?: "div" | "h1" | "h2" | "h3";
  style?: CSSProperties;
}) {
  return (
    <Tag style={{
      font: "var(--text-label)",
      fontFamily: "var(--font-display)",
      letterSpacing: "var(--tracking-label)",
      textTransform: "uppercase",
      color: on === "scene" ? "var(--text-section)" : on === "paper" ? "var(--ink-on-paper)" : "var(--label-question)",
      margin: 0,
      ...style,
    }}>
      {children}
    </Tag>
  );
}

/** Modal shell: ink scrim + hero paper piece. Used for announcement details,
    composers, confirmations. Dialog semantics: Escape closes, focus moves in
    on open and returns to the opener on close. */
export function BoardModal({
  kicker,
  title,
  meta,
  onClose,
  children,
  fixed = true,
  style,
}: {
  kicker?: ReactNode;
  title?: ReactNode;
  meta?: ReactNode;
  onClose?: () => void;
  children?: ReactNode;
  fixed?: boolean;
  style?: CSSProperties;
}) {
  const [pressed, setPressed] = useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // Focus the first focusable control (usually an input or the ✕),
    // falling back to the panel itself.
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(
      'input, textarea, select, button, [href], [tabindex]:not([tabindex="-1"])',
    );
    (first ?? panel)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onClose) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}
      style={{
        position: fixed ? "fixed" : "absolute",
        inset: 0, zIndex: 50,
        background: "color-mix(in srgb, var(--ink) 55%, transparent)",
        display: "grid", placeItems: "center",
        padding: 20,
        overscrollBehavior: "contain",
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        style={{
        background: "var(--paper)",
        border: "var(--border-piece)",
        borderRadius: "var(--radius-card)",
        boxShadow: "6px 6px 0 var(--shadow-color)",
        padding: 16,
        width: "min(340px, 100%)",
        maxHeight: "100%",
        overflow: "auto",
        overscrollBehavior: "contain",
        color: "var(--ink-on-paper)",
        fontFamily: "var(--font-display)",
        ...style,
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
          {kicker ? <Badge variant="live">{kicker}</Badge> : <span />}
          {onClose && (
            <button
              onClick={onClose}
              onPointerDown={() => setPressed(true)}
              onPointerUp={() => setPressed(false)}
              onPointerLeave={() => setPressed(false)}
              aria-label="Close"
              style={{
                width: 26, height: 26, flex: "none",
                display: "inline-flex", alignItems: "center", justifyContent: "center",
                background: "var(--paper-2)",
                color: "var(--ink-on-paper)",
                border: "var(--border-chip)",
                borderRadius: "var(--radius-tile-sm)",
                boxShadow: pressed ? "none" : "var(--shadow-chip)",
                transform: pressed ? "translate(1px, 1px)" : "none",
                transition: "transform 120ms ease-out",
                font: "700 13px var(--font-display)",
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          )}
        </div>
        {title && <div style={{ font: "var(--text-question)", marginTop: 10 }}>{title}</div>}
        {meta && <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 3 }}>{meta}</div>}
        {children && <div style={{ marginTop: 10 }}>{children}</div>}
      </div>
    </div>
  );
}
