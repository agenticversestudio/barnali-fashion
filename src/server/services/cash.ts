import type { Row } from "@tursodatabase/serverless/compat";
import type { CashClosingDto, CashTodayDto, SessionUser } from "@/types/api";
import { audit } from "../audit";
import type { InStatement } from "@tursodatabase/serverless/compat";
import { db, readAll, tx, type Exec } from "../db";
import { fail } from "../http";
import { todayIST } from "../ids";
import { int, isValidDate, reqInt, str } from "../validate";

const CL_COLS = "c.id,c.date,c.opening_cash,c.cash_in,c.cash_refunds,c.cash_expenses,c.expected_cash,c.actual_cash,c.variance,c.notes,c.created_at,COALESCE(u.name,c.verified_by) AS by_name";
const closingDto = (r: Row): CashClosingDto => ({
  id: String(r.id), date: String(r.date), openingCash: Number(r.opening_cash), cashIn: Number(r.cash_in), cashRefunds: Number(r.cash_refunds),
  cashExpenses: Number(r.cash_expenses), expectedCash: Number(r.expected_cash), actualCash: Number(r.actual_cash), variance: Number(r.variance),
  ...(r.notes ? { notes: String(r.notes) } : {}), verifiedBy: String(r.by_name), createdAt: String(r.created_at),
});

const closingStmt = (date: string): InStatement => ({ sql: `SELECT ${CL_COLS} FROM cash_closings c LEFT JOIN users u ON u.id=c.verified_by WHERE c.date=?`, args: [date] });
const cashStmts = (date: string, needPrev: boolean): InStatement[] => [
  {
    sql: `SELECT COALESCE(SUM(CASE WHEN kind <> 'REFUND' THEN amount END),0) cin, COALESCE(SUM(CASE WHEN kind = 'REFUND' THEN amount END),0) cout
          FROM payments WHERE mode='CASH' AND paid_on=?`,
    args: [date],
  },
  { sql: "SELECT COALESCE(SUM(amount),0) s FROM expenses WHERE mode='CASH' AND date=?", args: [date] },
  ...(needPrev ? [
    { sql: "SELECT actual_cash, date as prev_date FROM cash_closings WHERE date < ? ORDER BY date DESC LIMIT 1", args: [date] },
    {
      sql: `SELECT COALESCE(SUM(CASE WHEN kind <> 'REFUND' THEN amount END),0) - COALESCE(SUM(CASE WHEN kind = 'REFUND' THEN amount END),0) as net_unclosed_cin
            FROM payments WHERE mode='CASH' AND paid_on > COALESCE((SELECT date FROM cash_closings WHERE date < ? ORDER BY date DESC LIMIT 1), '1970-01-01') AND paid_on < ?`,
      args: [date, date],
    },
    {
      sql: `SELECT COALESCE(SUM(amount),0) as net_unclosed_exp
            FROM expenses WHERE mode='CASH' AND date > COALESCE((SELECT date FROM cash_closings WHERE date < ? ORDER BY date DESC LIMIT 1), '1970-01-01') AND date < ?`,
      args: [date, date],
    },
  ] : []),
];
function cashFrom(rs: { rows: Row[] }[], openingOverride?: number) {
  const [p, e, prev, unclosedPayments, unclosedExpenses] = rs;
  const lastActual = prev?.rows[0] ? Number(prev.rows[0].actual_cash) : 0;
  const unclosedNet = unclosedPayments?.rows[0] ? (Number(unclosedPayments.rows[0].net_unclosed_cin) - Number(unclosedExpenses?.rows[0]?.net_unclosed_exp || 0)) : 0;
  const opening = openingOverride ?? (lastActual + unclosedNet);
  const cashIn = Number(p.rows[0].cin), cashRefunds = Number(p.rows[0].cout), cashExpenses = Number(e.rows[0].s);
  return { openingCash: opening, cashIn, cashRefunds, cashExpenses, expectedCash: opening + cashIn - cashRefunds - cashExpenses };
}

/** Check if cash closing is already finalized on a given calendar date. */
export async function closedOn(x: Exec, date: string): Promise<boolean> {
  return (await x.execute({ sql: "SELECT 1 FROM cash_closings WHERE date=?", args: [date] })).rows.length > 0;
}

