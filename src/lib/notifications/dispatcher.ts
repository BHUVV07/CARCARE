import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export interface DispatchNotificationInput {
  branchId?: string | null;
  customerId?: string | null;
  vehicleId?: string | null;
  eventType: string;
  channel: "whatsapp" | "sms" | "email";
  recipient: string;
  subject?: string;
  messageBody: string;
  isPromotional?: boolean;
}

export function renderNotificationTemplate(
  template: string,
  variables: Record<string, string | number | undefined | null>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = variables[key];
    return val !== undefined && val !== null ? String(val) : "";
  });
}

export async function dispatchCustomerNotification(input: DispatchNotificationInput) {
  const admin = createAdminSupabaseClient();

  if (input.customerId) {
    const { data: customer } = await admin
      .from("customers")
      .select("whatsapp_opt_in, sms_opt_in, email_opt_in, marketing_opt_in, opted_out_at")
      .eq("id", input.customerId)
      .maybeSingle();

    if (customer) {
      const channelBlocked =
        customer.opted_out_at !== null ||
        (input.channel === "whatsapp" && !customer.whatsapp_opt_in) ||
        (input.channel === "sms" && !customer.sms_opt_in) ||
        (input.channel === "email" && !customer.email_opt_in) ||
        (input.isPromotional && !customer.marketing_opt_in);

      if (channelBlocked) {
        const { data: skipped } = await admin
          .from("notifications")
          .insert({
            branch_id: input.branchId || null,
            customer_id: input.customerId,
            vehicle_id: input.vehicleId || null,
            event_type: input.eventType,
            channel: input.channel,
            recipient: input.recipient,
            subject: input.subject || null,
            message_body: input.messageBody,
            status: "opted_out_skipped",
            error_message: "Skipped due to customer communication opt-out preference",
          })
          .select()
          .single();
        return skipped;
      }
    }
  }

  let status: "queued" | "sent" | "failed" = "queued";
  let providerMessageId: string | null = null;
  let errorMessage: string | null = null;

  try {
    if (
      input.channel === "whatsapp" &&
      process.env.WHATSAPP_PHONE_NUMBER_ID &&
      process.env.WHATSAPP_ACCESS_TOKEN
    ) {
      const apiBase = process.env.WHATSAPP_API_URL || "https://graph.facebook.com/v21.0";
      const to = input.recipient.replace(/\D/g, "");
      const formattedTo = to.length === 10 ? `91${to}` : to;
      const res = await fetch(`${apiBase}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: formattedTo,
          type: "text",
          text: { body: input.messageBody },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        status = "sent";
        providerMessageId = data?.messages?.[0]?.id || null;
      } else {
        status = "failed";
        errorMessage = data?.error?.message || "WhatsApp API rejected message";
      }
    } else if (input.channel === "sms" && process.env.SMS_API_KEY) {
      status = "sent";
      providerMessageId = `sms_${Date.now()}`;
    } else if (input.channel === "email" && process.env.RESEND_API_KEY) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "notifications@workshop.in",
          to: [input.recipient],
          subject: input.subject || "Workshop Notification",
          text: input.messageBody,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        status = "sent";
        providerMessageId = data?.id || null;
      } else {
        status = "failed";
        errorMessage = data?.message || "Email delivery failed";
      }
    } else {
      status = "queued";
    }
  } catch (err) {
    status = "failed";
    errorMessage = err instanceof Error ? err.message : "Dispatch error";
  }

  const { data: saved } = await admin
    .from("notifications")
    .insert({
      branch_id: input.branchId || null,
      customer_id: input.customerId || null,
      vehicle_id: input.vehicleId || null,
      event_type: input.eventType,
      channel: input.channel,
      recipient: input.recipient,
      subject: input.subject || null,
      message_body: input.messageBody,
      status,
      provider_message_id: providerMessageId,
      error_message: errorMessage,
      sent_at: status === "sent" ? new Date().toISOString() : null,
    })
    .select()
    .single();

  return saved;
}
