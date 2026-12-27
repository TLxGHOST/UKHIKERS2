import Invoice from "../models/Invoice.js";
import { invoicePdf } from "./invoicePdf.js";
import { issueBookingInvoice } from "./issueBookingInvoice.js";
import transporter from "../config/email.js";

export async function emailInvoice(invoice) {
  await transporter.sendMail({ from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to: { name: invoice.customer.name, address: invoice.customer.email }, subject: "UK Hikers invoice " + invoice.invoiceNumber,
    text: "Please find your UK Hikers invoice attached.", attachments: [{ filename: invoice.invoiceNumber + ".pdf", content: await invoicePdf(invoice) }] });
}

export async function deliverPaidInvoice(booking) {
  if (booking.paymentStatus !== "paid" || booking.bookingStatus !== "approved") return "not_due";
  let claim;
  try {
    const { invoice } = await issueBookingInvoice(booking);
    if (invoice.emailedAt) return "sent";
    claim = await Invoice.findOneAndUpdate({_id:invoice._id, emailedAt:null,
      $or:[{mailClaimedAt:null},{mailClaimedAt:{$lt:new Date(Date.now()-300000)}}]},
      {$set:{mailClaimedAt:new Date()}},{new:true});
    if (!claim) return "pending";
    await emailInvoice(claim);
    await Invoice.updateOne({_id:claim._id},{$set:{emailedAt:new Date()},$unset:{mailClaimedAt:1}});
    return "sent";
  } catch (error) {
    console.error("Paid invoice delivery failed for booking", booking._id, error.name);
    if (claim) await Invoice.updateOne({_id:claim._id,mailClaimedAt:claim.mailClaimedAt},{$unset:{mailClaimedAt:1}}).catch(()=>{});
    return "pending";
  }
}
