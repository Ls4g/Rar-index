import { runRecordedCron } from "@/lib/cronHeartbeat";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { captureWatchedListings, promoteEndedListings, runOutcomeChecks } from "@/lib/watchToSale";

// Watch-to-Sale, unattended. Runs after the daily Scout scan so it captures
// what that scan just found, then checks whatever has since ended.
//
// It can create a sold CANDIDATE and nothing more. No sale, no verification,
// no chart. The only path from here to evidence is a human pressing confirm
// on /listing-outcomes.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  // Header only. This route also used to accept ?secret= in the address, which
  // writes the cron secret into request logs and browser history. Vercel Cron
  // sends the Authorization header itself, as the other six cron routes expect.
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorised." }, { status: 401 });
  }

  return runRecordedCron("listing-outcomes", getSupabaseAdmin, async (admin) => {
    // Each stage on its own: a slow capture (it reads every watched lead)
    // timed the whole run out on 12 and 13 Dec, so no listing got its eBay
    // check either day. Now a failed stage is logged and the checks still run.
    const stageFailed = (stage: string, error: unknown) => {
      const message = (error instanceof Error ? error.message : String(error)).replace(/https?:\S+/g, "[url]").slice(0, 300);
      console.error(JSON.stringify({ event: "listing_outcomes_stage_failed", stage, message }));
    };
    try {
      let captured = null;
      let captureFailed = false;
      try { captured = await captureWatchedListings(admin); } catch (error) { captureFailed = true; stageFailed("capture", error); }
      let promoted: Awaited<ReturnType<typeof promoteEndedListings>> | null = null;
      let promoteFailed = false;
      try { promoted = await promoteEndedListings(admin); } catch (error) { promoteFailed = true; stageFailed("promote", error); }
      const checks = await runOutcomeChecks(admin);
      return Response.json({ ok: !checks.budgetUnavailable && !captureFailed && !promoteFailed, captured, promoted, captureFailed, promoteFailed, checks }, { status: checks.budgetUnavailable ? 503 : 200 });
    } catch (error) {
      // Reported as a failed run rather than thrown, so a broken outcome check
      // never takes Market Scout's own cron down with it.
      return Response.json({ ok: false, error: error instanceof Error ? error.message : "Outcome checks failed." }, { status: 500 });
    }
  });
}
