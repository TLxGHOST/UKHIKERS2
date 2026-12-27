import cors from "cors";

export function frontendCors(frontendUrl = "") {
  const allowed = new Set(["http://localhost:5173", "https://ukhikers-2.vercel.app"]);
  for (const entry of frontendUrl.split(",").map(value => value.trim()).filter(Boolean)) {
    const url = new URL(entry);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.hostname.includes("*")) {
      throw new Error("FRONTEND_URL must contain comma-separated HTTP or HTTPS frontend URLs.");
    }
    allowed.add(url.origin);
  }

  const allowRequest = cors({ origin: true, credentials: true, exposedHeaders:["X-Page","X-Page-Size","X-Has-More","X-Catalog-Cache"] });
  return (req, res, next) => {
    const origin = req.get("Origin");
    res.vary("Origin");
    if (!origin) return next();
    if (allowed.has(origin)) return allowRequest(req, res, next);

    // Only log the origin, never headers containing session or account data.
    let host = "(invalid origin)";
    try { host = new URL(origin).origin; } catch { /* Malformed Origin header */ }
    console.warn("CORS rejected browser origin", host);
    return res.status(403).json({ message: "Frontend origin is not allowed." });
  };
}
