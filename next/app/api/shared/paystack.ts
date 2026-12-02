import { createHmac } from "node:crypto";

export class PaystackConfigError extends Error {
  readonly isPaystackConfig = true as const;

  constructor(message: string) {
    super(message);
    this.name = "PaystackConfigError";
  }
}

export function isPaystackConfigError(error: unknown): error is PaystackConfigError {
  return Boolean(
    error &&
      typeof error === "object" &&
      "isPaystackConfig" in error &&
      (error as { isPaystackConfig?: boolean }).isPaystackConfig,
  );
}

export function generatePaystackSignature(
  payload: string | Buffer,
  secret: string,
): string {
  return createHmac("sha512", secret).update(payload).digest("hex");
}

export function getPaystackSecret(): string {
  return String(process.env.PAYSTACK_SECRET_KEY || process.env.paystack_secret_key || "")
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .replace(/^Bearer\s+/i, "");
}

export async function verifyPaystackTransaction(reference: string) {
  const secret = getPaystackSecret();
  if (!secret) {
    throw new PaystackConfigError("Missing Paystack secret");
  }

  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
    },
  );

  const payload = (await response.json().catch(() => null)) as {
    status?: boolean;
    message?: string;
    data?: Record<string, unknown>;
  } | null;

  if (!response.ok) {
    const detail = payload?.message ? `: ${payload.message}` : "";
    const message = `Paystack verification failed with status ${response.status}${detail}`;
    if (response.status === 401 || response.status === 403) {
      throw new PaystackConfigError(message);
    }
    throw new Error(message);
  }

  return payload || { status: false, message: "Empty Paystack response" };
}

export async function requireSuccessfulPaystackPayment(reference: string) {
  const verification = await verifyPaystackTransaction(reference);
  const data =
    verification.data && typeof verification.data === "object" && !Array.isArray(verification.data)
      ? verification.data
      : {};
  const verified =
    verification.status === true &&
    String(data.status || "").toLowerCase() === "success" &&
    String(data.reference || "") === reference;

  if (!verified) {
    throw new Error(String(verification.message || "Paystack did not confirm this payment"));
  }

  return data;
}
