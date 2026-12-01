import { NextRequest, NextResponse } from "next/server";
import { createSession, isSecureRequest } from "@/lib/sessions";
import { EDError, validateED2FA } from "@/lib/services/ecoledirecte";
import { withLog } from "@/lib/logger";

async function handler(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json();
    const { twoFAToken, answer, password, uuid } = body;
    const username = typeof body.username === "string" ? body.username.trim() : "";

    if (!twoFAToken || !answer || !username || !password || !uuid) {
      return NextResponse.json({ error: "Données manquantes" }, { status: 400 });
    }

    const result = await validateED2FA(twoFAToken, answer, username, password, uuid);

    const session = createSession({
      service: "ecoledirecte",
      student: result.student,
      edToken: result.token,
      edAccountId: result.accountId,
      edAccountType: result.accountType,
      role: result.role,
      children: result.children,
      modules: result.modules,
      schoolLogo: result.schoolLogo,
    });

    const response = NextResponse.json({
      id: session.id,
      service: session.service,
      student: session.student,
      role: session.role ?? "student",
      children: session.children ?? [],
      modules: session.modules ?? [],
      activeChildId: session.activeChildId,
      schoolLogo: session.schoolLogo,
    });
    response.cookies.set("session_id", session.id, {
      httpOnly: true,
      secure: isSecureRequest(req),
      sameSite: "lax",
      path: "/",
      maxAge: 24 * 60 * 60,
    });
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur de vérification";
    const status = err instanceof EDError ? err.status : 401;
    return NextResponse.json({ error: message }, { status });
  }
}

export const POST = withLog(handler);
