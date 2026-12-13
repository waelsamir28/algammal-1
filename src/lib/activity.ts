import { db } from "@/db";
import { activityLogs } from "@/db/schema";

export async function logActivity(params: {
  userId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: string | null;
}): Promise<void> {
  try {
    await db.insert(activityLogs).values({
      userId: params.userId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId != null ? String(params.entityId) : null,
      details: params.details ?? null,
    });
  } catch (err) {
    console.error("Failed to write activity log:", err);
  }
}
