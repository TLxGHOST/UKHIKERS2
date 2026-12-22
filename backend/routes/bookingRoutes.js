import express from "express";
import {
  createBooking,
  checkAvailability,
  holdSeats,
  releaseHold
} from "../controllers/bookingController.js";
import { lookupBooking } from "../controllers/bookingStatusController.js";
import { optionalCustomer } from "../middleware/userAuthMiddleware.js";

const router = express.Router();

router.post("/", optionalCustomer, createBooking);
router.get("/check-availability/:slotId", checkAvailability);
router.post("/hold-seats", holdSeats);
router.post("/release-hold", releaseHold);
router.post("/lookup", lookupBooking);
export default router;