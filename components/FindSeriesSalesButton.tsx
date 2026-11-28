"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// "Find sales for this series" on /price-coverage: one paid eBay sold search
// for the whole series line, results attached to the volume each title names
// and queued in the sales inbox above for a person to check. The server
// refuses a repeat search for the same series and language inside its
// cooldown; disabling the button is only a courtesy.

type Response = { ok?: true; error?: string; summary?: string; spentUsd?: number; remainingUsd?: number };

export default function FindSeriesSalesButton({ series, language, label }: { series: string; language: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function run() {
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch("/api/price-coverage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "find-series-sales", series, language }),
      });
      const data = (await response.json().catch(() => ({}))) as Response;
      if (!response.ok || data.error) {
        setFailed(true);
        setMessage(data.error ?? "The search did not run.");
        return;
      }
      const cost = typeof data.spentUsd === "number" && data.spentUsd > 0 ? ` Cost $${data.spentUsd.toFixed(2)}.` : "";
      setMessage(`${data.summary ?? "Search finished."}${cost}`);
      router.refresh();
    } catch {
      setFailed(true);
      setMessage("The search could not be reached. Nothing was queued.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="find-sales">
      <button className="find-sales-button is-primary" disabled={busy} onClick={() => void run()} type="button">
        {busy ? "Searching eBay…" : label}
      </button>
      {message ? <span className={`find-sales-message${failed ? " is-error" : ""}`} role="status">{message}</span> : null}
    </span>
  );
}
