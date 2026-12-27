import { getAllPages } from "../api/getAllPages";
import api from "../api/axios";
import { useEffect, useState } from "react";

const fields = [
  ["name","Customer name"],["email","Email","email"],["phone","Phone / WhatsApp"],
  ["address","Billing address"],["trek","Trip name"],["date","Departure","date"],
  ["persons","Participants","number"],["paid","Advance received (INR)","number"],
  ["travelEnd","Travel end","date"],["dueDate","Due date","date"],["duration","Trip duration"],["vehicle","Vehicle"],
];
const standardTerms = {
  inclusions: [
    "Transport from Rishikesh to Rishikesh.",
    "Accommodation and meals (MAP plan).",
    "Trek guide and basic assistance.",
  ].join("\n"),
  exclusions: [
    "Lunch during travel.",
    "Wildlife sanctuary / forest entry fees.",
    "Any personal expenses.",
    "Remaining amount to be paid at pickup point.",
  ].join("\n"),
  notes: "In case of buffer day (extra day added) in case of emergency obstruction, company charge ₹ 2,000 per head for the extra accommodation and vehicle charge.",
};
export default function InvoiceEditor({ booking, onIssue, onClose, busy }) {
  const [draft, setDraft] = useState(() => ({
    requestId: crypto.randomUUID(), name: booking?.name || "", email: booking?.email || "", phone: booking?.phone || "",
    address:"", trek:booking ? (booking.trekId?.title || "Trek booking") : "",
    persons:booking?.persons || 1, paid:booking ? (booking.amountPaid ?? 0) : 0,
    date:booking?.slotId?.date?.slice(0,10) || "", travelEnd:"",
    dueDate:new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date()),
    duration:booking?.trekId?.duration || "3D/2N", vehicle:"Traveller",
    items:[{description:booking ? (booking.trekId?.title || "Trek booking") : "",
      qty:1, rate:booking ? (booking.totalAmount ?? 0) : 0}],
    discountPercent: 0,
    ...standardTerms,
  }));
  const [catalog,setCatalog] = useState([]);
  const [catalogError,setCatalogError] = useState(false);
  useEffect(()=>{
    if (booking) return;
    getAllPages("/blogs").then(({data})=>setCatalog(data.data.filter(trek=>trek.pricing?.unitPrice > 0)))
      .catch(()=>setCatalogError(true));
  },[booking]);
  const [preview,setPreview] = useState("");
  const [previewError,setPreviewError] = useState("");
  useEffect(()=>()=>{ if(preview) URL.revokeObjectURL(preview); },[preview]);
  async function previewPdf() {
    setPreviewError("");
    try {
      const {data} = await api.post("/admin/invoices/preview",{...draft, bookingId: booking?._id},{responseType:"blob"});
      setPreview(URL.createObjectURL(data));
    } catch { setPreviewError("Check your invoice details and try previewing again."); }
  }
  const set = (key,value) => setDraft(current => ({...current,[key]:value}));
  const editItem = (index,key,value) => set("items",draft.items.map((item,i) => i === index ? {...item,[key]:value} : item));
  const subtotal = draft.items.reduce((sum,item) => sum + item.qty*Math.round(item.rate*100),0)/100;
  const total = Math.round(Math.round(subtotal*100)*(100-draft.discountPercent)/100)/100;
  const mismatch = booking && Math.round(total*100) !== Math.round(booking.totalAmount*100);
  return <form className="space-y-4 rounded-xl border bg-white p-5" onSubmit={e => {e.preventDefault(); onIssue(draft);}}>
    <h2 className="text-xl font-bold">{booking ? "Prepare booking invoice" : "New manual invoice"}</h2>
    <fieldset disabled={busy} className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-3">{fields.map(([key,label,type="text"]) =>
      <label key={key}>{label}<input className="block w-full rounded border p-2" type={type} value={draft[key]}
        readOnly={Boolean(booking && ["name","email","phone","trek","date","persons","paid"].includes(key))}
        required={["name","email","trek","persons","paid"].includes(key)} min={key === "persons" ? 1 : 0} step={key === "paid" ? "0.01" : undefined}
        onChange={e => set(key,type === "number" ? Number(e.target.value) : e.target.value)} /></label>)}</div>
    <h3 className="font-semibold">Line items</h3>
    {draft.items.map((item,index) => <div className="flex flex-wrap items-end gap-2" key={index}>
      {["description","qty","rate"].map((key,i) => <label key={key}>{["Description","Quantity","Unit rate (INR)"][i]}
        <input className="block rounded border p-2" required type={i ? "number" : "text"} min={i===1 ? 1 : 0} step={i===2 ? ".01" : undefined}
          readOnly={Boolean(item.trekId && key !== "qty")} value={item[key]} onChange={e => editItem(index,key,i ? Number(e.target.value) : e.target.value)}/></label>)}
      <button type="button" disabled={draft.items.length===1} onClick={() => set("items",draft.items.filter((_,i)=>i!==index))}>Remove</button>
    </div>)}
    <div className="flex flex-wrap gap-4"><button type="button" onClick={()=>set("items",[...draft.items,{description:"",qty:1,rate:0}])}>+ Add item</button>
    {!booking && <select aria-label="Add a website trek" value="" onChange={e=>{
      const trek = catalog.find(row=>row._id===e.target.value);
      setDraft(current=>({...current, trek:current.trek || trek.title,
        items:[...current.items.filter(item=>item.description || item.rate),
          { trekId:trek._id, description:trek.title, qty:1, rate:trek.pricing.unitPrice }]}));
    }}><option value="" disabled>Add a website trek</option>{catalog.map(trek=><option key={trek._id} value={trek._id}>
      {trek.title} · ₹{trek.pricing.unitPrice}{trek.discountPercent ? " (" + trek.discountPercent + "% off)" : ""}
    </option>)}</select>}
    {catalogError && <p role="alert">Unable to load website prices. Reopen the editor to retry.</p>}</div>
    <div className="grid gap-3 sm:grid-cols-3">{["inclusions","exclusions","notes"].map(key=><label key={key} className="capitalize">{key}
      <textarea className="block w-full rounded border p-2" maxLength={3000} value={draft[key]} onChange={e=>set(key,e.target.value)}/></label>)}</div>
    {!booking && <label>Additional bill discount (%) <input className="rounded border p-2" type="number" min="0" max="99" step="1" value={draft.discountPercent} onChange={e=>set("discountPercent",Number(e.target.value))}/></label>}
    {draft.discountPercent > 0 && <p>Subtotal ₹{subtotal.toLocaleString("en-IN")} · Bill discount ₹{(subtotal-total).toFixed(2)}</p>}
    <p>Total ₹{total.toLocaleString("en-IN")} · Advance ₹{draft.paid} · Balance ₹{(total-draft.paid).toFixed(2)}</p>
    {mismatch && <p role="alert">Items must add up to the booked total of ₹{booking.totalAmount}.</p>}
    <button className="mr-4 underline" type="button" onClick={previewPdf}>Preview PDF</button>
    {previewError && <p role="alert">{previewError}</p>}
    {preview && <div><iframe title="Draft invoice preview" className="h-96 w-full" src={preview}/><button type="button" onClick={()=>setPreview("")}>Close preview</button></div>}
    <button className="rounded bg-green-900 px-4 py-2 text-white" disabled={mismatch || total<=0 || draft.paid>total}>Issue invoice</button>
    <button className="ml-4" type="button" onClick={onClose}>Cancel</button></fieldset>
  </form>;
}
