import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Scan from "@/models/Scan";

const ALLOWED_STATUSES = new Set(["safe", "expiring_soon", "expired", "unreadable"]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const status = (searchParams.get("status") || "all").trim();

  const query = { userId: session.userId };

  if (status && status !== "all" && ALLOWED_STATUSES.has(status)) {
    query.expiryStatus = status;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    query.$or = [{ medicineName: regex }, { genericFormula: regex }];
  }

  try {
    await connectDB();
    const scans = await Scan.find(query).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ scans }, { status: 200 });
  } catch (error) {
    console.error("GET /api/scans error:", error);
    return NextResponse.json(
      { error: "Failed to load scan history." },
      { status: 500 }
    );
  }
}
