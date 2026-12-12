import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { cabinetItemCreateSchema } from "@/lib/validators";
import CabinetItem from "@/models/CabinetItem";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    await connectDB();
    const items = await CabinetItem.find({ userId: session.userId })
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ items }, { status: 200 });
  } catch (error) {
    console.error("GET /api/cabinet error:", error);
    return NextResponse.json(
      { error: "Failed to load Family Health Cabinet." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = cabinetItemCreateSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Invalid cabinet item details.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const sourceScanId =
    data.sourceScanId && mongoose.Types.ObjectId.isValid(data.sourceScanId)
      ? data.sourceScanId
      : null;

  try {
    await connectDB();

    const item = await CabinetItem.create({
      userId: session.userId,
      medicineName: data.medicineName,
      genericFormula: data.genericFormula,
      expiryDate: data.expiryDate,
      expiryStatus: data.expiryStatus,
      dosageSchedule: data.dosageSchedule,
      familyMember: data.familyMember || "Self",
      notes: data.notes,
      sourceScanId,
    });

    return NextResponse.json({ item: item.toObject() }, { status: 201 });
  } catch (error) {
    console.error("POST /api/cabinet error:", error);
    return NextResponse.json(
      { error: "Failed to save medicine to Family Health Cabinet." },
      { status: 500 }
    );
  }
}
