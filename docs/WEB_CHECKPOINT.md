# Web development checkpoint

Recorded on 22 December 2026.

**Resume here. Customer email verification and automatic paid-booking invoice delivery have been implemented locally and are awaiting owner testing.** Deployment of this checkpoint to Render and Vercel has not been confirmed.

## Work covered

- Customer accounts show linked bookings, payment balances, and issued invoices. Staff manage bookings through a separate dashboard with server-checked permissions.
- Staff can prepare booking-linked and manual invoices, preview the original UK Hikers PDF layout, and download or email issued invoices.
- The trek catalog supplies current prices and website discounts. Manual bills can apply an additional discount. New bookings retain the price agreed at checkout.
- The backend CORS allowlist includes the live frontend at `https://ukhikers-2.vercel.app`.

## Latest changes awaiting owner testing

Customer signup and previously unverified accounts require an emailed six-digit code. A verified full online payment triggers invoice generation and email delivery. Managers and super admins can also issue and email an invoice for a previously paid booking or resend an issued invoice.

Frontend lint and the production build passed during development. Local checks covered verification codes, invoice issuance, PDF attachment generation, simulated delivery failure and retry, and duplicate suppression. These checks used simulated database or email services. Real inbox delivery and the complete hosted checkout flow are still unverified.

## Acceptance checklist

Use a test inbox and Razorpay test mode. Leave these items open until someone observes the result on the deployed version.

- [ ] Register a new customer. Confirm the OTP arrives, an incorrect code is rejected, and the correct code unlocks the account.
- [ ] Sign in with an existing unverified customer. Verify once, then confirm subsequent password login works.
- [ ] Complete a full online test payment. Confirm the booking shows as paid, the PDF arrives in the customer's inbox, and the same invoice is available under **My Account → My invoices**.
- [ ] From **Admin → Invoices**, use **Issue and email invoice** on an older approved, paid booking that has no invoice. Confirm delivery, then use **Resend invoice** and check that the invoice number stays the same.
- [ ] Sign in as a second customer. Confirm they cannot access the first customer's invoice or the staff dashboard.
