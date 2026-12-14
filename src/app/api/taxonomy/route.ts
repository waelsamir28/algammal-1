import { NextResponse } from "next/server";
import { db } from "@/db";
import { grades, stages, subjects, teachers } from "@/db/schema";
import { asc } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

export async function GET() {
  const [allStages, allGrades, allSubjects, allTeachers] = await Promise.all([
    db.select().from(stages).orderBy(asc(stages.sortOrder), asc(stages.id)),
    db.select().from(grades).orderBy(asc(grades.sortOrder), asc(grades.id)),
    db.select().from(subjects).orderBy(asc(subjects.name)),
    db.select().from(teachers).orderBy(asc(teachers.name)),
  ]);
  return NextResponse.json({
    stages: allStages,
    grades: allGrades,
    subjects: allSubjects,
    teachers: [],
  });
}

const createSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stage"), name: z.string().min(2) }),
  z.object({ type: z.literal("grade"), name: z.string().min(2), stageId: z.number().int().positive() }),
  z.object({ type: z.literal("subject"), name: z.string().min(2) }),

]);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
    }
    const d = parsed.data;
    if (d.type === "stage") {
      const [row] = await db.insert(stages).values({ name: d.name.trim() }).returning();
      return NextResponse.json(row, { status: 201 });
    }
    if (d.type === "grade") {
      const [row] = await db
        .insert(grades)
        .values({ name: d.name.trim(), stageId: d.stageId })
        .returning();
      return NextResponse.json(row, { status: 201 });
    }
    if (d.type === "subject") {
      const [row] = await db.insert(subjects).values({ name: d.name.trim() }).returning();
      return NextResponse.json(row, { status: 201 });
    }
    return NextResponse.json({ error: "نوع غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Taxonomy POST error:", err);
    return NextResponse.json({ error: "تعذر إضافة العنصر (قد يكون مكرراً)" }, { status: 400 });
  }
}
