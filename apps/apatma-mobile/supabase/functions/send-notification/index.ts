import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

interface NotificationPayload {
  organization_id: string;
  tenant_id: string;
  channels: ("WHATSAPP" | "EMAIL" | "SMS" | "PUSH")[];
  type: string; // e.g. "BILL_CREATED", "PAYMENT_RECEIVED"
  title: string;
  body: string;
  data?: Record<string, any>;
  tenant_email?: string;
  tenant_whatsapp?: string;
  tenant_phone?: string;
}

const META_WHATSAPP_TOKEN = Deno.env.get("META_WHATSAPP_TOKEN") || "sandbox_whatsapp_token";
const META_PHONE_NUMBER_ID = Deno.env.get("META_PHONE_NUMBER_ID") || "sandbox_phone_id";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "sandbox_resend_key";
const AFRICAS_TALKING_API_KEY = Deno.env.get("AFRICAS_TALKING_API_KEY") || "sandbox_at_key";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  try {
    const payload: NotificationPayload = await req.json();
    const results: any[] = [];

    for (const channel of payload.channels) {
      let status = "SENT";
      let provider = "MOCK";
      let provider_message_id = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      let error = null;

      if (channel === "WHATSAPP") {
        provider = "META_WHATSAPP";
        if (payload.tenant_whatsapp && META_WHATSAPP_TOKEN !== "sandbox_whatsapp_token") {
          // Live Meta WhatsApp API dispatch
          try {
            const waRes = await fetch(`https://graph.facebook.com/v18.0/${META_PHONE_NUMBER_ID}/messages`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${META_WHATSAPP_TOKEN}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                messaging_product: "whatsapp",
                to: payload.tenant_whatsapp.replace("+", ""),
                type: "text",
                text: { body: `${payload.title}\n\n${payload.body}` },
              }),
            });
            const waData = await waRes.json();
            if (waData.messages && waData.messages[0]) {
              provider_message_id = waData.messages[0].id;
            }
          } catch (e: any) {
            status = "FAILED";
            error = e.message;
          }
        }
      } else if (channel === "EMAIL") {
        provider = "RESEND";
        if (payload.tenant_email && RESEND_API_KEY !== "sandbox_resend_key") {
          try {
            const emailRes = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${RESEND_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: "Apatma Billing <billing@apatma.arenar.com>",
                to: [payload.tenant_email],
                subject: payload.title,
                html: `<div style="font-family: sans-serif; padding: 20px; color: #333;"><h2>${payload.title}</h2><p>${payload.body.replace(/\n/g, "<br>")}</p></div>`,
              }),
            });
            const emailData = await emailRes.json();
            if (emailData.id) {
              provider_message_id = emailData.id;
            }
          } catch (e: any) {
            status = "FAILED";
            error = e.message;
          }
        }
      } else if (channel === "SMS") {
        provider = "AFRICAS_TALKING";
      } else if (channel === "PUSH") {
        provider = "FCM";
      }

      results.push({
        channel,
        provider,
        provider_message_id,
        status,
        error,
        timestamp: new Date().toISOString(),
      });
    }

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 400,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    });
  }
});
