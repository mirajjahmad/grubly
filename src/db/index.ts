import "server-only";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

// Local dev uses a SQLite file; production points DATABASE_URL at Turso (libsql://...).
const client = createClient({
  url: process.env.DATABASE_URL ?? "file:grubly.db",
  authToken: process.env.DATABASE_AUTH_TOKEN,
});

export const db = drizzle(client, { schema });
export { schema };
