import { pageQuery, pageRows } from "../utils/pagination.js";
import mongoose from "mongoose";
import crypto from "crypto";
import { deliverPaidInvoice } from "../utils/paidInvoice.js";
import Booking from "../models/Booking.js";
import TrekSlot from "../models/TrekSlot.js";
import Payment from "../models/Payment.js";
import PaymentOrder from "../models/PaymentOrder.js";
import razorpay from "../config/razorpay.js";
import transporter from "../config/email.js";
import { paymentReceiptEmail } from "../utils/emailTemplates.js";

const validId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
const validAmount = (value) => Number.isFinite(Number(value)) && Number(value) > 0;

const sendPaymentReceipt = async (bookingId) => {
  if (!process.env.EMAIL_USER) return;
  try {
    const booking = await Booking.findById(bookingId).populate("trekId").populate("slotId");
    if (!booking?.email || !booking.trekId) return;
    await transporter.sendMail({
      from: `"UK Hikers" <${process.env.EMAIL_FROM || process.env.EMAIL_USER}>`,
      to: booking.email,
      subject: `Payment Receipt - ${booking.trekId.title}`,
      html: paymentReceiptEmail(booking, booking.trekId),
    });
  } catch (error) {
    console.error("Payment receipt email failed:", error.message);
  }
};

export const addPayment = async (req, res) => {
  const { bookingId, amount, paymentMethod } = req.body || {};
  const value = Number(amount);
  if (!validId(bookingId)) return res.status(400).json({ success: false, message: "Invalid booking ID" });
  if (!validAmount(value)) return res.status(400).json({ success: false, message: "Amount must be positive" });
  if (!Number.isFinite(value * 100) || Math.abs(Math.round(value * 100) - value * 100) > 0.000001) {
    return res.status(400).json({ success: false, message: "Amount must not have more than two decimal places" });
  }
  if (!["cash", "upi"].includes(paymentMethod)) {
    return res.status(400).json({ success: false, message: "Manual entries support cash or UPI only. Razorpay payments must be verified through checkout." });
  }

  const session = await mongoose.startSession();
  let updatedBooking = null;
  let failure = null;
  try {
    await session.withTransaction(async () => {
      failure = null;
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) {
        failure = { status: 404, message: "Booking not found" };
        throw new Error("MANUAL_PAYMENT_ABORT");
      }
      if (booking.bookingStatus !== "approved") {
        failure = { status: 409, message: "Payment can be recorded only after admin approval." };
        throw new Error("MANUAL_PAYMENT_ABORT");
      }
      const remaining = Number(booking.amountRemaining);
      if (!Number.isFinite(remaining) || remaining <= 0 || value > remaining + 0.000001) {
        failure = { status: 400, message: "Amount exceeds the remaining booking balance" };
        throw new Error("MANUAL_PAYMENT_ABORT");
      }

      const update = await Booking.findOneAndUpdate(
        { _id: bookingId, bookingStatus: "approved", amountRemaining: { $gte: value } },
        [
          { $set: {
            amountPaid: { $add: [{ $ifNull: ["$amountPaid", 0] }, value] },
            amountRemaining: { $subtract: ["$amountRemaining", value] },
          } },
          { $set: {
            paymentStatus: { $cond: [{ $lte: ["$amountRemaining", 0.000001] }, "paid", "partial"] },
            amountRemaining: { $cond: [{ $lte: ["$amountRemaining", 0.000001] }, 0, "$amountRemaining"] },
          } },
        ],
        { new: true, session, updatePipeline: true }
      );
      if (!update) {
        failure = { status: 409, message: "Booking balance changed; refresh and try again." };
        throw new Error("MANUAL_PAYMENT_ABORT");
      }
      const type = value >= remaining - 0.000001
        ? (Number(booking.amountPaid || 0) > 0 ? "remaining" : "full")
        : (Number(booking.amountPaid || 0) > 0 ? "remaining" : "advance");
      await Payment.create([{
        bookingId,
        amount: value,
        paymentType: type,
        paymentMethod,
        status: "success",
      }], { session });
      updatedBooking = update;
    });
    if (failure) return res.status(failure.status).json({ success: false, message: failure.message });
    return res.json({ success: true, booking: updatedBooking });
  } catch (error) {
    if (!failure) console.error("Manual payment transaction failed:", error);
    if (failure) return res.status(failure.status).json({ success: false, message: failure.message });
    return res.status(500).json({ success: false, message: "Payment could not be recorded; no partial balance update was committed." });
  } finally {
    await session.endSession();
  }
};

