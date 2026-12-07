import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { newRfpBlocks, newRfpMessage } from "./slack-message.ts";

// Posts the "new RFP" notice to the team's Slack channel when a person asks. The fit review no longer posts on its own:
// the person who reviews RFPs checks everything first, then sends it.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const COLUMNS =
  "id, title, client_name, status, summary, slack_posted_at, questions_policy, proposal_due_at, proposal_due_has_time, proposal_due_tz, proposal_due_text, questions_due_at, questions_due_has_time, questions_due_tz, questions_due_text, vendor_selection_at, vendor_selection_has_time, vendor_selection_tz, vendor_selection_text";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SLACK_WEBHOOK_URL");
  if (!url) return json({ error: "Slack isn't set up for this project (SLACK_WEBHOOK_URL is not set)." }, 500);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing authorization" }, 401);

  // Runs as the signed-in user, so row-level security applies.
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
  if (userError || !userData.user) return json({ error: "Not signed in" }, 401);

  const { rfp_id, again } = await req.json().catch(() => ({}));
  if (typeof rfp_id !== "string") return json({ error: "rfp_id is required" }, 400);

  const { data: rfp, error } = await supabase.from("rfps").select(COLUMNS).eq("id", rfp_id).single();
  if (error || !rfp) return json({ error: "RFP not found" }, 404);
  if (rfp.slack_posted_at && again !== true) return json({ error: "This RFP was already posted to Slack." }, 409);

  // The notice is built from the fit review's results, so there has to be one.
  const { count } = await supabase.from("rfp_reviews").select("id", { count: "exact", head: true }).eq("rfp_id", rfp_id).eq("status", "complete");
  if (!count) return json({ error: "Run the fit review first. The Slack notice is built from it." }, 409);

  const { data: tagRows } = await supabase.from("rfp_tags").select("tag_values(tag_group, value)").eq("rfp_id", rfp_id);
  const services = ((tagRows ?? []) as unknown as { tag_values: { tag_group: string; value: string } | null }[])
    .flatMap((t) => (t.tag_values?.tag_group === "services" ? [t.tag_values.value] : []))
    .sort((a, b) => a.localeCompare(b));

  const notice = {
    title: String(rfp.title ?? ""),
    clientName: (rfp.client_name as string | null) ?? null,
    services,
    description: (rfp.summary as string | null) || null,
    dates: rfp as never,
    appUrl: Deno.env.get("APP_URL") ?? null,
    rfpId: rfp_id,
  };

  let res: Response;
  try {
    // The blocks give the layout; the plain text is the notification preview and the fallback.
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: newRfpMessage(notice), blocks: newRfpBlocks(notice) }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error("slack post failed", err instanceof Error ? err.message : "unknown");
    return json({ error: "Could not reach Slack. Nothing was posted. Please try again." }, 502);
  }
  if (!res.ok) {
    console.error("slack post failed", res.status);
    return json({ error: "Slack didn't accept the message. Nothing was posted. Check the Slack webhook." }, 502);
  }

  // Posted. Recording it is best effort: the message is already out.
  const { error: recordError } = await supabase.from("rfps").update({ slack_posted_at: new Date().toISOString(), slack_posted_by: userData.user.id }).eq("id", rfp_id);
  if (recordError) console.error("could not record the Slack post", recordError.message);
  return json({ posted: true });
});
