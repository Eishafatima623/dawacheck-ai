import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import {
  analyzeCabinetAlerts,
  getCabinetItemFlags,
} from "@/lib/cabinetAlerts";
import { connectDB } from "@/lib/db";
import { cabinetItemCreateSchema } from "@/lib/validators";
import CabinetItem from "@/models/CabinetItem";

const EXPIRY_URGENCY_RANK = {
  expired: 0,
  expiring_soon: 1,
  unreadable: 2,
  safe: 3,
};

const ALLOWED_EXPIRY_STATUSES = new Set([
  "safe",
  "expiring_soon",
  "expired",
  "unreadable",
]);

function sortByUrgencyAndDate(items) {
  return [...items].sort((a, b) => {
    const statusA = getCabinetItemFlags(a).effectiveExpiryStatus;
    const statusB = getCabinetItemFlags(b).effectiveExpiryStatus;
    const rankA = EXPIRY_URGENCY_RANK[statusA] ?? 2;
    const rankB = EXPIRY_URGENCY_RANK[statusB] ?? 2;
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export async function GET(request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const familyMember = (searchParams.get("familyMember") || "").trim();
  const expiryStatus = (searchParams.get("expiryStatus") || "").trim();

  try {
    await connectDB();

    const allItems = await CabinetItem.find({ userId: session.userId })
      .sort({ createdAt: -1 })
      .lean();

    const alerts = analyzeCabinetAlerts(allItems);

    const summary = {
      total: allItems.length,
      safeCount: allItems.filter(
        (item) => getCabinetItemFlags(item).effectiveExpiryStatus === "safe"
      ).length,
      attentionCount: alerts.expiredCount + alerts.expiringSoonCount,
      expiredCount: alerts.expiredCount,
      expiringSoonCount: alerts.expiringSoonCount,
      lowStockCount: alerts.lowStockCount,
      totalAlertItems: alerts.totalAlertItems,
    };

    const filtered = allItems.filter((item) => {
      if (
        familyMember &&
        familyMember.toLowerCase() !== "all" &&
        (item.familyMember || "Self").toLowerCase() !==
          familyMember.toLowerCase()
      ) {
        return false;
      }
      if (
        expiryStatus &&
        expiryStatus !== "all" &&
        ALLOWED_EXPIRY_STATUSES.has(expiryStatus) &&
        getCabinetItemFlags(item).effectiveExpiryStatus !== expiryStatus
      ) {
        return false;
      }
      return true;
    });

    return NextResponse.json(
      { items: sortByUrgencyAndDate(filtered), summary },
      { status: 200 }
    );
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
      quantity: data.quantity ?? null,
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
