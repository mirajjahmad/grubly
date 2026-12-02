import type { ReactNode } from "react";
import { Logo } from "./Logo";

/** Simple centered layout for pages outside the app shell (invites, reset, verify). */
export function CenterCard({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo size={44} withText />
        </div>
        <div className="rounded-[28px] bg-white p-7 text-center shadow-card">{children}</div>
      </div>
    </div>
  );
}
