import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { isStaffRequest } from "@/lib/staffSession";
import { ebayMarketplaceFromUrl, extractEbayLegacyItemId } from "@/lib/ebayEvidence";
import { getSubmittedEbaySaleEvidence } from "@/lib/listingOutcomeProviders";
import { detectGrading, detectsBestOffer } from "@/lib/submittedSale";
import { snapshotHoldersOfEdition } from "@/lib/portfolioSnapshot";
import { ensureProfileAndRunForEdition } from "@/lib/collectionRunAudit";
import { identifyPastedListing } from "@/lib/pastedSaleLinks";
import { buildTitleSearchOutcomeRow, type IntakeEdition } from "@/lib/apifyListingIntake";
import { loadActiveScoutRules } from "@/lib/scoutRules";
import { runOutcomeChecks } from "@/lib/watchToSale";
import { MULTI_COPY } from "@/lib/multiCopyListing";

type Edition = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | number | null;
  language: string | null;
  isbn_13: string | null;
  publisher: string | null;
  printing_number: number | null;
  edition_statement: string | null;
  variant_name: string | null;
};

function text(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function positiveNumber(value: unknown) {
  const number = typeof value === "number" ? value : Number(text(value));
  return Number.isFinite(number) && number > 0 ? number : null;
}
function nonNegativeNumber(value: unknown) {
  if (value === null || value === undefined || text(value) === "") return null;
  const number = typeof value === "number" ? value : Number(text(value));
  return Number.isFinite(number) && number >= 0 ? number : null;
}
function positiveInteger(value: unknown) {
  const number = typeof value === "number" ? value : Number(text(value));
  return Number.isInteger(number) && number > 0 ? number : null;
}
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && date <= new Date();
}
function validUrl(value: string) {
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:"; } catch { return false; }
}

async function exactEdition(id: string) {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("manga_editions")
    .select("id,title,series,volume_number,language,isbn_13,publisher,printing_number,edition_statement,variant_name")
    .eq("id", id).eq("is_verified", true).maybeSingle();
  if (error) throw new Error("The selected RAR edition could not be checked.");
  return (data as Edition | null) ?? null;
}

