import api from "./axios";

// These views filter, group or select from a complete collection. Keep each HTTP
// request bounded while preserving their existing cross-page behavior.
export async function getAllPages(url, config = {}) {
  const get = page => api.get(url, { ...config, params: { ...config.params, page, limit: 100 } });
  const first = await get(1);
  let response = first;
  for (let page = 2; response.headers["x-has-more"] === "true"; page++) {
    response = await get(page);
    if (Array.isArray(first.data)) first.data.push(...response.data);
    else if (Array.isArray(first.data.data)) first.data.data.push(...response.data.data);
    else first.data.data.reviews.push(...response.data.data.reviews);
  }
  return first;
}
