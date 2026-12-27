import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import express from "express";
import compression from "compression";
import blogs from "../routes/blogRoutes.js";
import slots from "../routes/slotRoutes.js";
import Blog from "../models/Blog.js";
import Slot from "../models/TrekSlot.js";
import {enableQueryCounting,logRequestQueries} from "../middleware/queryLog.js";

test("catalog pagination, compression and admin trek query comparison", {skip:!process.env.TEST_MONGO_URL}, async () => {
  // A fresh, randomly named database keeps this fixture separate from application records.
  await mongoose.connect(process.env.TEST_MONGO_URL,{dbName:"ukhikers_bench_"+randomUUID().replaceAll("-","")});
  const app=express();
  enableQueryCounting();
  app.use(logRequestQueries,compression());
  app.use("/blogs",blogs); app.use("/slots",slots);
  const server=app.listen(0,"127.0.0.1");
  try {
    await new Promise(r=>server.once("listening",r));
    const get=(path,options)=>fetch("http://127.0.0.1:"+server.address().port+path,options);
    const treks=await Blog.insertMany(Array.from({length:12},(_,i)=>({title:"Trail "+i,price:1000})));
    await Slot.insertMany(treks.map(trek=>({trekId:trek._id,date:new Date(),totalSeats:8})));

    console.log("BEFORE: catalog followed by a separate departure request for each trek");
    const catalog=(await (await get("/blogs")).json()).data;
    const before=await Promise.all(catalog.map(async t=>(await (await get("/slots/trek/"+t._id)).json()).data));
    console.log("AFTER: the same catalog and departures fetched by page");
    const [catalogPage,slotPage]=await Promise.all([get("/blogs?limit=100"),get("/slots?trekRefs=id&limit=100")]);
    assert.deepEqual((await catalogPage.json()).data,catalog);
    const after=(await slotPage.json()).data;
    assert.deepEqual(after.map(s=>s._id).sort(),before.flat().map(s=>s._id).sort());

    await Blog.insertMany(Array.from({length:100},(_,i)=>({title:"Extra trail "+i,price:1000})));
    for(const encoding of ["br","gzip"]){
      const first=await get("/blogs?limit=900",{headers:{"Accept-Encoding":encoding}});
      assert.equal(first.headers.get("content-encoding"),encoding);
      assert.equal(first.headers.get("x-page-size"),"100"); assert.equal(first.headers.get("x-has-more"),"true");
      const firstRows=(await first.json()).data;assert.equal(firstRows.length,100);
      const last=await get("/blogs?page=2&limit=100");
      assert.equal(last.headers.get("x-has-more"),"false");
      const lastRows=(await last.json()).data;assert.equal(lastRows.length,12);
      assert.equal(new Set([...firstRows,...lastRows].map(r=>r._id)).size,112);
    }
    assert.equal((await get("/blogs?limit=-1")).status,400);
  } finally {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
