import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { downloadInvoice } from "../api/invoiceDownload";
import api from "../api/axios";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function AccountBookings({ signOut }) {
  const [downloadError, setDownloadError] = useState("");
  const [history, setHistory] = useState(null);
  const [error, setError] = useState(false);
  const [page,setPage] = useState(1);
  const [more,setMore] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get("/users/me/bookings", { signal: controller.signal, params:{page,limit:10} })
      .then(({ data,headers }) => {
        setMore(headers["x-has-more"] === "true");
        setError(false);
        setHistory(data);
        const anchor = window.location.hash.slice(1);
        if (["bookings", "invoices"].includes(anchor)) {
          requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView());
        }
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        if (err.response?.status === 401) signOut();
        else setError(true);
      });
    return () => controller.abort();
  }, [page, revision, signOut]);

  return <>
    <section className="account-section" id="bookings">
      <div className="account-section__heading"><h2>My bookings</h2></div>
      <button className="account-inline-link" onClick={() => setRevision(value => value + 1)}>Refresh status</button>
      {error && <p role="alert">Could not refresh your booking history.</p>}
      {!history && !error && <p role="status">Loading bookings…</p>}
      {history?.bookings.length === 0 && <p>No bookings linked to your account yet.</p>}
      {history?.bookings.map(booking => <article key={booking._id} className="account-booking">
        <h3>{booking.trekId?.title || "Trek booking"}</h3>
        <p>{booking.slotId?.date && new Date(booking.slotId.date).toLocaleDateString("en-IN")} · {booking.persons} participants</p>
        <p>Booking ID {booking._id}</p>
        <p>Booking <strong>{booking.bookingStatus}</strong> · Payment <strong>{booking.paymentStatus}</strong></p>
        <p>Total {money.format(booking.totalAmount)} · Paid {money.format(booking.amountPaid)} · Due {money.format(booking.amountRemaining)}</p>
      </article>)}
      {(page>1 || more) && <nav aria-label="Booking history pages"><button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button> · Page {page} · <button disabled={!more} onClick={()=>setPage(page+1)}>Next</button></nav>}
      <Link className="account-inline-link" to="/track-booking">Track an older or guest booking</Link>
    </section>
    <section className="account-section" id="invoices">
      <div className="account-section__heading"><h2>My invoices</h2></div>
      {history?.invoices.length === 0 && <p>Issued invoices for your bookings will appear here.</p>}
      {!history && <p>{error ? "Invoice history unavailable." : "Loading invoices…"}</p>}
      {downloadError && <p role="alert">{downloadError}</p>}
      {history?.invoices.map(invoice => <article className="account-booking" key={invoice._id}>
        <h3>{invoice.invoiceNumber}</h3>
        <button className="account-inline-link" onClick={async () => {
          setDownloadError("");
          try { await downloadInvoice("/users/me/invoices/" + invoice._id + "/pdf", invoice.invoiceNumber); }
          catch { setDownloadError("Could not download this invoice. Please try again."); }
        }}>Download PDF</button>
        <p>{invoice.trek.name} · Issued {new Date(invoice.generatedAt).toLocaleDateString("en-IN")}</p>
        <p>Total {money.format(invoice.amounts.totalAmount)} · Paid at issue {money.format(invoice.amounts.amountPaidAtGeneration)}</p>
      </article>)}
    </section>
  </>;
}
