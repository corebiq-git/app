# Demo and financial acceptance audit

Production demo loader creates branch-scoped fictional operational records with deterministic IDs and zero monetary values. It is not a financial sandbox. Do not approve demo payroll, convert demo estimates, post demo vouchers or send demo communications in production.

## Acceptance gates

- Verify administrator and branch staff reads separately; deny cross-branch access.
- Run financial scenarios only in Firestore emulator: sales, receipt, payment, expense, cash and bank reconciliation, draft/approved/paid payroll, duplicate payment prevention, report totals and print output.
- Confirm real balances and transaction counts remain unchanged after demo loading.
- Before removing demo records, export a backup and inspect all references from appointments, transactions, payroll, attendance, ledger links and estimates. Never delete by name or branch alone. Require deterministic ID, isDemo=true and matching demoBatch; preserve any records with dependent financial or operational records until reviewed.
- Do not automatically delete live records or create financial transactions as part of an audit.
- Global ledger access is a policy decision; confirm whether branch staff should see shared chart of accounts.

## Status

Operational loader expanded to nine records. Financial fixtures exist in firebase/qa-samples.json and are emulator-only. Production financial isolation, dependency-aware cleanup and browser acceptance remain unverified; this document is a checklist, not evidence of passing tests.
