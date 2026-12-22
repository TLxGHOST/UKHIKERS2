import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";

const logo = readFileSync(new URL("../assets/invoice-logo.png", import.meta.url)).toString("base64");
const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);
const money = value => "₹" + Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const datePart = date => date ? new Date(date).toISOString().slice(0,10) : "";
const section = (title, value) => {
  const lines = (value || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return `<div class="heading">${title}</div>` + (lines.length
    ? `<ul>${lines.map(line => "<li>" + escape(line) + "</li>").join("")}</ul>`
    : `<div class="empty">No ${title.toLowerCase()}s specified.</div>`);
};

export function invoiceHtml(invoice) {
  const { customer, trek, amounts, details = {} } = invoice;
  const items = details.items || [];
  const packageName = items.map(item => item.description).join(", ") || trek.name;
  const rate = items.length > 1 ? items.map(item => item.description + " – " + money(item.rate) + " × " + item.qty).join("; ")
    : details.billDiscount || details.catalogDiscount
      ? money(items[0]?.rate ?? amounts.totalAmount) + " × " + (items[0]?.qty || 1)
      : money(amounts.totalAmount / (trek.persons || 1)) + " per head";
  const timestamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(invoice.generatedAt));
  const rows = [
    ["Invoice number", invoice.invoiceNumber], ["Number of Person", trek.persons], ["Type of Package", packageName],
    ["Type of Vehicle", details.vehicle || "-"], ["Duration of Trip", details.duration || "-"],
    ["Traveling Start", [datePart(trek.date), details.travelEnd].filter(Boolean).join(" to ") || "-"],
    ["Package of Trip", rate],
    ...(details.catalogDiscount > 0 ? [["Website discount", money(details.catalogDiscount)]] : []),
    ...(details.billDiscount > 0 ? [["Bill discount (" + details.discountPercent + "%)", money(details.billDiscount)]] : []),
    ...(details.billDiscount || details.catalogDiscount ? [["Total after discounts", money(amounts.totalAmount)]] : []), ["Invoice Date & Time", timestamp], ["Advance Submit", money(amounts.amountPaidAtGeneration)],
    ["Yet To pay", money(amounts.amountRemainingAtGeneration)], ["Client Contact", customer.phone || "-"], ["Client Email", customer.email || "-"]
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(invoice.invoiceNumber)}</title>
<style>
body{margin:0;padding:20px;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#111827}
.spacer{text-align:center;font-size:12px;margin-bottom:8px;font-weight:500}
header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;margin-bottom:16px}
.brand{display:flex;gap:12px;align-items:center}.brand img{width:120px;height:auto;object-fit:contain}
.name{font-size:22px;font-weight:700;color:#1E3A8A;letter-spacing:.06em}
.company{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#4B5563;font-weight:600}
.contact{font-size:13px;text-align:right;font-weight:500}
.bar{height:4px;background:linear-gradient(to right,#1D4ED8 0%,#1D4ED8 50%,#111827 50%,#111827 100%);margin-bottom:18px}
.spokesperson{font-weight:700;font-size:18px;margin-bottom:16px;color:#EA580C}.spokesperson span{color:#111827}
.trip{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:10px;row-gap:6px;font-size:14px;margin-bottom:24px;font-weight:500}
.trip div,.notes,li{overflow-wrap:anywhere}.heading{font-weight:700;font-size:16px;color:#EA580C;margin-bottom:6px;break-after:avoid}
.empty{font-size:14px;color:#6B7280;margin-bottom:16px}ul{font-size:14px;margin-bottom:16px;padding-left:18px;font-weight:500}
.notes{font-size:12px;margin-bottom:18px;white-space:pre-line;font-weight:500}
.team{text-align:center;font-size:13px;font-weight:700;color:#EA580C;margin-bottom:8px}
footer{break-inside:avoid}footer .bar{margin-bottom:8px}.foot{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;font-weight:500}
</style></head><body><div class="spacer"><span></span></div>
<header><div class="brand"><img src="data:image/png;base64,${logo}" alt="UK Hikers Logo"><div><div class="name">UK HIKERS</div><div class="company">Company</div></div></div>
<div class="contact"><div>+91 63976 58159</div><div>ukhikers10@gmail.com</div><div>Saraswati Vihar, Ajabpur, Dehradun</div><div>Uttarakhand, India 248121</div></div></header>
<div class="bar"></div><div class="spokesperson">NAME OF SPOKESPERSON : <span>${escape(customer.name)}</span></div>
<div class="trip">${rows.map(([label,value])=>`<div>${label}</div><div>: ${escape(value)}</div>`).join("")}</div>
${section("INCLUSION", details.inclusions)}${section("EXCLUSION", details.exclusions)}
<div class="notes">${escape(details.notes)}</div><footer><div class="team">TEAM OF : ukhikers</div><div class="bar"></div>
<div class="foot"><div>+91 63976 58159</div><div>Saraswati Vihar, Ajabpur, Dehradun</div><div>ukhikers10@gmail.com</div></div></footer></body></html>`;
}

async function browserOptions() {
  if (process.env.CHROME_EXECUTABLE_PATH) return { executablePath: process.env.CHROME_EXECUTABLE_PATH };
  if (process.platform === "linux") return { executablePath: await chromium.executablePath(), args: chromium.args };
  const paths = process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"] :
    [join(process.env.ProgramFiles || "", "Google/Chrome/Application/chrome.exe"),
     join(process.env["ProgramFiles(x86)"] || "", "Microsoft/Edge/Application/msedge.exe")];
  const executablePath = paths.find(path=>existsSync(path));
  if (!executablePath) throw Error("Set CHROME_EXECUTABLE_PATH to a Chromium browser to render invoices.");
  return { executablePath };
}

export async function invoicePdf(invoice) {
  const browser = await puppeteer.launch({ headless: true, ...(await browserOptions()) });
  try {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setContent(invoiceHtml(invoice), { waitUntil: "load" });
    const data = await page.pdf({ format:"A4", printBackground:true, margin:{top:"12mm", right:"12mm", bottom:"12mm", left:"12mm"} });
    return Buffer.from(data);
  } finally { await browser.close(); }
}
