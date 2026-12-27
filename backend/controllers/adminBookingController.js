import { pageQuery, pageRows } from "../utils/pagination.js";
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import TrekSlot from "../models/TrekSlot.js";
import Payment from "../models/Payment.js";
import transporter from "../config/email.js";
import { sendBookingApprovalEmail } from "../utils/bookingConfirmationMailer.js";

const validId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

export const getAllBookings = async (req, res) => {
  try {
    const bookings = await pageQuery(Booking.find()
      .populate("trekId", "title duration")
      .populate("slotId", "date totalSeats bookedSeats")
      .sort({ createdAt: -1, _id:-1 }),req.paging);
    return res.json({ success: true, data: pageRows(bookings,req.paging,res) });
  } catch (error) {
    console.error("Fetch bookings failed:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch bookings" });
  }
};

export const approveBooking = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid booking ID" });

  const session = await mongoose.startSession();
  let approvedBookingId = null;
  let failure = null;
  try {
    await session.withTransaction(async () => {
      failure = null;
      const booking = await Booking.findById(req.params.id).session(session);
      if (!booking) {
        failure = { status: 404, message: "Booking not found" };
        throw new Error("BOOKING_APPROVAL_ABORT");
      }
      if (booking.bookingStatus !== "pending") {
        failure = { status: 409, message: `Only pending bookings can be approved. Current status: ${booking.bookingStatus}.` };
        throw new Error("BOOKING_APPROVAL_ABORT");
      }

      const count = Number(booking.persons);
      if (!Number.isInteger(count) || count < 1) {
        failure = { status: 409, message: "Booking has an invalid person count" };
        throw new Error("BOOKING_APPROVAL_ABORT");
      }

      const slot = await TrekSlot.findOneAndUpdate(
        {
          _id: booking.slotId,
          $expr: {
            $lte: [
              { $add: [{ $ifNull: ["$bookedSeats", 0] }, count] },
              "$totalSeats",
            ],
          },
        },
        { $inc: { bookedSeats: count } },
        { new: true, session }
      );
      if (!slot) {
        const existingSlot = await TrekSlot.findById(booking.slotId).session(session);
        failure = existingSlot
          ? { status: 409, message: "Not enough seats remain to approve this booking. No seats were reserved." }
          : { status: 404, message: "The trek date for this booking no longer exists." };
        throw new Error("BOOKING_APPROVAL_ABORT");
      }

      const update = await Booking.updateOne(
        { _id: booking._id, bookingStatus: "pending" },
        { $set: { bookingStatus: "approved" } },
        { session }
      );
      if (update.modifiedCount !== 1) {
        failure = { status: 409, message: "Booking status changed during approval. Refresh and try again." };
        throw new Error("BOOKING_APPROVAL_ABORT");
      }
      approvedBookingId = booking._id;
    });
  } catch (error) {
    if (!failure) console.error("Booking approval transaction failed:", error);
    if (failure) return res.status(failure.status).json({ success: false, message: failure.message });
    return res.status(500).json({ success: false, message: "Approval failed. No partial seat allocation was committed." });
  } finally {
    await session.endSession();
  }

  try {
    const booking = await Booking.findById(approvedBookingId).populate("trekId").populate("slotId");
    let emailSent = false;
    if (booking) {
      try {
        await sendBookingApprovalEmail(booking, req.user?.id || req.user?._id);
        emailSent = true;
      } catch (emailError) {
        console.error("Approval email delivery failed; admin can retry:", emailError.message);
      }
    }
    return res.json({ success: true, message: emailSent ? "Booking approved, seats reserved, and confirmation email sent" : "Booking approved and seats reserved. Confirmation email was not sent; an admin can retry it.", emailSent, data: booking });
  } catch (error) {
    console.error("Post-approval response failed:", error);
    return res.status(500).json({ success: false, message: "Booking was approved, but its details could not be loaded. Refresh the booking list." });
  }
};


export const resendBookingApprovalEmail = async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid booking ID" });
  }
  try {
    const booking = await Booking.findById(req.params.id).populate("trekId").populate("slotId");
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    if (booking.bookingStatus !== "approved") {
      return res.status(409).json({ success: false, message: "Confirmation email can only be sent for approved bookings." });
    }

    const result = await sendBookingApprovalEmail(booking, req.user?.id || req.user?._id);
    return res.json({
      success: true,
      message: "Booking confirmation email and invoice attachment sent.",
      data: result,
    });
  } catch (error) {
    console.error("Booking confirmation resend failed:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Could not send confirmation email. The booking remains approved; you can retry.",
    });
  }
};