export async function GET(request: Request) {
  if (!(await isStaffRequest(request))) return Response.json({ error: "Staff credentials are required." }, { status: 401 });
  const url = new URL(request.url);
  const query = text(url.searchParams.get("q"));
  const editionId = text(url.searchParams.get("editionId"));
  const listingUrl = text(url.searchParams.get("listingUrl"));
  const admin = getSupabaseAdmin();

  if (listingUrl) {
    if (!validUrl(listingUrl)) return Response.json({ error: "Paste a valid eBay item link." }, { status: 400 });
    const itemId = extractEbayLegacyItemId(listingUrl);
    if (!itemId) return Response.json({ error: "RAR could not read an eBay item ID from that link." }, { status: 400 });
    try {
      const evidence = await getSubmittedEbaySaleEvidence(itemId, ebayMarketplaceFromUrl(listingUrl));
      if (evidence.state === "active") {
        return Response.json({ error: "eBay says this listing is still active, so it cannot be added as a completed sale.", evidence }, { status: 409 });
      }
      if (evidence.state === "completed_unsold") {
        return Response.json({ error: "eBay says this listing ended without a sale.", evidence }, { status: 422 });
      }
      if (evidence.state !== "completed_sold") {
        return Response.json({ error: evidence.detail || "eBay could not confirm this as a completed sale. Use manual entry only if you can see the evidence yourself.", evidence }, { status: 422 });
      }
      return Response.json({ evidence });
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : "eBay could not load this listing." }, { status: 502 });
    }
  }

  if (editionId) {
    const [edition, sourceResult] = await Promise.all([
      exactEdition(editionId),
      admin.from("sources").select("id,name").eq("is_active", true).order("name"),
    ]);
    if (!edition) return Response.json({ error: "Choose a verified RAR edition before approving a sale." }, { status: 404 });
    if (sourceResult.error) return Response.json({ error: "Sale sources could not be loaded." }, { status: 500 });
    return Response.json({ edition, sources: sourceResult.data ?? [] });
  }

  const [{ data: sources, error: sourceError }, editionResult] = await Promise.all([
    admin.from("sources").select("id,name").eq("is_active", true).order("name"),
    query.length >= 2 ? admin.from("manga_editions").select("id,title,series,volume_number,language,isbn_13,publisher,printing_number,edition_statement,variant_name")
      .ilike("title", `%${query.replace(/[\\%_]/g, "\\$&")}%`)
      .eq("is_verified", true).order("title").limit(10)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (sourceError || editionResult.error) return Response.json({ error: "Approved-listing details could not be loaded." }, { status: 500 });
  return Response.json({ editions: editionResult.data ?? [], sources: sources ?? [] });
}

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) return Response.json({ error: "Staff credentials are required." }, { status: 401 });
  let payload: Record<string, unknown>;
  try { payload = await request.json() as Record<string, unknown>; } catch { return Response.json({ error: "Send valid submitted sale evidence." }, { status: 400 }); }

  const action = text(payload.action) || "approve";

  if (action === "lookup_batch") {
    const submittedUrls = Array.isArray(payload.listingUrls)
      ? payload.listingUrls.map(text).filter(Boolean)
      : [];
    const uniqueListings = [...new Map(submittedUrls.map((listingUrl) => {
      const itemId = validUrl(listingUrl) ? extractEbayLegacyItemId(listingUrl) : null;
      return [itemId || listingUrl, { listingUrl, itemId }];
    })).values()];

    if (!uniqueListings.length) return Response.json({ error: "Paste at least one valid eBay item link." }, { status: 400 });
    if (uniqueListings.length > 25) return Response.json({ error: "Prepare no more than 25 unique eBay links at once." }, { status: 400 });

    const results: Array<Record<string, unknown>> = [];
    for (let index = 0; index < uniqueListings.length; index += 3) {
      const chunk = uniqueListings.slice(index, index + 3);
      const chunkResults = await Promise.all(chunk.map(async ({ listingUrl, itemId }) => {
        if (!validUrl(listingUrl) || !itemId) {
          return { listingUrl, error: "RAR could not read an eBay item ID from this link." };
        }
        try {
          const evidence = await getSubmittedEbaySaleEvidence(itemId, ebayMarketplaceFromUrl(listingUrl));
          if (evidence.state === "active") return { listingUrl, itemId, evidence, error: "eBay still reports this listing as active." };
          if (evidence.state === "completed_unsold") return { listingUrl, itemId, evidence, error: "eBay reports that this listing ended without a sale." };
          if (evidence.state !== "completed_sold") return { listingUrl, itemId, evidence, error: evidence.detail || "eBay could not confirm this completed sale." };
          return { listingUrl, itemId, evidence };
        } catch (error) {
          return { listingUrl, itemId, error: error instanceof Error ? error.message : "eBay could not load this listing." };
        }
      }));
      results.push(...chunkResults);
    }
    return Response.json({ results });
  }

  // Links from any series, no edition chosen: eBay says what each listing is,
  // RAR works out the edition, queues it as a lead, and gives it eBay's check
  // at once so it lands in Fast review. Nothing is verified here.
  if (action === "queue_links") {
    const submittedUrls = Array.isArray(payload.listingUrls) ? payload.listingUrls.map(text).filter(Boolean) : [];
    const unique = [...new Map(submittedUrls.map((listingUrl) => {
      const itemId = validUrl(listingUrl) ? extractEbayLegacyItemId(listingUrl) : null;
      return [itemId || listingUrl, { listingUrl, itemId }];
    })).values()];
    if (!unique.length) return Response.json({ error: "Paste at least one valid eBay item link." }, { status: 400 });
    if (unique.length > 25) return Response.json({ error: "Send no more than 25 links at once." }, { status: 400 });
    const admin = getSupabaseAdmin();
    // Supabase returns at most 1,000 rows a request and the catalogue is past
    // that, so read it in pages; otherwise newer editions (e.g. Fairy Tail)
    // were silently missing and their listings could never match.
    const loadCatalogue = async () => {
      const rows: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await admin.from("manga_editions")
          .select("id,title,series,volume_number,language,isbn_13,publisher,format,printing_number,edition_statement,variant_name,collectible_type")
          .eq("is_verified", true).order("id").range(from, from + 999);
        if (error) return { data: null, error };
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) return { data: rows, error: null };
      }
    };
    const [{ data: editionRows, error: editionError }, { data: source }, rules] = await Promise.all([
      loadCatalogue(),
      admin.from("sources").select("id").eq("name", "eBay Sold").maybeSingle(),
      loadActiveScoutRules(admin),
    ]);
    if (editionError || !editionRows?.length || !source?.id) return Response.json({ error: "RAR could not load its catalogue. Nothing was queued." }, { status: 503 });
    const editions = editionRows as unknown as IntakeEdition[];
    const label = (edition: IntakeEdition) => `${edition.title ?? edition.series}${edition.language ? ` · ${edition.language}` : ""}`;

    type LinkResult = { listingUrl: string; title?: string; edition?: string; outcomeId?: string; note: string; status: "queued" | "known" | "skipped" };
    const results: LinkResult[] = [];
    for (let index = 0; index < unique.length; index += 3) {
      results.push(...await Promise.all(unique.slice(index, index + 3).map(async ({ listingUrl, itemId }): Promise<LinkResult> => {
        if (!itemId) return { listingUrl, status: "skipped", note: "Not an eBay item link." };
        try {
          const marketplace = ebayMarketplaceFromUrl(listingUrl);
          const evidence = await getSubmittedEbaySaleEvidence(itemId, marketplace);
          // A listing selling several copies (often still live, "54 sold") has no
          // single price or date in eBay's item record. It is queued anyway for a
          // person to read one sale off eBay's purchase history page: one record,
          // so one big seller cannot flatten a chart.
          const sold = evidence.quantitySold ?? 0;
          const multiCopy = sold > 1 || (evidence.state === "active" && sold > 0);
          if (!multiCopy && evidence.state === "active") return { listingUrl, title: evidence.title, status: "skipped", note: "Still live on eBay." };
          if (evidence.state === "completed_unsold") return { listingUrl, title: evidence.title, status: "skipped", note: "Ended without selling." };
          if (!multiCopy && evidence.state !== "completed_sold") return { listingUrl, title: evidence.title, status: "skipped", note: evidence.detail || "eBay couldn't confirm a sale." };
          // The same eBay item reached through another country's site has a
          // different marketplace, so the unique key alone misses it.
          const [{ data: seenOutcome }, { data: seenSale }] = await Promise.all([
            admin.from("listing_outcomes").select("id,status,reviewed_by,reviewed_at").eq("external_id", itemId).order("reviewed_at", { ascending: true, nullsFirst: true }).limit(1),
            admin.from("price_observations").select("id").or(`external_id.eq.${itemId},external_id.like.v1|${itemId}|*`).limit(1),
          ]);
          if (seenSale?.length) return { listingUrl, title: evidence.title, status: "known", note: "This sale is already logged in RAR." };
          if (seenOutcome?.length) {
            // Say where it actually is, so the reviewer can find it.
            const seen = seenOutcome[0] as { status: string; reviewed_by: string | null; reviewed_at: string | null };
            const closedAs: Record<string, string> = { inaccessible: "can't verify", unsold: "not sold", review_complete: "denied", active: "still live", ambiguous: "price unknown" };
            const note = seen.reviewed_by
              ? `Already decided${seen.reviewed_at ? ` on ${new Date(seen.reviewed_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}${closedAs[seen.status] ? ` (${closedAs[seen.status]})` : ""}${/auto/i.test(seen.reviewed_by) ? " by RAR's filters" : ""}. Ask to reopen it if that was wrong.`
              : seen.status === "ended_pending_check" ? "Already queued: waiting for eBay's check, then it appears in Fast review."
              : seen.status === "active" ? "Already queued: eBay still shows it live, so RAR checks it again later."
              : "Already in Fast review.";
            return { listingUrl, title: evidence.title, status: "known", note };
          }
          const match = identifyPastedListing({ title: evidence.title, itemSpecifics: evidence.itemSpecifics }, editions);
          if (match.kind === "none") return { listingUrl, title: evidence.title, status: "skipped", note: `Couldn't tell the edition: ${match.why}.` };
          const row = buildTitleSearchOutcomeRow({
            itemId, url: listingUrl, title: evidence.title,
            endedAt: evidence.soldAt?.slice(0, 10) ?? null, soldPrice: evidence.soldPrice, soldCurrency: evidence.soldCurrency,
            isBestOfferAccepted: evidence.bestOffer || null, buyingFormat: evidence.buyingFormat, fullResThumbnailUrl: evidence.imageUrls[0] ?? null,
          }, match.edition, rules, source.id as string);
          const nowIso = new Date().toISOString();
          const insert = {
            ...row,
            buying_format: evidence.buyingFormat,
            scheduled_end_at: evidence.soldAt ?? nowIso,
            next_check_at: null,
            original_snapshot: { provider: "staff_pasted_link", matched_by: match.how, item: { itemId, url: listingUrl, title: evidence.title, itemSpecifics: evidence.itemSpecifics } },
            outcome_reason: `Pasted by staff on Add sale; RAR matched it to this edition by ${match.how === "isbn" ? "the ISBN eBay lists" : "series and volume in the title"}. Not verified: eBay's check and a reviewer decide.`,
            outcome_provider: "Staff pasted link",
            ...(multiCopy ? {
              status: "ambiguous",
              sold_price: null,
              sold_at: null,
              buying_format: `${evidence.buyingFormat || "FIXED_PRICE"},${MULTI_COPY}`,
              original_snapshot: { provider: "staff_pasted_link", matched_by: match.how, multi_copy: { quantity_sold: sold, still_live: evidence.state === "active" }, item: { itemId, url: listingUrl, title: evidence.title, itemSpecifics: evidence.itemSpecifics } },
              outcome_reason: `Multi-copy listing: eBay reports ${sold} sold${evidence.state === "active" ? " and it is still live" : ""}. Its item record has no per-sale price or date, so a reviewer reads the most recent sale off eBay's purchase history page and records that one sale. Not verified.`,
            } : {}),
          };
          const { data: inserted, error } = await admin.from("listing_outcomes")
            .upsert(insert, { onConflict: "marketplace,external_id", ignoreDuplicates: true }).select("id");
          if (error) return { listingUrl, title: evidence.title, status: "skipped", note: "Couldn't be saved." };
          if (!inserted?.length) return { listingUrl, title: evidence.title, edition: label(match.edition), status: "known", note: "Already in RAR." };
          // Multi-copy rows skip eBay's immediate check: it would read the
          // listing's asking price as if it were one sale.
          return { listingUrl, title: evidence.title, edition: label(match.edition), outcomeId: multiCopy ? undefined : inserted[0].id as string, status: "queued", note: multiCopy ? `Multi-copy (${sold} sold): record one sale from its purchase history in Fast review.` : "" };
        } catch (error) {
          return { listingUrl, status: "skipped", note: error instanceof Error ? error.message : "eBay couldn't load this listing." };
        }
      })));
    }
    const ids = results.flatMap((result) => result.outcomeId ? [result.outcomeId] : []);
    if (ids.length) {
      try { await runOutcomeChecks(admin, ids.length, undefined, { outcomeIds: ids, immediateFirstCheck: true }); }
      catch { /* Leads are saved; the morning check picks them up. */ }
    }
    return Response.json({ ok: true, results: results.map((result) => ({ ...result, outcomeId: undefined })) });
  }

  const editionId = text(payload.editionId);
  const sourceId = text(payload.sourceId);
  const sourceListingUrl = text(payload.sourceListingUrl);
  const listingTitle = text(payload.listingTitle);
  const submittedText = text(payload.submittedText).slice(0, 20_000);
  const suppliedExternalId = text(payload.externalId);
  const reviewer = text(payload.reviewer);
  const intakeNotes = text(payload.intakeNotes).slice(0, 2_000);

  if (!editionId || !sourceId || !sourceListingUrl || !listingTitle || !reviewer) {
    return Response.json({ error: "Choose the exact edition and source, then provide the listing link, title, and reviewer." }, { status: 400 });
  }
  if (!validUrl(sourceListingUrl)) return Response.json({ error: "The original completed-listing link must be a valid URL." }, { status: 400 });

  try {
    const admin = getSupabaseAdmin();
    const [edition, sourceResult] = await Promise.all([
      exactEdition(editionId),
      admin.from("sources").select("id,name").eq("id", sourceId).eq("is_active", true).maybeSingle(),
    ]);
    if (!edition) return Response.json({ error: "Choose a verified RAR edition." }, { status: 400 });
    if (sourceResult.error || !sourceResult.data) return Response.json({ error: "Choose an active marketplace source." }, { status: 400 });

    const sourceName = text(sourceResult.data.name);
    const externalId = suppliedExternalId || (sourceName === "eBay Sold" ? extractEbayLegacyItemId(sourceListingUrl) : "");
    if (!externalId) return Response.json({ error: "Add the marketplace listing ID. For eBay, RAR reads it from the item link." }, { status: 400 });

    const detectionText = `${listingTitle}\n${submittedText}`;
    const gradingDetection = detectGrading(detectionText);
    const bestOfferDetected = detectsBestOffer(detectionText);
    const detectorOutput = { grading: gradingDetection, bestOfferDetected };
    const submittedPayload = {
      raw_submitted_text: submittedText || null,
      supplied_fields: {
        source_listing_url: sourceListingUrl,
        external_id: externalId,
        listing_title: listingTitle,
      },
    };

    if (action === "reject") {
      const rejectionReason = text(payload.rejectionReason);
      const { data, error } = await admin.rpc("reject_submitted_sale", {
        p_edition_id: edition.id,
        p_source_id: sourceId,
        p_source_listing_url: sourceListingUrl,
        p_external_id: externalId,
        p_listing_title: listingTitle,
        p_reason_label: rejectionReason,
        p_submitted_payload: submittedPayload,
        p_detector_output: detectorOutput,
        p_decision_notes: intakeNotes,
        p_reviewed_by: reviewer,
      });
      if (error) return Response.json({ error: error.message }, { status: 400 });
      return Response.json({ rejected: true, intakeDecisionId: data });
    }

    if (action !== "approve" || payload.humanConfirmed !== true) {
      return Response.json({ error: "Confirm that you personally inspected this completed sale and exact edition." }, { status: 400 });
    }

    const soldDate = text(payload.soldDate);
    const salePrice = positiveNumber(payload.salePrice);
    const shippingPrice = nonNegativeNumber(payload.shippingPrice);
    const quantity = positiveInteger(payload.quantity);
    const currency = text(payload.currency).toUpperCase();
    const saleType = text(payload.saleType) || "unknown";
    const printClassification = text(payload.printClassification) || "printing_not_identified";
    const printingProofUrl = text(payload.printingProofUrl);
    // eBay now exposes the accepted Best Offer price on the working original
    // sold page, so that page is both the primary source and price proof. An
    // explicit URL remains accepted for older/non-eBay imports.
    const priceCorroborationUrl = text(payload.priceCorroborationUrl) || (saleType === "best_offer" ? sourceListingUrl : "");
    const knownPrintingNumberText = text(payload.knownPrintingNumber);
    const knownPrintingNumber = knownPrintingNumberText ? positiveInteger(knownPrintingNumberText) : null;
    const isGraded = payload.isGraded === true;
    const gradingCompany = isGraded ? text(payload.gradingCompany).toUpperCase() : "";
    const gradeLabel = isGraded ? text(payload.gradeLabel) : "";

    if (!validDate(soldDate)) return Response.json({ error: "Enter the completed sale date." }, { status: 400 });
    if (salePrice === null) return Response.json({ error: "Enter the item price that was actually paid, excluding delivery." }, { status: 400 });
    if (shippingPrice === null && text(payload.shippingPrice)) return Response.json({ error: "Delivery must be zero or a positive amount." }, { status: 400 });
    if (quantity === null) return Response.json({ error: "Quantity must be at least one." }, { status: 400 });
    if (!/^[A-Z]{3}$/.test(currency)) return Response.json({ error: "Use a three-letter currency such as GBP, USD, or JPY." }, { status: 400 });
    if (!(["auction", "best_offer", "fixed_price", "unknown"] as string[]).includes(saleType)) return Response.json({ error: "Choose a recognised sale type." }, { status: 400 });
    if (!(["printing_not_identified", "known_later_print", "first_print_proven"] as string[]).includes(printClassification)) return Response.json({ error: "Choose a recognised print classification." }, { status: 400 });
    if (isGraded && (!gradingCompany || !gradeLabel)) return Response.json({ error: "Confirm both the grading company and exact grade." }, { status: 400 });
    if (printClassification === "first_print_proven" && (!printingProofUrl || !validUrl(printingProofUrl))) return Response.json({ error: "A proven first print requires a direct copyright-page proof URL." }, { status: 400 });
    if (printingProofUrl && !validUrl(printingProofUrl)) return Response.json({ error: "Printing proof must be a valid URL." }, { status: 400 });
    if (saleType === "best_offer" && (!priceCorroborationUrl || !validUrl(priceCorroborationUrl))) return Response.json({ error: "Best Offer sales require a working source page that shows the accepted price." }, { status: 400 });
    if (priceCorroborationUrl && !validUrl(priceCorroborationUrl)) return Response.json({ error: "Price corroboration must be a valid URL." }, { status: 400 });
    if (knownPrintingNumberText && knownPrintingNumber === null) return Response.json({ error: "Known printing number must be a positive whole number." }, { status: 400 });

    const confirmedOutput = {
      sold_date: soldDate,
      sale_price: salePrice,
      currency,
      shipping_price: shippingPrice,
      quantity,
      sale_type: saleType,
      grading_company: gradingCompany || null,
      grade_label: gradeLabel || null,
      print_classification: printClassification,
      printing_proof_url: printingProofUrl || null,
      price_corroboration_url: priceCorroborationUrl || null,
    };
    const enrichedPayload = {
      ...submittedPayload,
      selected_edition: edition,
      confirmed_fields: confirmedOutput,
      human_corrections: {
        grading: gradingDetection.isGraded !== isGraded || gradingDetection.company !== gradingCompany || gradingDetection.grade !== gradeLabel,
        best_offer: bestOfferDetected !== (saleType === "best_offer"),
      },
    };

    const { data: observationId, error } = await admin.rpc("approve_submitted_sale", {
      p_edition_id: edition.id,
      p_source_id: sourceId,
      p_source_listing_url: sourceListingUrl,
      p_external_id: externalId,
      p_listing_title: listingTitle,
      p_sold_date: soldDate,
      p_sale_price: salePrice,
      p_currency: currency,
      p_shipping_price: shippingPrice,
      p_quantity: quantity,
      p_sale_type: saleType,
      p_grading_company: gradingCompany || null,
      p_grade_label: gradeLabel || null,
      p_print_classification: printClassification,
      p_printing_proof_url: printingProofUrl || null,
      p_known_printing_number: knownPrintingNumber,
      p_price_corroboration_url: priceCorroborationUrl || null,
      p_submitted_payload: enrichedPayload,
      p_detector_output: detectorOutput,
      p_decision_notes: intakeNotes,
      p_reviewed_by: reviewer,
    });
    if (error) {
      const status = error.message.includes("already exists") ? 409 : 400;
      return Response.json({ error: error.message }, { status });
    }

    try {
      const run = await ensureProfileAndRunForEdition(admin, {
        edition,
        sourceId,
        checkedBy: reviewer,
        candidateCount: 1,
        notes: `Automatically recorded from approved completed-sale submission ${externalId}.`,
      });
      await admin.from("price_observations").update({ collection_run_id: run.id }).eq("id", observationId);
    } catch {
      // The verified sale is already safely committed. Its intake-decision
      // audit remains authoritative if optional collection-run enrichment is unavailable.
    }
    try { await snapshotHoldersOfEdition(admin, edition.id); } catch { /* The evidence transaction already succeeded. */ }
    return Response.json({ observationId, verified: true, classified: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "The approved listing could not be saved." }, { status: 400 });
  }
}
