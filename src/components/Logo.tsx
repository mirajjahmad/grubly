export function Logo({ size = 40, withText }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <rect width="64" height="64" rx="18" fill="#FF6A2B" />
        <circle cx="32" cy="33" r="17" fill="#fff" />
        <circle cx="32" cy="33" r="11" fill="#FFE9DE" />
        <path d="M32 22v22M21 33h22M24.2 25.2l15.6 15.6M39.8 25.2 24.2 40.8" stroke="#FF6A2B" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="32" cy="33" r="4" fill="#1E1A16" />
        <path d="M29 9.5 32 15l3-5.5" fill="#1E1A16" />
      </svg>
      {withText ? <span className="font-display text-2xl font-extrabold tracking-tight">grubly</span> : null}
    </span>
  );
}