/** expected_cash = opening + cash received − cash refunds − cash expenses, all from the ledgers (PRD §4.9). */
export async function computeCash(x: Exec, date: string, openingOverride?: number) {
  return cashFrom(await readAll(x, cashStmts(date, openingOverride === undefined)), openingOverride);
}

async function closingOn(x: Exec, date: string): Promise<CashClosingDto | undefined> {
  const r = await x.execute({ sql: `SELECT ${CL_COLS} FROM cash_closings c LEFT JOIN users u ON u.id=c.verified_by WHERE c.date=?`, args: [date] });
  return r.rows[0] ? closingDto(r.rows[0]) : undefined;
}

export async function cashToday(date = todayIST()): Promise<CashTodayDto> {
  // closing row + live ledger totals in one round trip; a closed day shows its frozen snapshot, an open day is live
  const [cl, ...ledger] = await readAll(db(), [closingStmt(date), ...cashStmts(date, true)]);
  const closing = cl.rows[0] ? closingDto(cl.rows[0]) : undefined;
  const c = closing
    ? { openingCash: closing.openingCash, cashIn: closing.cashIn, cashRefunds: closing.cashRefunds, cashExpenses: closing.cashExpenses, expectedCash: closing.expectedCash }
    : cashFrom(ledger);
  return { date, ...c, closed: !!closing, ...(closing ? { closing } : {}) };
}

export async function closeCash(admin: SessionUser, b: Record<string, unknown>): Promise<CashClosingDto> {
  const date = b.date === undefined ? todayIST() : str(b, "date", { max: 10 })!;
  if (!isValidDate(date)) fail("VALIDATION", "date: must be a valid calendar date YYYY-MM-DD", { field: "date" });
  if (date > todayIST()) fail("VALIDATION", "Cannot close a future day", { field: "date" });
  const actual = reqInt(b, "actualCash", { max: 100_000_000 });
  const openingOverride = int(b, "openingCash", { optional: true, max: 100_000_000 });
  const notes = str(b, "notes", { optional: true, max: 500 }) ?? null;
  return tx(async (x) => {
    if (await closingOn(x, date)) fail("RULE", `Cash for ${date} is already closed`);
    const c = await computeCash(x, date, openingOverride);
    const variance = actual - c.expectedCash;
    const id = `CC-${date}`;
    await x.execute({
      sql: `INSERT INTO cash_closings(id,date,opening_cash,cash_in,cash_refunds,cash_expenses,expected_cash,actual_cash,variance,notes,verified_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      args: [id, date, c.openingCash, c.cashIn, c.cashRefunds, c.cashExpenses, c.expectedCash, actual, variance, notes, admin.id],
    });
    await audit(x, admin.id, "cash.close", "cash_closing", id, undefined, { expected: c.expectedCash, actual, variance });
    return (await closingOn(x, date))!;
  });
}

/**
 * Admin: undo TODAY's closing so late cash can be recorded, then close again. History is never reopened.
 * The old figures and the reason are kept in the audit log.
 */
export async function reopenCash(admin: SessionUser, b: Record<string, unknown>): Promise<void> {
  const reason = str(b, "reason", { max: 300 })!;
  const date = todayIST();
  await tx(async (x) => {
    const row = await closingOn(x, date);
    if (!row) fail("RULE", "Today's cash is not closed, nothing to reopen");
    await x.execute({ sql: "DELETE FROM cash_closings WHERE date=?", args: [date] });
    await audit(
      x, admin.id, "cash.reopen", "cash_closing", row!.id,
      { expected: row!.expectedCash, actual: row!.actualCash, variance: row!.variance, verifiedBy: row!.verifiedBy },
      { reason },
    );
  });
}

export async function listClosings(f: { from?: string; to?: string; limit: number }): Promise<CashClosingDto[]> {
  const where = ["1=1"]; const args: (string | number)[] = [];
  if (f.from) { where.push("c.date >= ?"); args.push(f.from); }
  if (f.to) { where.push("c.date <= ?"); args.push(f.to); }
  const r = await db().execute({ sql: `SELECT ${CL_COLS} FROM cash_closings c LEFT JOIN users u ON u.id=c.verified_by WHERE ${where.join(" AND ")} ORDER BY c.date DESC LIMIT ?`, args: [...args, f.limit] });
  return r.rows.map(closingDto);
}