export const rejectBooking = async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid booking ID" });
    const booking = await Booking.findOneAndUpdate(
      { _id: req.params.id, bookingStatus: "pending" },
      { $set: { bookingStatus: "rejected" } },
      { new: true }
    );
    if (!booking) {
      const exists = await Booking.exists({ _id: req.params.id });
      return res.status(exists ? 409 : 404).json({
        success: false,
        message: exists ? "Only pending bookings can be rejected." : "Booking not found",
      });
    }
    return res.json({ success: true, message: "Booking rejected; no seats were reserved." });
  } catch (error) {
    console.error("Booking rejection failed:", error);
    return res.status(500).json({ success: false, message: "Reject failed" });
  }
};

// Legacy staff action: records a cash payment entry and updates the balance atomically.
export const markPaymentComplete = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid booking ID" });
  const session = await mongoose.startSession();
  let updatedBooking = null;
  let failure = null;
  try {
    await session.withTransaction(async () => {
      failure = null;
      const booking = await Booking.findById(req.params.id).session(session);
      if (!booking) {
        failure = { status: 404, message: "Booking not found" };
        throw new Error("MANUAL_PAYMENT_ABORT");
      }
      if (booking.bookingStatus !== "approved") {
        failure = { status: 409, message: "Only approved bookings can have payments recorded." };
        throw new Error("MANUAL_PAYMENT_ABORT");
      }
      const remaining = Number(booking.amountRemaining || 0);
      if (remaining <= 0) {
        updatedBooking = booking;
        return;
      }
      const update = await Booking.updateOne(
        { _id: booking._id, bookingStatus: "approved", amountRemaining: { $gte: remaining } },
        { $set: { amountPaid: Number(booking.amountPaid || 0) + remaining, amountRemaining: 0, paymentStatus: "paid" } },
        { session }
      );
      if (update.modifiedCount !== 1) {
        failure = { status: 409, message: "Booking balance changed; refresh and try again." };
        throw new Error("MANUAL_PAYMENT_ABORT");
      }
      await Payment.create([{
        bookingId: booking._id,
        amount: remaining,
        paymentType: Number(booking.amountPaid || 0) > 0 ? "remaining" : "full",
        paymentMethod: "cash",
        transactionId: `admin-manual-${booking._id}-${new mongoose.Types.ObjectId()}`,
        status: "success",
      }], { session });
      updatedBooking = await Booking.findById(booking._id).session(session);
    });
    if (failure) return res.status(failure.status).json({ success: false, message: failure.message });
    return res.json({ success: true, data: updatedBooking, message: "Payment recorded" });
  } catch (error) {
    if (!failure) console.error("Manual payment transaction failed:", error);
    if (failure) return res.status(failure.status).json({ success: false, message: failure.message });
    return res.status(500).json({ success: false, message: "Payment update failed; no partial balance update was committed." });
  } finally {
    await session.endSession();
  }
};

export const testEmailConfiguration = async (req, res) => {
  const missing = [];
  if (!process.env.EMAIL_HOST) missing.push("EMAIL_HOST");
  if (!process.env.EMAIL_USER) missing.push("EMAIL_USER");
  if (!process.env.EMAIL_PASS) missing.push("EMAIL_PASS");
  if (missing.length) {
    return res.status(503).json({ success: false, message: `Email configuration is incomplete. Missing: ${missing.join(", ")}.` });
  }
  if (!req.user?.email) {
    return res.status(422).json({ success: false, message: "Your admin account has no email address to receive the test." });
  }
  try {
    await transporter.verify();
    const safeName = String(req.user.name || "Admin").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"' : "&quot;" }[c]));
    const info = await transporter.sendMail({
      from: `"UK Hikers" <${process.env.EMAIL_FROM || process.env.EMAIL_USER}>`,
      to: req.user.email,
      subject: "UK Hikers email configuration test",
      text: `Hello ${req.user.name || "Admin"}, the UK Hikers backend successfully sent this SMTP test email.`,
      html: `<div style="font-family:Arial,sans-serif"><h2>UK Hikers email test</h2><p>Hello ${safeName},</p><p>The backend connected to its SMTP service and submitted this test email successfully.</p></div>`,
    });
    console.info("Email configuration test sent", { to: req.user.email, messageId: info.messageId });
    return res.json({ success: true, message: `SMTP connection verified. Test email sent to ${req.user.email}.` });
  } catch (error) {
    console.error("Email configuration test failed:", error);
    return res.status(502).json({ success: false, message: `SMTP test failed (${error.code || error.name || "mail error"}). Check EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS, and EMAIL_FROM; ensure the sender is verified with your email provider.` });
  }
};
