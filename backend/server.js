import compression from "compression";
import { enableQueryCounting, logRequestQueries } from "./middleware/queryLog.js";
import express from "express";
import dotenv from "dotenv";

import { frontendCors } from "./middleware/frontendCors.js";

import { startCatalogCache } from "./config/catalogCache.js";
import connectDB from "./config/db.js";
import reviewRoutes from "./routes/reviewRoutes.js";

import blogRoutes from "./routes/blogRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import slotRoutes from "./routes/slotRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import adminBookingRoutes from "./routes/adminBookingRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import invoiceRoutes from "./routes/invoiceRoutes.js";
import userRoutes from "./routes/userRoutes.js";

dotenv.config();

const app = express();

enableQueryCounting();
app.use(logRequestQueries);
app.use(compression({threshold:1024}));
app.use(frontendCors(process.env.FRONTEND_URL));
app.use(express.json());

/* DB */
connectDB();
startCatalogCache();

/* ROUTES */
app.use("/api/blogs", blogRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/slots", slotRoutes);
app.use("/api/admin/invoices", invoiceRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin/bookings", adminBookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/users", userRoutes);
/* Health check for local use and deployment platforms */
app.get("/health", (req, res) => {
  res.status(200).json({ success: true, message: "UK Hikers API is healthy" });
});

app.get("/", (req, res) => {
  res.send("API is running...");
});

/* SERVER */
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});