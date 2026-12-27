import { readDetails } from "./invoiceDetails.js";
import { randomUUID } from "node:crypto";

import Invoice from "../models/Invoice.js";

const finiteAmount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
};

export async function issueBookingInvoice(booking, adminId, draft) {
  const existing = await Invoice.findOne({ bookingId: booking._id });
  if (existing) return { invoice: existing, existing: true };
  const totalAmount = finiteAmount(booking.totalAmount);
  const amountPaid = finiteAmount(booking.amountPaid ?? 0);
  const amountRemaining = finiteAmount(booking.amountRemaining ?? Math.max(0, (totalAmount ?? 0) - (amountPaid ?? 0)));

  if (totalAmount === null || amountPaid === null || amountRemaining === null) {
    throw Object.assign(Error("Booking has invalid amount data."), {status:422});
  }

  const trekName =
    booking.trekId?.title ||
    booking.trekId?.name ||
    booking.slotId?.trekName ||
    "Trek booking";
  const trekDate = booking.slotId?.date ? new Date(booking.slotId.date) : null;

  let details;
  try {
    details = readDetails(draft?.items !== undefined ? draft : {
      duration:booking.trekId?.duration || "",
      items: [{ description: trekName, qty: 1, rate: totalAmount }]
    }, totalAmount).details;
  } catch (error) {
    throw Object.assign(error, {status:422});
  }
  if (booking.pricing?.discountPercent) {
    details.catalogDiscount = (Math.round(booking.pricing.basePrice*100) - Math.round(booking.pricing.unitPrice*100)) * booking.persons / 100;
  }
  const invoiceNumber = `UKH-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;

  try {
    const invoice = await Invoice.create({
        invoiceNumber, details,
        bookingId: booking._id,
        generatedBy: adminId, issuedByPayment: !adminId,
        customer: {
          name: booking.name || "Customer",
          email: booking.email || "",
          phone: booking.phone || ""
        },
        trek: {
          name: String(trekName),
          date: trekDate && !Number.isNaN(trekDate.getTime()) ? trekDate : null,
          persons: Number(booking.persons || 1)
        },
        amounts: {
          currency: "INR",
          totalAmount,
          amountPaidAtGeneration: amountPaid,
          amountRemainingAtGeneration: amountRemaining
        },
        paymentStatusAtGeneration: booking.paymentStatus || "pending",
        bookingStatusAtGeneration: booking.bookingStatus || "pending"
    });
    return { invoice, existing: false };
  } catch (error) {
    if (error.code !== 11000) throw error;
    const invoice = await Invoice.findOne({ bookingId: booking._id });
    if (!invoice) throw error;
    return { invoice, existing: true };
  }
}
