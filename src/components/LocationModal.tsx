"use client";

import { LocateFixed, MapPin } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/client";
import { Button, Modal } from "./ui";

export interface Loc {
  lat: number;
  lng: number;
  label: string;
}

/** Set the crew's home address (saved) or use GPS for one session. */
export function LocationModal({
  open,
  onClose,
  onPicked,
  saveAsHome = true,
}: {
  open: boolean;
  onClose: () => void;
  onPicked: (loc: Loc, saved: boolean) => void;
  saveAsHome?: boolean;
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<"addr" | "gps" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const lookup = async () => {
    setBusy("addr");
    setErr(null);
    try {
      const hit = await api<Loc>("/api/geocode", { body: { query: q } });
      if (saveAsHome) await api("/api/account/settings", { method: "PATCH", body: { address: hit.label, lat: hit.lat, lng: hit.lng } });
      onPicked(hit, saveAsHome);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't find that");
    } finally {
      setBusy(null);
    }
  };

  const gps = () => {
    if (!navigator.geolocation) return setErr("Location isn't available in this browser");
    setBusy("gps");
    setErr(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(null);
        onPicked({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "Current location" }, false);
      },
      () => {
        setBusy(null);
        setErr("Location permission was denied. Type an address instead.");
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  return (
    <Modal open={open} onClose={onClose} title="Where are you eating from? 📍">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) lookup();
        }}
        className="space-y-3"
      >
        <div className="flex items-center gap-2 rounded-2xl border border-line bg-cream px-4 focus-within:border-tangerine">
          <MapPin className="size-4 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Address, neighborhood or zip"
            className="h-12 flex-1 bg-transparent outline-none"
          />
        </div>
        {err ? <p className="text-sm font-medium text-rose-ink">{err}</p> : null}
        <Button type="submit" className="w-full" loading={busy === "addr"} disabled={!q.trim()}>
          {saveAsHome ? "Save as home base" : "Use this address"}
        </Button>
        <Button type="button" variant="outline" className="w-full" onClick={gps} loading={busy === "gps"}>
          <LocateFixed className="size-4" /> Use where I am right now
        </Button>
      </form>
    </Modal>
  );
}
