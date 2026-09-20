// Repository — transaction boundary. Services never import db.js directly (the
// repositories layer owns the database handle), so multi-statement writes that
// must be all-or-nothing come through here. See db.js withTransaction and
// docs/plans/10-database-review-findings.md §4.
export { withTransaction } from '../db.js';
