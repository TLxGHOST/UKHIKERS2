import { issueBookingInvoice } from "../utils/issueBookingInvoice.js";
import Booking from "../models/Booking.js";
import Invoice from "../models/Invoice.js";

export const generateBookingInvoice = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate("trekId")
      .populate("slotId");

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    if (booking.bookingStatus !== "approved") {
      return res.status(409).json({ success: false, message: "Invoices can only be generated after a booking is approved." });
    }
    if ((!booking.approvalEmailSentAt && booking.paymentStatus !== "paid")) {
      return res.status(409).json({ success: false, message: "The approval email must be sent successfully before an invoice can be issued. Retry the approval email first." });
    }

    const result = await issueBookingInvoice(booking, req.user.id, req.body);
    return res.status(result.existing ? 200 : 201).json({success:true,...result});
  } catch (error) {
    if (error.status === 422) return res.status(422).json({message:error.message});
    console.error("Invoice generation failed:", error);
    return res.status(500).json({ success: false, message: "Failed to generate invoice" });
  }
};

export const getBookingInvoice = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).select("bookingStatus paymentStatus approvalEmailSentAt");
    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }
    if (booking.bookingStatus !== "approved" || (!booking.approvalEmailSentAt && booking.paymentStatus !== "paid")) {
      return res.status(404).json({ success: false, message: "Invoice is available only after approval and successful confirmation email delivery" });
    }

    const invoice = await Invoice.findOne({ bookingId: booking._id });
    if (!invoice) {
      return res.status(404).json({ success: false, message: "No invoice has been generated for this booking" });
    }
    return res.json({ success: true, invoice });
  } catch (error) {
    console.error("Invoice retrieval failed:", error);
    return res.status(500).json({ success: false, message: "Failed to retrieve invoice" });
  }
};
