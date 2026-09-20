// Shared table helper — creates a table (IF NOT EXISTS) and, when an older
// database on disk was created WITHOUT the constraints we now declare, rebuilds
// it in place. There is still no migrations system (01 §1): this is the one
// mechanism that lets us ADD constraints to an existing table, which SQLite
// cannot do with ALTER TABLE (see 10-database-review-findings §9).
//
// ensureTable(db, { name, createSql, indexSql, marker })
//   marker — a snippet that appears in the CURRENT CREATE TABLE text. If the
//   table on disk exists and its stored SQL does not contain it, the table is
//   rebuilt: rename -> recreate -> copy shared columns -> drop -> reindex.
//   Rows that violate a newly added CHECK make the copy fail loudly, on purpose:
//   silently dropping bad rows would hide exactly the corruption we're adding
//   constraints to catch.

const tableSqlStmt = (db) =>
  db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`);

export function ensureTable(db, { name, createSql, indexSql = '', marker }) {
  const existing = tableSqlStmt(db).get(name);

  if (existing && marker && !String(existing.sql).includes(marker)) {
    rebuild(db, name, createSql, indexSql);
    return;
  }

  db.exec(createSql);
  if (indexSql) db.exec(indexSql);
}

function rebuild(db, name, createSql, indexSql) {
  const legacy = `${name}__legacy`;
  console.log(`[db] rebuilding table '${name}' to apply new constraints`);

  // foreign_keys must be OFF while we swap tables; legacy_alter_table keeps the
  // RENAME from rewriting other tables' REFERENCES to point at the legacy name.
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('PRAGMA legacy_alter_table = ON');
  try {
    db.exec('BEGIN');
    db.exec(`DROP TABLE IF EXISTS ${legacy}`);
    db.exec(`ALTER TABLE ${name} RENAME TO ${legacy}`);
    db.exec(createSql);

    // copy only the columns both versions share (order-independent)
    const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
    const oldCols = new Set(cols(legacy));
    const shared = cols(name).filter((c) => oldCols.has(c));
    const list = shared.join(', ');
    db.exec(`INSERT INTO ${name} (${list}) SELECT ${list} FROM ${legacy}`);

    db.exec(`DROP TABLE ${legacy}`); // also drops the indexes that rode along
    if (indexSql) db.exec(indexSql);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.exec('PRAGMA legacy_alter_table = OFF');
    db.exec('PRAGMA foreign_keys = ON');
  }
}