export const getAllPayments = async (req, res) => {
  try {
    return res.json(pageRows(await pageQuery(Payment.find().populate("bookingId").sort({ createdAt:-1,_id:-1 }),req.paging),req.paging,res));
  } catch (error) {
    console.error("Fetch payments error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch payments" });
  }
};

/* Creates checkout only for an already-approved booking. The client never supplies customer or trek pricing. */
export const createRazorpayOrder = async (req, res) => {
  try {
    const email = req.customer?.email;
    const { bookingId, slotId, name, phone, persons, currency = "INR" } = req.body || {};
    if (currency !== "INR") return res.status(400).json({ success: false, message: "Only INR checkout is supported" });
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ success: false, message: "Online payment is not configured. Please contact support." });
    }

    let data;
    let amount;
    if (bookingId) {
      if (!validId(bookingId)) return res.status(400).json({ success: false, message: "A valid booking ID is required" });
      const booking = await Booking.findById(bookingId).populate("slotId").populate("trekId");
      if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
      if (booking.bookingStatus !== "approved") return res.status(409).json({ success: false, message: "Payment is available only after admin approval." });
      amount = Number(booking.amountRemaining);
      if (!Number.isFinite(amount) || amount <= 0) return res.status(409).json({ success: false, message: "This booking has no outstanding balance." });
      data = { slotId: booking.slotId._id, trekId: booking.trekId._id, name: booking.name, email: booking.email, phone: booking.phone, persons: booking.persons, totalAmount: booking.totalAmount, bookingId: booking._id };
    } else {
      const count = Number(persons);
      if (!validId(slotId) || typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100 ||
          typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
          typeof phone !== "string" || !/^[6-9]\d{9}$/.test(phone.trim()) ||
          !Number.isInteger(count) || count < 1 || count > 20) {
        return res.status(400).json({ success: false, message: "Please provide valid trek, contact and person details." });
      }
      const slot = await TrekSlot.findById(slotId).populate("trekId");
      if (!slot?.trekId) return res.status(404).json({ success: false, message: "Trek date not found" });
      if (Number(slot.totalSeats) - Number(slot.bookedSeats || 0) < count) {
        return res.status(409).json({ success: false, message: "Not enough seats are currently available. Please choose another date or reduce the group size." });
      }
      const price = slot.trekId.pricing.unitPrice;
      if (req.body.quotedUnitPrice !== undefined && req.body.quotedUnitPrice !== price)
        return res.status(409).json({ message: "The trek price changed. Refresh to review the current price." });
      amount = Math.round(price * 100) * count / 100;
      if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) < 100 || Math.abs(Math.round(amount * 100) - amount * 100) > 0.000001) {
        return res.status(409).json({ success: false, message: "The trek price is not configured correctly." });
      }
      data = { pricing: slot.trekId.pricing, slotId: slot._id, trekId: slot.trekId._id, name: name.trim(), email: email.trim().toLowerCase(), phone: phone.trim(), persons: count, totalAmount: amount, bookingId: null };
    }

    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100), currency: "INR",
      receipt: `ukh_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`,
      notes: { slotId: String(data.slotId), trekId: String(data.trekId), bookingId: data.bookingId ? String(data.bookingId) : "new_full_payment" },
    });
    await PaymentOrder.create({
      pricing: data.pricing,
      customerId: req.customer?._id,
      orderId: order.id, slotId: data.slotId, trekId: data.trekId,
      name: data.name, email: data.email, phone: data.phone, persons: data.persons,
      totalAmount: data.totalAmount, amountPaise: order.amount, currency: order.currency,
      holdId: null, bookingId: data.bookingId,
    });
    return res.status(201).json({
      success: true, keyId: process.env.RAZORPAY_KEY_ID,
      order: { id: order.id, amount: order.amount, currency: order.currency },
      booking: data.bookingId ? { _id: data.bookingId, totalAmount: data.totalAmount, amountRemaining: amount } : null,
    });
  } catch (error) {
    console.error("Razorpay order error:", error);
    return res.status(502).json({ success: false, message: "Unable to start payment. Please try again." });
  }
};

