import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { checkMedicineInteractionsWithAI } from "@/lib/gemini";
import { findDuplicateSaltsLocally } from "@/lib/interactions";
import { interactionCheckSchema } from "@/lib/validators";
import CabinetItem from "@/models/CabinetItem";

export const maxDuration = 60;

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

  const parsed = interactionCheckSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid interaction request." },
      { status: 400 }
    );
  }

  const { medicineName, genericFormula, familyMember, useAi } = parsed.data;

  try {
    await connectDB();

    const allItems = await CabinetItem.find({ userId: session.userId })
      .sort({ createdAt: -1 })
      .lean();

    const relevantItems =
      familyMember && familyMember !== "All"
        ? allItems.filter(
            (item) =>
              (item.familyMember || "Self").toLowerCase() ===
              familyMember.toLowerCase()
          )
        : allItems;

    const duplicateSalts = findDuplicateSaltsLocally({
      targetName: medicineName,
      targetFormula: genericFormula,
      cabinetItems: allItems,
      familyMember,
    });

    let aiInteractions = [];
    let aiRisk = "none";
    let aiChecked = false;
    let aiNote = "";

    const hasEnoughToCompare = medicineName
      ? relevantItems.length >= 1
      : relevantItems.length >= 2;

    if (useAi && hasEnoughToCompare) {
      try {
        const aiResult = await checkMedicineInteractionsWithAI({
          targetMedicine: medicineName
            ? { medicineName, genericFormula }
            : null,
          cabinetList: relevantItems,
        });
        aiInteractions = aiResult.interactions || [];
        aiRisk = aiResult.overallRisk || "none";
        aiChecked = true;
      } catch (err) {
        console.warn("AI interaction check skipped/fallback:", err?.message);
        aiNote =
          "AI interaction screening is temporarily busy; showing instant local duplicate-salt checks.";
      }
    }

    let overallRisk = "none";
    if (
      duplicateSalts.length > 0 ||
      aiRisk === "warning" ||
      aiInteractions.some((i) => i.severity === "warning")
    ) {
      overallRisk = "warning";
    } else if (aiRisk === "caution" || aiInteractions.length > 0) {
      overallRisk = "caution";
    }

    return NextResponse.json(
      {
        duplicateSalts,
        aiInteractions,
        overallRisk,
        checkedCount: relevantItems.length,
        aiChecked,
        aiNote,
        disclaimer:
          "For informational reference only; not medical advice. Consult a licensed pharmacist or doctor before combining medicines.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/cabinet/interactions error:", error);
    return NextResponse.json(
      { error: "Unable to check cabinet interactions right now." },
      { status: 500 }
    );
  }
}
