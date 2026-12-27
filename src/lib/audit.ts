import "server-only";
import { db, type Tx } from "@/db";
import { auditLogs } from "@/db/schema";

export function audit(userId: string | null, action: string, detail = "", tx?: Tx) {
  (tx ?? db()).insert(auditLogs).values({ userId, action, detail }).run();
}