export const verifyRazorpayPayment = async (req, res) => {
  let checkout;
  try {
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
    if (![orderId, paymentId, signature].every((value) => typeof value === "string" && value.length > 0)) {
      return res.status(400).json({ success: false, message: "Missing payment verification details" });
    }

    checkout = await PaymentOrder.findOne({ orderId });
    if (!checkout) return res.status(404).json({ success: false, message: "Checkout order not found" });
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) return res.status(503).json({ success: false, message: "Payment verification is not configured" });
    const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
    const expectedBuf = Buffer.from(expected, "utf8");
    const signatureBuf = Buffer.from(signature, "utf8");
    if (expectedBuf.length !== signatureBuf.length || !crypto.timingSafeEqual(expectedBuf, signatureBuf)) {
      return res.status(400).json({ success: false, message: "Invalid payment signature" });
    }

    // Do not return booking data for an idempotent retry until the Razorpay signature is verified.
    if (checkout.status === "completed" && checkout.bookingId) {
      if (checkout.paymentId && checkout.paymentId !== paymentId) {
        return res.status(409).json({ success: false, message: "This order was already completed with a different payment ID." });
      }
      const booking = await Booking.findById(checkout.bookingId).populate("trekId").populate("slotId");
      if (booking) return res.json({ success: true, booking, invoiceEmail:await deliverPaidInvoice(booking), alreadyProcessed: true });
    }

    const [gatewayOrder, gatewayPayment] = await Promise.all([
      razorpay.orders.fetch(orderId),
      razorpay.payments.fetch(paymentId),
    ]);
    if (gatewayOrder.id !== checkout.orderId || gatewayPayment.order_id !== checkout.orderId ||
        Number(gatewayOrder.amount) !== Number(checkout.amountPaise) || Number(gatewayPayment.amount) !== Number(checkout.amountPaise) ||
        gatewayOrder.currency !== checkout.currency || gatewayPayment.currency !== checkout.currency ||
        gatewayPayment.status !== "captured") {
      return res.status(400).json({ success: false, message: "Payment is not captured for the expected order and amount. If money was deducted, contact support." });
    }

    const paid = Number(checkout.amountPaise) / 100;
    const session = await mongoose.startSession();
    let finalBookingId = null;
    let alreadyProcessed = false;
    let failure = null;
    try {
      await session.withTransaction(async () => {
        failure = null;
        const order = await PaymentOrder.findById(checkout._id).session(session);
        if (!order) {
          failure = { status: 404, message: "Checkout order not found" };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }
        if (order.status === "completed" && order.bookingId) {
          if (order.paymentId && order.paymentId !== paymentId) {
            failure = { status: 409, message: "This order was already completed with a different payment ID." };
            throw new Error("PAYMENT_FINALIZATION_ABORT");
          }
          finalBookingId = order.bookingId;
          alreadyProcessed = true;
          return;
        }
        if (order.paymentId && order.paymentId !== paymentId) {
          failure = { status: 409, message: "This checkout is associated with a different payment ID." };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }
        if (!["pending", "processing"].includes(order.status)) {
          failure = { status: 409, message: "This checkout cannot be processed in its current state." };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }
        if (!order.bookingId) {
          const slot = await TrekSlot.findOneAndUpdate(
            { _id: order.slotId, $expr: { $gte: [{ $subtract: ["$totalSeats", "$bookedSeats"] }, order.persons] } },
            { $inc: { bookedSeats: order.persons } },
            { new: true, session }
          );
          if (!slot) {
            failure = { status: 409, message: "Payment was captured, but seats were no longer available. Do not pay again. Contact UK Hikers support with payment ID: " + paymentId };
            throw new Error("PAYMENT_FINALIZATION_ABORT");
          }
          const created = await Booking.create([{
            pricing: order.pricing,
            customerId: order.customerId,
            name: order.name, email: order.email, phone: order.phone,
            persons: order.persons, slotId: order.slotId, trekId: order.trekId,
            totalAmount: order.totalAmount, amountPaid: paid, amountRemaining: 0,
            paymentStatus: "paid", bookingStatus: "approved",
          }], { session });
          const booking = created[0];
          await Payment.create([{
            bookingId: booking._id, amount: paid, paymentType: "full",
            paymentMethod: "razorpay", transactionId: paymentId, status: "success",
          }], { session });
          const orderUpdate = await PaymentOrder.updateOne(
            { _id: order._id, status: { $in: ["pending", "processing"] }, bookingId: null },
            { $set: { status: "completed", bookingId: booking._id, paymentId } },
            { session }
          );
          if (orderUpdate.modifiedCount !== 1) {
            failure = { status: 409, message: "Payment was captured but booking finalization needs support. Keep payment ID: " + paymentId };
            throw new Error("PAYMENT_FINALIZATION_ABORT");
          }
          finalBookingId = booking._id;
          return;
        }

        const booking = await Booking.findById(order.bookingId).session(session);
        if (!booking) {
          failure = { status: 404, message: "The booking linked to this checkout no longer exists. Contact support with your payment ID." };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }
        if (booking.bookingStatus !== "approved") {
          failure = { status: 409, message: "Payment cannot be applied because this booking is not approved. Contact support with your payment ID." };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }
        if (String(booking.slotId) !== String(order.slotId) || String(booking.trekId) !== String(order.trekId) ||
            Number(booking.persons) !== Number(order.persons)) {
          failure = { status: 409, message: "Checkout details do not match the approved booking. Contact support with your payment ID." };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }
        const remaining = Number(booking.amountRemaining);
        if (!Number.isFinite(remaining) || remaining <= 0 || paid > remaining + 0.000001) {
          failure = { status: 409, message: "The captured payment exceeds the current outstanding balance. Do not retry; contact support with your payment ID." };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }

        const updatedBooking = await Booking.findOneAndUpdate(
          { _id: booking._id, bookingStatus: "approved", amountRemaining: { $gte: paid } },
          [
            { $set: {
              amountPaid: { $add: [{ $ifNull: ["$amountPaid", 0] }, paid] },
              amountRemaining: { $subtract: ["$amountRemaining", paid] },
            } },
            { $set: {
              paymentStatus: { $cond: [{ $lte: ["$amountRemaining", 0.000001] }, "paid", "partial"] },
              amountRemaining: { $cond: [{ $lte: ["$amountRemaining", 0.000001] }, 0, "$amountRemaining"] },
            } },
          ],
          { new: true, session, updatePipeline: true }
        );
        if (!updatedBooking) {
          failure = { status: 409, message: "Booking balance changed during payment processing. Contact support with your payment ID." };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }

        const paymentType = paid >= remaining - 0.000001
          ? (Number(booking.amountPaid || 0) > 0 ? "remaining" : "full")
          : (Number(booking.amountPaid || 0) > 0 ? "remaining" : "advance");
        await Payment.create([{
          bookingId: booking._id,
          amount: paid,
          paymentType,
          paymentMethod: "razorpay",
          transactionId: paymentId,
          status: "success",
        }], { session });

        const orderUpdate = await PaymentOrder.updateOne(
          { _id: order._id, status: { $in: ["pending", "processing"] } },
          { $set: { status: "completed", bookingId: booking._id, paymentId } },
          { session }
        );
        if (orderUpdate.modifiedCount !== 1) {
          failure = { status: 409, message: "Checkout status changed during finalization. Contact support with your payment ID." };
          throw new Error("PAYMENT_FINALIZATION_ABORT");
        }
        finalBookingId = booking._id;
      });
    } catch (error) {
      if (!failure) console.error("Payment finalization transaction failed:", error);
      if (failure) return res.status(failure.status).json({ success: false, message: failure.message });
      return res.status(500).json({ success: false, message: "Payment was captured but could not be finalized safely. Keep your payment ID and contact support; do not pay again." });
    } finally {
      await session.endSession();
    }

    const booking = await Booking.findById(finalBookingId).populate("trekId").populate("slotId");
    if (!booking) return res.status(500).json({ success: false, message: "Payment was recorded but booking details could not be loaded. Contact support." });
    if (!alreadyProcessed) await sendPaymentReceipt(booking._id);
    return res.json({ success: true, message: alreadyProcessed ? "Payment was already processed" : "Payment verified and existing booking updated", booking, invoiceEmail:await deliverPaidInvoice(booking), alreadyProcessed });
  } catch (error) {
    console.error("Razorpay verification failed:", error);
    return res.status(502).json({ success: false, message: "Unable to verify payment right now. If money was deducted, keep your payment ID and contact support before retrying." });
  }
};
