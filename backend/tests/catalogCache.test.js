import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import { readCatalog, invalidateCatalog } from "../config/catalogCache.js";

test("MongoDB results and errors propagate when Redis is unavailable", async () => {
  const offline = { status: "reconnecting" };
  const broken = { status: "ready", get: async () => { throw Error("disconnected"); } };
  for (const redis of [offline, broken]) {
    assert.deepEqual(await readCatalog("list", async () => [], redis), {value:[],status:"BYPASS"});
    await assert.rejects(readCatalog("list", async () => { throw Error("database offline"); }, redis), /database offline/);
  }
});

test("Redis hits, expiry, invalidation and concurrent edits", {skip: !process.env.TEST_REDIS_URL}, async () => {
  const prefix = "ukhikers:test:" + randomUUID() + ":";
  const redis = new Redis(process.env.TEST_REDIS_URL, {
    keyPrefix:prefix, lazyConnect:true, retryStrategy:()=>null, connectTimeout:2000
  });
  try {
    await redis.connect();
    let price = 100;
    const load = async () => ({price});
    assert.equal((await readCatalog("list", load, redis)).status, "MISS");
    assert.deepEqual(await readCatalog("list", load, redis), {value:{price:100},status:"HIT"});
    const generation = await redis.get("generation");
    const ttl = await redis.ttl(generation + ":list");
    assert(ttl > 0 && ttl <= 60);
    await readCatalog("trek:1", load, redis);
    let finish, started;
    const loading = new Promise(resolve=>{started=resolve;});
    const slowRead = readCatalog("trek:2", ()=>{started();return new Promise(resolve=>{finish=resolve;});},redis);
    await loading;
    price = 80;
    await invalidateCatalog(redis);
    finish({price:100}); await slowRead;
    for (const key of ["list","trek:1","trek:2"]) {
      assert.deepEqual(await readCatalog(key,load,redis),{value:{price:80},status:"MISS"});
    }
    assert.equal((await readCatalog("absent", async()=>null, redis)).status,"BYPASS");
  } finally {
    if (redis.status === "ready") await redis.del("generation");
    redis.disconnect();
  }
});
