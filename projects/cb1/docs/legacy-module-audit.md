# Legacy financial module audit

## Active implementation
- `modules/accounts/transaction/transaction.js` is the primary routed payment and receipt workflow.
- `modules/templates/template-receipt/template-receipt.html` and `js/legacy-receipt-print.js` remain required by the transaction module.
- `js/icons.js` is imported by the application shell and must remain.

## Retirement candidates
- `modules/accounts/payments/`
- `modules/accounts/receipt/`

Neither directory is registered in `js/app-metadata.js`. Direct path searches returned no references, but search indexing and external bookmarks are not exhaustive. Do not add these legacy writers back to the route registry. Before deleting, verify direct links, service-worker precache entries, receipt printing, payment creation/editing, branch permissions, and transaction reconciliation. Retain Git history for rollback.

## Retain separately
`modules/accounts/estimate/` provides distinct estimate generation and is not currently routed. Do not remove or enable it without checking access controls, document numbering, and template compatibility.

## Verification status
Source inspection only. No production runtime tests, Firebase writes, or file deletions performed. Unregistered files are not evidence of initial-load overhead.
