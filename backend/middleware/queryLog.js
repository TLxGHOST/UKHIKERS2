import { AsyncLocalStorage } from "node:async_hooks";
import mongoose from "mongoose";

const requests = new AsyncLocalStorage();
export function enableQueryCounting() {
  mongoose.set("debug", () => {
    const request = requests.getStore();
    if (request) request.queries++;
  });
}
export function logRequestQueries(req, res, next) {
  const state = { queries: 0 };
  res.once("finish", () => {
    console.info(JSON.stringify({ method: req.method, route: req.route?.path ?? "(middleware)",
      path: req.originalUrl.split("?")[0], status: res.statusCode, mongoQueries: state.queries }));
  });
  requests.run(state, next);
}
