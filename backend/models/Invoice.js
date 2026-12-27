import mongoose from "mongoose";

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true, unique: true, immutable: true },
  details: {
    discountPercent: Number, billDiscount: Number, catalogDiscount: Number,
    items: [{ trekId: mongoose.Schema.Types.ObjectId, basePrice: Number, description: String, qty: Number, rate: Number }],
    address: String, dueDate: String, travelEnd: String, duration: String, vehicle: String,
    inclusions: String, exclusions: String, notes: String
  },
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Booking",
    required: true,
    unique: true,
    immutable: true
  },
  emailedAt: Date,
  mailClaimedAt: Date,
  issuedByPayment: {type:Boolean, default:false},
  generatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Admin",
    required: function () { return !this.issuedByPayment; },
    immutable: true
  },
  generatedAt: { type: Date, required: true, default: Date.now, immutable: true },
  customer: {
    name: { type: String, required: true, immutable: true },
    email: { type: String, required: true, immutable: true },
    phone: { type: String, default: "", immutable: true }
  },
  trek: {
    name: { type: String, required: true, immutable: true },
    date: { type: Date, default: null, immutable: true },
    persons: { type: Number, required: true, immutable: true }
  },
  amounts: {
    currency: { type: String, required: true, default: "INR", immutable: true },
    totalAmount: { type: Number, required: true, immutable: true },
    amountPaidAtGeneration: { type: Number, required: true, immutable: true },
    amountRemainingAtGeneration: { type: Number, required: true, immutable: true }
  },
  paymentStatusAtGeneration: { type: String, required: true, immutable: true },
  bookingStatusAtGeneration: { type: String, required: true, immutable: true }
}, { timestamps: true });

const manualSchema = invoiceSchema.clone();
manualSchema.remove("bookingId");
export const ManualInvoice = mongoose.model("ManualInvoice", manualSchema);

export default mongoose.model("Invoice", invoiceSchema);
