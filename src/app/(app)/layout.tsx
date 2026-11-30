import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";

// The shell loads the signed-in user on the client, so navigations into this
// segment intentionally wait on that fetch.
export const instant = false;

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
