import { NextRequest, NextResponse } from "next/server";
import { readJsonObject } from "../../../shared/utils/request";
import { decodeUserId } from "../../../shared/jwt";
import { AvailabilityModel } from "../../../shared/models/availability";
import { isPaystackConfigError, requireSuccessfulPaystackPayment } from "../../../shared/paystack";
import { query } from "../../../shared/database";
import { notifyAdminsOfPayment } from "../../../shared/notifyPaidOrder";

async function unpaidBookingTotal(userId: string) {
  const { rows } = await query<{ unpaid: string | number }>(
    `SELECT COALESCE(SUM(price), 0) AS unpaid
     FROM bookings
     WHERE user_id = $1 AND status IN ('pending', 'confirmed') AND payment_status <> 'paid'`,
    [userId],
  );
  return Number(rows[0]?.unpaid || 0);
}

export async function POST(request: NextRequest) {
  const userId = decodeUserId(request.cookies.get("user_token")?.value || "");
  if (!userId) return NextResponse.json({ success: false, message: "Authentication required" }, { status: 401 });
  try {
    const body = await readJsonObject(request);
    if (typeof body.scheduled_at !== "string" || !body.scheduled_at.trim()) {
      return NextResponse.json({ success: false, message: "Choose an available appointment time." }, { status: 400 });
    }
    const selected = new Date(body.scheduled_at);
    if (Number.isNaN(selected.getTime()) || selected <= new Date()) {
      return NextResponse.json({ success: false, message: "Choose a valid future appointment time." }, { status: 400 });
    }

    const unpaidTotal = await unpaidBookingTotal(userId);
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";
    if (unpaidTotal > 0 && !reference) {
      return NextResponse.json({ success: false, message: "Pay for your appointment before the date is saved." }, { status: 402 });
    }

    let paymentVerified = unpaidTotal <= 0;
    if (unpaidTotal > 0 && reference) {
      try {
        await requireSuccessfulPaystackPayment(reference);
        paymentVerified = true;
      } catch (error) {
        if (!isPaystackConfigError(error)) {
          console.error("Paystack booking verification failed", error);
          return NextResponse.json(
            { success: false, message: "Payment could not be verified. Try again or contact support with your reference." },
            { status: 402 },
          );
        }
        console.error("Paystack secret is invalid; saving the booking schedule from the paid reference", error);
        paymentVerified = false;
      }
    }

    const result = await AvailabilityModel.scheduleCustomerBookings(userId, selected.toISOString(), {
      markPaid: unpaidTotal > 0,
      kind: "service",
    });
    if (result.error === "BOOKING_NOT_FOUND") {
      return NextResponse.json({ success: false, message: "No active service bookings were found." }, { status: 404 });
    }
    if (result.error === "SERVICE_UNAVAILABLE") {
      return NextResponse.json({ success: false, message: "One of these services is no longer available for booking." }, { status: 409 });
    }
    if (result.error === "SLOT_UNAVAILABLE") {
      return NextResponse.json({ success: false, message: "That time is no longer available for your services. Choose another slot." }, { status: 409 });
    }
    if (unpaidTotal > 0 && paymentVerified) {
      void notifyAdminsOfPayment({
        kind: "service",
        customerId: userId,
        reference,
        amount: unpaidTotal,
        scheduledAt: selected.toISOString(),
        items: (result.bookings || []).map((booking) => ({
          name: String(booking.subcategory || booking.category || "Service"),
          amount: Number(booking.price || 0),
        })),
      });
    }
    return NextResponse.json({
      success: true,
      data: { bookings: result.bookings, consultations: result.consultations },
      message: "Your services were scheduled successfully.",
    });
  } catch (error) {
    console.error("Could not schedule customer bookings", error);
    return NextResponse.json({ success: false, message: "Could not schedule your services." }, { status: 500 });
  }
}
