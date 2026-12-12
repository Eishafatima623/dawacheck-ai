import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { cabinetItemUpdateSchema } from "@/lib/validators";
import CabinetItem from "@/models/CabinetItem";

export async function PATCH(request, context) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid cabinet item ID." }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = cabinetItemUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Invalid update payload.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    await connectDB();

    const updated = await CabinetItem.findOneAndUpdate(
      { _id: id, userId: session.userId },
      { $set: parsed.data },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: "Cabinet item not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ item: updated }, { status: 200 });
  } catch (error) {
    console.error("PATCH /api/cabinet/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update cabinet item." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request, context) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid cabinet item ID." }, { status: 400 });
  }

  try {
    await connectDB();

    const deleted = await CabinetItem.findOneAndDelete({
      _id: id,
      userId: session.userId,
    }).lean();

    if (!deleted) {
      return NextResponse.json(
        { error: "Cabinet item not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, id }, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/cabinet/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete cabinet item." },
      { status: 500 }
    );
  }
}
