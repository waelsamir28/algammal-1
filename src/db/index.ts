import { drizzle } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import path from "path";
import { mkdirSync } from "fs";
import * as schema from "./schema";

// One persistent embedded PostgreSQL instance per server process.
const globalForDb = globalThis as typeof globalThis & { __algammalDb?: PGlite };
const dataDir = process.env.ALGAMMAL_DATA_DIR || path.resolve(process.cwd(), "data");
mkdirSync(dataDir, { recursive: true });
export const client = globalForDb.__algammalDb ?? new PGlite(path.join(dataDir, "database"));
globalForDb.__algammalDb = client;
export const db = drizzle(client, { schema });
