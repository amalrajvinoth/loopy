// A stand-in for Cloudflare D1 on Node's own SQLite, for the class tests (sync/test-classes.mjs): it runs the real
// SQL file, so the queries, constraints and transactions are SQLite's own, not a copy of them in JavaScript.
// It keeps D1's limit of 100 bound values, and lists every statement run in log. failOn (a RegExp) makes a matching
// statement throw, like a database that fails.
import { DatabaseSync } from "node:sqlite";

export function sqliteD1(schema) {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  const d1 = {
    db, log: [], failOn: null,
    prepare(sql) {
      let args = [];
      const exec = () => {
        d1.log.push(sql);
        if (d1.failOn && d1.failOn.test(sql)) throw new Error("D1_ERROR: database is busy");
        const st = db.prepare(sql);
        if (/^\s*SELECT/i.test(sql)) return { results: st.all(...args), meta: { changes: 0 } };
        return { results: [], meta: { changes: Number(st.run(...args).changes) } };
      };
      const q = {
        bind(...a) { if (a.length > 100) throw new Error("D1_ERROR: too many SQL variables"); args = a; return q; },
        async first() { return exec().results[0] ?? null; },
        async all() { return exec(); },
        async run() { return exec(); },
        exec
      };
      return q;
    },
    // One transaction, like D1's batch: all the statements or none.
    async batch(list) {
      db.exec("BEGIN");
      try {
        const out = list.map(q => q.exec());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
  };
  return d1;
}
