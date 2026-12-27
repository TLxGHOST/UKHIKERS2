import { pageQuery, pageRows } from "../utils/pagination.js";
import { pagination } from "../utils/pagination.js";
import express from "express";
import {
  registerUser,
  loginUser,
  getCurrentUser,
  addWishlistItem,
  removeWishlistItem,
  updatePreferences,
} from "../controllers/userController.js";
import { protectUser } from "../middleware/userAuthMiddleware.js";

import Booking from "../models/Booking.js";
import Invoice from "../models/Invoice.js";

import mongoose from "mongoose";
import { downloadInvoice } from "./invoiceRoutes.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/me/bookings", pagination, protectUser, async (req, res) => {
  try {
    const rows = await pageQuery(Booking.find({ customerId: req.customer._id })
      .select("trekId slotId persons bookingStatus paymentStatus totalAmount amountPaid amountRemaining")
      .populate("trekId", "title").populate("slotId", "date").sort({ createdAt: -1,_id:-1 }).lean(),req.paging);
    const bookings = pageRows(rows,req.paging,res);
    const invoices = await Invoice.find({ bookingId: { $in: bookings.map(booking => booking._id) } })
      .select("invoiceNumber trek amounts generatedAt").lean();
    res.set("Cache-Control", "no-store").json({ bookings, invoices });
  } catch {
    res.status(500).json({ message: "Unable to load booking history." });
  }
});
router.get("/me/invoices/:id/pdf", protectUser, async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(404);
  const invoice = await Invoice.findById(req.params.id).lean();
  if (!invoice || !await Booking.exists({ _id: invoice.bookingId, customerId: req.customer._id })) {
    return res.sendStatus(404);
  }
  req.invoice = invoice;
  return downloadInvoice(req, res);
});
router.get("/me", protectUser, getCurrentUser);
router.put("/preferences", protectUser, updatePreferences);
router.post("/wishlist/:trekId", protectUser, addWishlistItem);
router.delete("/wishlist/:trekId", protectUser, removeWishlistItem);

export default router;
