import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import {
  createSessionToken,
  getServerSession,
  getSessionCookieOptions,
} from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { settingsUpdateSchema } from "@/lib/validators";
import User from "@/models/User";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    await connectDB();

    const user = await User.findById(session.userId)
      .select("name email preferredLanguage createdAt")
      .lean();

    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    return NextResponse.json(
      {
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          preferredLanguage: user.preferredLanguage || "en",
          createdAt: user.createdAt,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json(
      { error: "Failed to load user settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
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

  const parsed = settingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Invalid settings update.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { name, preferredLanguage, currentPassword, newPassword } = parsed.data;

  if (!name && !preferredLanguage && !newPassword) {
    return NextResponse.json(
      { error: "No settings changes provided." },
      { status: 400 }
    );
  }

  try {
    await connectDB();

    const user = await User.findById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (newPassword) {
      const isCurrentValid = await bcrypt.compare(
        currentPassword || "",
        user.passwordHash
      );
      if (!isCurrentValid) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 400 }
        );
      }
      user.passwordHash = await bcrypt.hash(newPassword, 10);
    }

    if (name !== undefined) {
      user.name = name;
    }

    if (preferredLanguage !== undefined) {
      user.preferredLanguage = preferredLanguage;
    }

    await user.save();

    const userPayload = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      preferredLanguage: user.preferredLanguage || "en",
      createdAt: user.createdAt,
    };

    const token = await createSessionToken(userPayload);
    const response = NextResponse.json(
      {
        user: userPayload,
        message: newPassword
          ? "Password updated successfully."
          : "Profile preferences saved.",
      },
      { status: 200 }
    );
    const cookieOpts = getSessionCookieOptions();
    response.cookies.set(cookieOpts.name, token, cookieOpts);
    return response;
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json(
      { error: "Failed to update settings." },
      { status: 500 }
    );
  }
}
