# Invoice Export — Specification

What an account owner can do with their invoices, and exactly what happens in
the cases that are easy to get wrong.

## Scope

**In scope**

- Exporting a set of invoices as a CSV file.
- Choosing which invoices to export by date range.
- Delivering the file to the account owner's email address.
- What happens when the export cannot be completed.

**Out of scope**

- Scheduling recurring exports (see AC-6).
- Exporting to formats other than CSV.
- Anything about the storage backend itself.

## Assumptions

- The storage backend is reachable and can hold the generated file.
- The account owner's email address on the account is current.
- Invoice amounts are stored in the account's currency and need no conversion.

## Acceptance Criteria

- [ ] AC-1: The admin must export invoices as CSV; the response returns a file
      whose first line is the header `id,amount,currency,issued_at` and whose
      remaining lines are one invoice per row.

- [ ] AC-2: The admin must be able to export only the invoices whose issue date
      falls within a given date range; invoices outside the range are not
      included in the file.

- [ ] AC-3: The system must send the exported file to the account owner's email
      address; the file is attached to the message.

- [ ] AC-4: The system must reject the export and report an error to the
      admin when the storage backend is unavailable; no partial file is
      emailed.

- [ ] AC-5: The system must reject the export when the requested date range
      contains no invoices; the response reports that the range is empty.

- [ ] AC-6: The admin must be able to schedule a recurring monthly export; the
      schedule runs on the first day of each month and delivers the file the
      same way as AC-3.

- [ ] AC-7: The system must reject an export request whose date range spans
      more than 24 months; the response reports the maximum allowed range.

## Non-functional requirements

- The export of 10,000 invoices must complete within 30 seconds.
- The generated file must not contain invoice data from another account.
