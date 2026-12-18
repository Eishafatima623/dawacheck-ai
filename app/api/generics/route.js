import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { findGenericAlternatives } from "@/lib/gemini";
import { genericFinderSchema } from "@/lib/validators";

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

  const parsed = genericFinderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Please enter a medicine brand or generic salt.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await findGenericAlternatives({
      query: parsed.data.query,
    });

    return NextResponse.json(
      {
        ...result,
        disclaimer:
          "Prices vary by pack size and pharmacy. Confirm identical salt and milligram strength with a licensed pharmacist before substituting.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/generics error:", error);
    return NextResponse.json(
      { error: "Unable to find generic alternatives right now." },
      { status: 500 }
    );
  }
}
