import PageSkeleton from "../components/PageSkeleton";
import { getAllPages } from "../api/getAllPages";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import InvoiceEditor from "../components/InvoiceEditor";
import api from "../api/axios";
import { downloadInvoice } from "../api/invoiceDownload";

export default function AdminInvoices() {
  const [params] = useSearchParams();
  const [bookings,setBookings] = useState([]);
  const [invoices,setInvoices] = useState([]);
  const [role,setRole] = useState("");
  const [draft,setDraft] = useState(null);
  const [query,setQuery] = useState(params.get("booking") || "");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const canIssue = ["manager","super_admin"].includes(role);
  async function load() {
    setLoading(true);
    try {
      const [list,history,session] = await Promise.all([getAllPages("/admin/bookings"),getAllPages("/admin/invoices"),api.get("/admin/me")]);
      setBookings(list.data.data); setInvoices(history.data); setRole(session.data.admin.role);
    } catch { setMessage("Unable to load invoices. Refresh to try again."); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ load(); },[]);
  async function action(fn,success) {
    setBusy(true); setMessage("");
    try { await fn(); setMessage(success); }
    catch(error) { setMessage(error.response?.data?.message || "Action failed. Please try again."); }
    finally { setBusy(false); }
  }
  function issue(data) {
    action(async ()=>{
      const manual = draft === "manual";
      const result = await api.post(manual ? "/admin/invoices/manual" : "/admin/bookings/"+draft._id+"/invoice",data);
      const invoice = manual ? result.data : result.data.invoice;
      setInvoices(rows=>[invoice,...rows.filter(row=>row._id!==invoice._id)]); setDraft(null);
    },"Invoice issued.");
  }
  const matches = (...values)=>values.some(value=>String(value || "").toLowerCase().includes(query.trim().toLowerCase()));
  const issued = new Set(invoices.map(row=>row.bookingId));
  const pending = bookings.filter(b=>!issued.has(b._id) && matches(b.name,b.email,b._id,b.trekId?.title));
  const visible = invoices.filter(i=>matches(i.invoiceNumber,i.customer.name,i.customer.email,i.trek.name,i.bookingId));
  return <section className="space-y-5">
    <div className="flex flex-wrap items-center gap-4"><h1 className="mr-auto text-2xl font-bold">Invoices</h1>
      {canIssue && <button disabled={busy || !!draft} className="rounded bg-green-900 px-4 py-2 text-white" onClick={()=>setDraft("manual")}>New manual invoice</button>}
      <button disabled={busy} onClick={load}>Refresh</button></div>
    {message && <p role="status" className="rounded border bg-white p-3">{message}</p>}
    {draft && <InvoiceEditor booking={draft==="manual" ? null : draft} busy={busy} onClose={()=>setDraft(null)} onIssue={issue}/>}
    <input aria-label="Search invoices and bookings" className="w-full rounded border p-3" placeholder="Search invoice, customer, trek or booking ID" value={query} onChange={e=>setQuery(e.target.value)}/>
    {loading ? <PageSkeleton variant="rows" label="Loading invoices"/> : <>
    <h2 className="text-lg font-bold">Issued invoices</h2>
    {!visible.length && <div><p>Issued booking and manual invoices appear here.</p>{query ? <button className="underline" onClick={()=>setQuery("")}>Clear search</button> : canIssue && !draft && <button className="underline" onClick={()=>setDraft("manual")}>Prepare an invoice</button>}</div>}
    {visible.map(i=><article key={i._id} className="space-y-2 rounded-xl border bg-white p-4">
      <h3 className="font-bold">{i.customer.name} · {i.trek.name}</h3>
      <p>{i.invoiceNumber} · {i.bookingId ? "Booking" : "Manual"} · Total ₹{i.amounts.totalAmount} · Paid ₹{i.amounts.amountPaidAtGeneration}</p>
      <div className="flex flex-wrap gap-4"><button disabled={busy} onClick={()=>action(()=>downloadInvoice("/admin/invoices/"+i._id+"/pdf",i.invoiceNumber),"PDF downloaded. Open it to print or share.")}>Download PDF</button>
      {canIssue && <button disabled={busy} onClick={()=>action(async ()=>{await api.post("/admin/invoices/"+i._id+"/email"); await load();},"Invoice submitted for email delivery.")}>{i.emailedAt ? "Resend invoice" : "Send invoice by email"}</button>}
      {i.customer.phone && <a target="_blank" rel="noreferrer" href={"https://wa.me/"+i.customer.phone.replace(/\D/g,"").replace(/^(\d{10})$/,"91$1")+"?text="+encodeURIComponent("Your UK Hikers invoice "+i.invoiceNumber)}>Open WhatsApp</a>}</div>
    </article>)}
    <h2 className="text-lg font-bold">Bookings awaiting invoice</h2>
    {!pending.length && <p>No matching bookings.</p>}
    {pending.map(b=><article key={b._id} className="rounded-xl border bg-white p-4">
      <h3 className="font-bold">{b.name} · {b.trekId?.title}</h3><p>{b._id} · ₹{b.totalAmount}</p>
      {b.bookingStatus!=="approved" ? <p>Booking status: {b.bookingStatus}</p> : !b.approvalEmailSentAt && b.paymentStatus !== "paid" ? <p>Send the approval confirmation from Bookings first.</p> :
       canIssue && <button className="text-green-800 underline" disabled={!!draft || busy} onClick={()=>{setDraft(b);window.scrollTo(0,0);}}>Prepare invoice</button>}
      {b.bookingStatus === "approved" && b.paymentStatus === "paid" && canIssue &&
        <button className="ml-4 underline" disabled={busy} onClick={()=>action(async ()=>{
          const {data} = await api.post("/admin/bookings/"+b._id+"/invoice");
          try { await api.post("/admin/invoices/"+data.invoice._id+"/email"); }
          finally { await load(); }
        },"Invoice submitted for email delivery.")}>Issue and email invoice</button>}
    </article>)}</>}
  </section>;
}
