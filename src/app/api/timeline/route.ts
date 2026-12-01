import { NextRequest, NextResponse } from "next/server";
import { getSession, targetAccountId } from "@/lib/sessions";
import { getEDTimeline } from "@/lib/services/ecoledirecte";
import { withLog } from "@/lib/logger";

/** "Quoi de neuf": the student's feed of new grades, absences, documents and messages. */
async function handler(req: NextRequest): Promise<NextResponse> {
  const sessionId = req.cookies.get("session_id")?.value;
  if (!sessionId) return NextResponse.json({ error: "Non connecté" }, { status: 401 });

  const session = getSession(sessionId);
  if (!session) return NextResponse.json({ error: "Session expirée" }, { status: 401 });

  // Pronote has no equivalent feed; an empty list keeps the home page whole.
  if (session.service !== "ecoledirecte" || !session.edToken || !session.edAccountId) {
    return NextResponse.json([]);
  }

  try {
    const { events, newToken } = await getEDTimeline(session.edToken, targetAccountId(session));
    session.edToken = newToken;
    return NextResponse.json(events);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const GET = withLog(handler);
