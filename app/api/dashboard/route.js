import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import CabinetItem from "@/models/CabinetItem";
import Scan from "@/models/Scan";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    await connectDB();

    const userId = session.userId;

    const [totalScans, safeCount, attentionCount, cabinetCount, recentScans] =
      await Promise.all([
        Scan.countDocuments({ userId }),
        Scan.countDocuments({ userId, expiryStatus: "safe" }),
        Scan.countDocuments({
          userId,
          expiryStatus: { $in: ["expired", "expiring_soon"] },
        }),
        CabinetItem.countDocuments({ userId }),
        Scan.find({ userId }).sort({ createdAt: -1 }).limit(5).lean(),
      ]);

    return NextResponse.json(
      {
        totalScans,
        safeCount,
        attentionCount,
        cabinetCount,
        recentScans,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Failed to load dashboard summary." },
      { status: 500 }
    );
  }
}
