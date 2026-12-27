export const MAX_PAGE_SIZE = 100;
export function pagination(req, res, next) {
  const { page = "1", limit = "25" } = req.query;
  if (![page, limit].every(value => typeof value === "string" && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)))) {
    return res.status(400).json({ message: "page and limit must be positive whole numbers." });
  }
  const size = Math.min(Number(limit), MAX_PAGE_SIZE);
  const offset = (Number(page) - 1) * size;
  if (!Number.isSafeInteger(offset)) return res.status(400).json({message:"Page offset is too large."});
  req.paging = { page:Number(page), size, offset };
  next();
}

export function pageQuery(query, {offset,size}) {
  return query.skip(offset).limit(size + 1);
}

export function pageRows(rows, {page,size}, res) {
  res.set({"X-Page":String(page), "X-Page-Size":String(size), "X-Has-More":String(rows.length > size)});
  return rows.slice(0,size);
}
