# Client quotations
1. Apply the code patch and run typecheck/build. Review and apply 20261218000600_adm_client_quotes.sql once in Supabase. Run ADM_CLIENT_QUOTES_VERIFY.sql separately. Expect true, false, false, true, true, true.
2. Configure company details and logo under administration settings first. Open Machines → Rentals or Sales → New customer quotation. Select an active customer and document language.
3. Enter net unit price, quantity, currency, transport, optional explicit VAT amount, validity and terms. Save the draft. VAT is entered manually; no tax rate is inferred. If VAT is unknown, the total remains unspecified.
4. Open Preview / PDF. Use Print / Save as PDF and select the browser's Save as PDF destination. Finalize only after checking saved values. A finalized quote cannot be edited. The document is regenerated from the stored snapshot.
5. The first version supports one machine per quotation. Document labels are translated. Customer names and machine titles use stored translations when available, otherwise the original/Bulgarian title. No automatic translation or machine photograph is included.
6. Customer deletion permanently deletes the associated stored quotation snapshots via a database trigger, including finalized quotes. Previously downloaded PDFs remain outside the application. Review any record-retention obligations before deleting customers.
7. Test with synthetic data. Verify role denial, draft/final states and that public prices stay unchanged. No email is sent automatically.
