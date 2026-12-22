import Booking from "../models/Booking.js";
import Blog from "../models/Blog.js";
import express from "express";
import mongoose from "mongoose";
import Invoice, { ManualInvoice } from "../models/Invoice.js";
import { protect, authorize } from "../middleware/authMiddleware.js";
import { readDetails } from "../utils/invoiceDetails.js";
import { invoicePdf } from "../utils/invoicePdf.js";
import transporter from "../config/email.js";

const router = express.Router();
const staff = authorize("manager", "super_admin");
router.use(protect, authorize("viewer", "manager", "super_admin"));
router.get("/", async (req, res) => {
  const [bookings, manual] = await Promise.all([Invoice.find().lean(), ManualInvoice.find().lean()]);
  res.set("Cache-Control", "no-store").json([...bookings, ...manual].sort((a,b) => b.generatedAt - a.generatedAt));
});
async function priceDraft(body) {
  const snapshot = readDetails(body);
  const ids = body.items.map(item=>item.trekId).filter(Boolean);
  if (!ids.length) return snapshot;
  const treks = await Blog.find({ _id: { $in: ids } }).select("price discountPercent title");
  const catalog = new Map(treks.map(trek=>[String(trek._id),trek]));
  let savings = 0;
  body.items.forEach((item,index)=>{
    if (!item.trekId) return;
    const trek = catalog.get(item.trekId);
    if (!trek || trek.pricing.unitPrice !== item.rate || trek.title !== item.description)
      throw Error("Website trek details changed. Reopen the invoice and select the current package.");
    snapshot.details.items[index].trekId = trek._id;
    snapshot.details.items[index].basePrice = trek.price;
    savings += (Math.round(trek.price*100)-Math.round(item.rate*100))*item.qty;
  });
  snapshot.details.catalogDiscount = savings/100;
  return snapshot;
}
router.post("/preview", staff, async (req, res) => {
  const body = req.body || {};
  let snapshot;
  try {
    if (body.bookingId) {
      const booking = await Booking.findById(body.bookingId).select("totalAmount pricing persons");
      if (!booking) return res.status(404).json({ message: "Booking unavailable." });
      snapshot = readDetails(body, booking.totalAmount);
      if (booking.pricing?.discountPercent) {
        snapshot.details.catalogDiscount = (Math.round(booking.pricing.basePrice * 100) -
          Math.round(booking.pricing.unitPrice * 100)) * booking.persons / 100;
      }
    } else snapshot = await priceDraft(body);
  }
  catch (error) { return res.status(422).json({ message: error.message }); }
  const { total, details } = snapshot;
  if (!Number.isFinite(body.paid) || body.paid < 0 || body.paid > total ||
      !Number.isInteger(body.persons) || body.persons < 1 ||
      (body.date && !validDate(body.date))) return res.status(422).json({ message: "Check dates, advance and participants." });
  const text = key => typeof body[key] === "string" ? body[key].slice(0,250) : "";
  const buffer = await invoicePdf({ invoiceNumber: "DRAFT", generatedAt: new Date(), details,
    customer: { name: text("name"), email: text("email"), phone: text("phone") },
    trek: { name: text("trek"), date: body.date, persons: body.persons },
    amounts: { totalAmount: total, amountPaidAtGeneration: body.paid, amountRemainingAtGeneration: total-body.paid } });
  res.set("Cache-Control","no-store").type("application/pdf").send(buffer);
});
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}
router.post("/manual", staff, async (req, res) => {
  const body = req.body || {};
  let snapshot;
  try {
    snapshot = await priceDraft(body);
  } catch (error) { return res.status(422).json({ message: error.message }); }
  const { details, total } = snapshot;
  if (total <= 0) return res.status(422).json({ message: "Enter a positive invoice amount." });
  const { name, email, phone, persons, trek, paid, date, requestId } = body;
  if (![name, email, trek].every(v => typeof v === "string" && v.trim() && v.length <= 250) ||
    !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || typeof phone !== "string" || phone.length > 40 ||
    !Number.isInteger(persons) || persons < 1 || !Number.isFinite(paid) || paid < 0 || paid > total ||
    (date && !validDate(date)) ||
    typeof requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(requestId)) {
    return res.status(422).json({ message: "Check the customer details, participants, departure and advance." });
  }
  const invoiceNumber = "UKH-M-" + requestId.toUpperCase();
  const invoice = { invoiceNumber, details, generatedBy: req.user.id, customer: { name, email, phone },
    trek: { name: trek, persons, date: date || null }, amounts: { currency: "INR", totalAmount: total,
      amountPaidAtGeneration: paid, amountRemainingAtGeneration: Math.round((total-paid)*100)/100 },
    paymentStatusAtGeneration: paid === total ? "paid" : paid ? "partial" : "pending", bookingStatusAtGeneration: "manual" };
  try { return res.status(201).json(await ManualInvoice.create(invoice)); }
  catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await ManualInvoice.findOne({ invoiceNumber, generatedBy: req.user.id });
    if (existing) return res.json(existing);
    return res.status(409).json({ message: "Invoice reference already used." });
  }
});
async function loadInvoice(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(404);
  req.invoice = await Invoice.findById(req.params.id).lean() || await ManualInvoice.findById(req.params.id).lean();
  if (!req.invoice) return res.sendStatus(404);
  next();
}
export async function downloadInvoice(req, res) {
  const buffer = await invoicePdf(req.invoice);
  res.set("Cache-Control","no-store").attachment(req.invoice.invoiceNumber + ".pdf").send(buffer);
}
router.get("/:id/pdf", loadInvoice, downloadInvoice);
router.post("/:id/email", staff, loadInvoice, async (req, res) => {
  const invoice = req.invoice;
  await transporter.sendMail({ from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to: { name: invoice.customer.name, address: invoice.customer.email }, subject: "UK Hikers invoice " + invoice.invoiceNumber,
    text: "Please find your UK Hikers invoice attached.", attachments: [{ filename: invoice.invoiceNumber + ".pdf", content: await invoicePdf(invoice) }] });
  res.json({ message: "Invoice submitted for email delivery." });
});
export default router;
