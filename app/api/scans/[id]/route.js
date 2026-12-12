import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Scan from "@/models/Scan";

export async function DELETE(_request, context) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid scan ID." }, { status: 400 });
  }

  try {
    await connectDB();

    const deleted = await Scan.findOneAndDelete({
      _id: id,
      userId: session.userId,
    }).lean();

    if (!deleted) {
      return NextResponse.json({ error: "Scan not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id }, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/scans/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete scan." },
      { status: 500 }
    );
  }
}
