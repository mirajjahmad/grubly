"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";

export const cx = clsx;

type BtnVariant = "primary" | "dark" | "soft" | "ghost" | "outline";
export function Button({
  variant = "primary",
  size = "md",
  className,
  loading,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg"; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium tracking-[-0.005em] transition active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none",
        size === "sm" && "h-9 px-4 text-sm",
        size === "md" && "h-11 px-5 text-[15px]",
        size === "lg" && "h-14 px-7 text-base",
        variant === "primary" && "btn-accent bg-accent text-white shadow-glow",
        variant === "dark" && "bg-ink text-white hover:bg-ink-soft",
        variant === "soft" && "bg-accent-soft text-accent hover:bg-[#f6dcda]",
        variant === "ghost" && "text-ink-soft hover:bg-black/5",
        variant === "outline" && "border border-line bg-white text-ink hover:border-ink/20",
        className,
      )}
    >
      {loading ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {children}
    </button>
  );
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx("rounded-[24px] bg-card shadow-card", className)}>
      {children}
    </div>
  );
}

export function SectionTitle({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h3 className="text-xl">{title}</h3>
        {hint ? <p className="text-sm text-muted">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
  tone = "ink",
  className,
  title,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  tone?: "accent" | "ink" | "mint" | "lilac" | "rose";
  className?: string;
  title?: string;
}) {
  const on = {
    accent: "bg-accent text-white border-accent",
    ink: "bg-ink text-white border-ink",
    mint: "bg-mint text-mint-ink border-mint-ink/30",
    lilac: "bg-lilac text-lilac-ink border-lilac-ink/30",
    rose: "bg-rose text-rose-ink border-rose-ink/30",
  }[tone];
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cx(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition active:scale-95 cursor-pointer",
        active ? on : "border-line bg-white text-ink-soft hover:border-ink/20",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  className?: string;
}) {
  return (
    <div className={cx("flex rounded-full border border-line bg-white p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            "relative flex-1 rounded-full px-3 py-2 text-sm font-semibold transition cursor-pointer",
            value === o.value ? "text-white" : "text-ink-soft hover:text-ink",
          )}
        >
          {value === o.value ? (
            <motion.span layoutId={`seg-${options.map((x) => x.value).join()}`} className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", bounce: 0.25, duration: 0.4 }} />
          ) : null}
          <span className="relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Dial({
  label,
  left,
  right,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  format,
}: {
  label: string;
  left?: string;
  right?: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="font-semibold">{label}</span>
        {format ? <span className="text-sm font-semibold text-accent-dark">{format(value)}</span> : null}
      </div>
      <input
        type="range"
        className="dial w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--fill" as string]: `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {left || right ? (
        <div className="mt-1.5 flex justify-between text-xs font-medium text-muted">
          <span>{left}</span>
          <span>{right}</span>
        </div>
      ) : null}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 cursor-pointer">
      <span className="font-semibold text-left">{label}</span>
      <span className={cx("relative h-7 w-12 shrink-0 rounded-full transition", checked ? "bg-accent" : "bg-line")}>
        <motion.span layout className={cx("absolute top-1 size-5 rounded-full bg-white shadow", checked ? "right-1" : "left-1")} />
      </span>
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  roomy,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  /** Extra breathing room around the content (e.g. the guide). */
  roomy?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", bounce: 0.2, duration: 0.45 }}
            className={cx(
              // bottom padding includes the iPhone home-bar inset (the unlayered .safe-bottom would zero it)
              "max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-white shadow-pop sm:rounded-[28px]",
              roomy ? "px-7 pt-7 pb-[max(2rem,env(safe-area-inset-bottom))] sm:max-w-lg sm:p-10" : "px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
              !roomy && (wide ? "sm:max-w-2xl" : "sm:max-w-md"),
            )}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="text-xl font-bold font-display">{title}</div>
              <button onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full bg-cream hover:bg-line cursor-pointer" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function Stars({ value, onChange, size = 22 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n)}
          style={{ fontSize: size }}
          className={cx("leading-none transition", onChange && "hover:scale-110 cursor-pointer", n <= value ? "" : "opacity-25 grayscale")}
          aria-label={`${n} stars`}
        >
          ⭐
        </button>
      ))}
    </div>
  );
}

export function Avatar({ emoji, color, size = 40, ring }: { emoji: string; color: string; size?: number; ring?: boolean }) {
  return (
    <span
      className={cx("grid shrink-0 place-items-center rounded-full", ring && "ring-[3px] ring-white")}
      style={{ width: size, height: size, background: `${color}26`, fontSize: size * 0.5 }}
    >
      {emoji}
    </span>
  );
}

export function PlaceImage({ photo, emoji, className, name }: { photo: string | null; emoji: string; className?: string; name?: string }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt={name ?? ""} className={cx("object-cover", className)} loading="lazy" draggable={false} />;
  }
  // Deterministic warm gradient per place for photo-less (demo/manual) places.
  const hues = [18, 32, 340, 270, 150, 200, 45];
  const h = hues[[...(name ?? emoji)].reduce((a, c) => a + c.charCodeAt(0), 0) % hues.length];
  return (
    <div
      className={cx("grid place-items-center", className)}
      style={{ background: `radial-gradient(circle at 30% 25%, hsl(${h} 95% 88%), hsl(${h} 80% 72%))` }}
    >
      <span className="drop-shadow-sm" style={{ fontSize: "clamp(2rem, 7vw, 4.5rem)" }}>
        {emoji}
      </span>
    </div>
  );
}

export function Empty({ emoji, title, hint, children }: { emoji: string; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 text-5xl">{emoji}</div>
      <div className="font-display text-xl font-bold">{title}</div>
      {hint ? <p className="mt-1 max-w-sm text-sm text-muted">{hint}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, [message, onDone]);
  return (
    <AnimatePresence>
      {message ? (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-pop lg:bottom-8"
        >
          {message}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
