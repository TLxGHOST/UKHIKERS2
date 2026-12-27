import { randomUUID } from "node:crypto";
import Redis from "ioredis";

let client;
export function startCatalogCache() {
  if (!process.env.REDIS_URL || client) return;
  const prefix = process.env.REDIS_KEY_PREFIX || "ukhikers:" + (process.env.NODE_ENV || "development");
  client = new Redis(process.env.REDIS_URL, {
    keyPrefix: prefix + ":catalog:v1:",
    connectTimeout: 1000,
    commandTimeout: 350,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    retryStrategy: attempts => Math.min(attempts * 500, 10000),
  });
  let warned = false;
  client.on("error", () => {
    if (!warned) console.warn("Redis unavailable. Catalog reads will use MongoDB.");
    warned = true;
  });
  client.on("ready", () => { warned = false; console.log("Redis catalog cache ready"); });
}

// A reader finishing after a catalog edit can only populate the old generation.
export async function readCatalog(key, load, redis = client) {
  let cacheKey;
  if (redis?.status === "ready") {
    try {
      let version = await redis.get("generation");
      if (!version) {
        await redis.set("generation", randomUUID(), "NX");
        version = await redis.get("generation");
      }
      if (version) {
        cacheKey = version + ":" + key;
        const cached = await redis.get(cacheKey);
        if (cached !== null) return { value: JSON.parse(cached), status: "HIT" };
      }
    } catch { cacheKey = undefined; }
  }
  const value = await load();
  if (cacheKey && value !== null) {
    try {
      await redis.set(cacheKey, JSON.stringify(value), "EX", 60);
      return { value, status: "MISS" };
    } catch { /* Serve the database result when a cache write fails. */ }
  }
  return { value, status: "BYPASS" };
}

export async function invalidateCatalog(redis = client) {
  if (redis?.status !== "ready") return;
  try { await redis.set("generation", randomUUID()); }
  catch { console.warn("Catalog cache invalidation unavailable. Entries expire within 60 seconds."); }
}
