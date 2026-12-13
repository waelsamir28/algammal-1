import { sql } from "drizzle-orm";
import { db } from "@/db";

type DbOrTx = Pick<typeof db, "execute">;

/**
 * Atomically increments and returns the next formatted sequential document number.
 * Strictly unique, monotonic, and non-reusable (orders/invoices are cancelled, never deleted).
 */
export async function nextSequenceNumber(
  tx: DbOrTx,
  name: "order" | "invoice" | "print_job",
  prefix: string,
  startAt = 1000
): Promise<string> {
  const result = await tx.execute(sql`
    INSERT INTO sequences (name, current_value)
    VALUES (${name}, ${startAt + 1})
    ON CONFLICT (name)
    DO UPDATE SET current_value = sequences.current_value + 1
    RETURNING current_value
  `);
  const row = result.rows[0] as { current_value: number } | undefined;
  const val = Number(row?.current_value ?? startAt + 1);
  return `${prefix}-${val}`;
}
