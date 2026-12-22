import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema({

  pricing: { basePrice: Number, discountPercent: Number, unitPrice: Number },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  name: String,
  email: String,
  phone: String,

  persons: Number,

  trekId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Blog"
  },

  slotId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "TrekSlot"
  },

  // 💰 PAYMENT SYSTEM
  totalAmount: Number,

  amountPaid: {
    type: Number,
    default: 0
  },

  amountRemaining: Number,

  paymentStatus: {
    type: String,
    enum: ["pending", "partial", "paid"],
    default: "pending"
  },

  bookingStatus: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending"
  },

  // Set only after the approval email is accepted by the SMTP server.
  approvalEmailSentAt: {
    type: Date,
    default: null
  }

}, { timestamps: true });

bookingSchema.index({ customerId: 1, createdAt: -1 });

export default mongoose.model("Booking", bookingSchema);