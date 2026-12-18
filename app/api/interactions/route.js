import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { analyzeMultiMedicineInteractions } from "@/lib/gemini";
import { multiInteractionSchema } from "@/lib/validators";

export const maxDuration = 30;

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

  const parsed = multiInteractionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Please provide 2 to 4 medicine names.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await analyzeMultiMedicineInteractions({
      medicines: parsed.data.medicines,
    });

    return NextResponse.json(
      {
        ...result,
        disclaimer:
          "For informational reference only; not medical advice. Consult a licensed pharmacist or doctor before combining medicines.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/interactions error:", error);
    return NextResponse.json(
      { error: "Unable to check drug interactions right now." },
      { status: 500 }
    );
  }
}
