import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { analyzeSymptomsWithAI } from "@/lib/gemini";
import { symptomCheckSchema } from "@/lib/validators";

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

  const parsed = symptomCheckSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Please describe your symptoms cleanly.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await analyzeSymptomsWithAI({
      symptoms: parsed.data.symptoms,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("POST /api/symptoms error:", error);
    return NextResponse.json(
      { error: "Unable to analyze symptoms right now." },
      { status: 500 }
    );
  }
}
