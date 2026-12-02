import { query } from "./database";
import { sendAdminEmail } from "./mailer";

export type PaidOrderKind = "product" | "service" | "consultation" | "package";

type PaidItem = {
  name?: string;
  amount?: number;
  quantity?: number;
};

function money(value: unknown) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "₦0";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amount);
}

function kindLabel(kind: PaidOrderKind) {
  if (kind === "consultation") return "consultation";
  if (kind === "package") return "package";
  if (kind === "service") return "service booking";
  return "product order";
}

async function customerSummary(customerId?: string) {
  if (!customerId) return { name: "Customer", email: "" };
  try {
    const { rows } = await query<{ fname?: string; lname?: string; email?: string }>(
      `SELECT fname, lname, email FROM users WHERE id::text = $1 LIMIT 1`,
      [customerId],
    );
    const row = rows[0];
    const name = [row?.fname, row?.lname].filter(Boolean).join(" ").trim();
    return {
      name: name || "Customer",
      email: String(row?.email || ""),
    };
  } catch {
    return { name: "Customer", email: "" };
  }
}

export async function notifyAdminsOfPayment(payload: {
  kind: PaidOrderKind;
  customerId?: string;
  reference?: string;
  amount?: number;
  scheduledAt?: string;
  items?: PaidItem[];
}) {
  try {
    const customer = await customerSummary(payload.customerId);
    const kind = kindLabel(payload.kind);
    const items = (payload.items || []).filter((item) => item.name);
    const itemLines = items.length
      ? items
          .map((item) => {
            const qty = Number(item.quantity) > 1 ? ` x${item.quantity}` : "";
            const price = item.amount != null ? ` — ${money(item.amount)}` : "";
            return `• ${item.name}${qty}${price}`;
          })
          .join("\n")
      : "• Details are in the admin dashboard.";
    const itemHtml = items.length
      ? `<ul>${items
          .map((item) => {
            const qty = Number(item.quantity) > 1 ? ` × ${item.quantity}` : "";
            const price = item.amount != null ? ` — ${money(item.amount)}` : "";
            return `<li>${item.name}${qty}${price}</li>`;
          })
          .join("")}</ul>`
      : "<p>Open the admin dashboard for the full record.</p>";

    const scheduled = payload.scheduledAt
      ? new Date(payload.scheduledAt).toLocaleString("en-NG", {
          timeZone: "Africa/Lagos",
          dateStyle: "full",
          timeStyle: "short",
        })
      : "";

    const subject = `Paid ${kind} — ${customer.name}${payload.amount ? ` (${money(payload.amount)})` : ""}`;
    const text = [
      `A ${kind} has been paid on DeSkinCulture.`,
      "",
      `Customer: ${customer.name}${customer.email ? ` <${customer.email}>` : ""}`,
      payload.amount != null ? `Amount: ${money(payload.amount)}` : "",
      payload.reference ? `Reference: ${payload.reference}` : "",
      scheduled ? `Scheduled: ${scheduled}` : "",
      "",
      "Items:",
      itemLines,
    ]
      .filter(Boolean)
      .join("\n");

    const html = `
      <div style="font-family:Arial,sans-serif;color:#172019;line-height:1.5">
        <h2 style="color:#278a3d;margin:0 0 12px">Paid ${kind}</h2>
        <p>A customer just completed payment on DeSkinCulture.</p>
        <p>
          <strong>Customer:</strong> ${customer.name}${customer.email ? ` &lt;${customer.email}&gt;` : ""}<br/>
          ${payload.amount != null ? `<strong>Amount:</strong> ${money(payload.amount)}<br/>` : ""}
          ${payload.reference ? `<strong>Reference:</strong> ${payload.reference}<br/>` : ""}
          ${scheduled ? `<strong>Scheduled:</strong> ${scheduled}<br/>` : ""}
        </p>
        ${itemHtml}
      </div>
    `;

    await sendAdminEmail({ subject, text, html });
  } catch (error) {
    console.error("Could not email admins about a paid order", error);
  }
}
