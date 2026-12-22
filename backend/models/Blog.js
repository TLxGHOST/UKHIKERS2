import { trekPricing } from "../utils/trekPricing.js";
import mongoose from "mongoose";

const BlogSchema = new mongoose.Schema({
  title: String,
  excerpt: String,
  imageUrl: String,

  price: { type: Number, min: 1 },
  discountPercent: { type: Number, default: 0, min: 0, max: 99, validate: Number.isInteger },
  duration: String,
  difficulty: String,
  location: String,

  tags: [String],

  content: [{ type: Object }]
});

BlogSchema.virtual("pricing").get(function () { return trekPricing(this); });
BlogSchema.set("toJSON", { virtuals: true });

export default mongoose.model("Blog", BlogSchema);