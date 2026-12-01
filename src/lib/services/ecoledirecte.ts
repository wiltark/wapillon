// École Directe API service
// Compatible with BlocksDirecte format (Scoly)

import type {
  AccountRole,
  ChildInfo,
  SchoolModule,
  StudentInfo,
  TimetableEntry,
  Grade,
  HomeworkEntry,
  HomeworkDocument,
  InvoiceEntry,
  MessageEntry,
  MessageFolder,
  NewsEntry,
  AttendanceEntry,
  TimelineEvent,
} from "./types";
import { renderMarkdown, sanitizeMessageHtml } from "../sanitize";

/**
 * Routes a remote image through our own proxy, so opening a message does not
 * disclose the reader's IP to whoever hosts the image.
 */
function proxyImageUrl(src: string): string {
  if (src.startsWith("data:")) return src;
  const full = src.startsWith("http")
    ? src
    : `https://api.ecoledirecte.com${src.startsWith("/") ? "" : "/"}${src}`;
  return `/api/homework/image?url=${encodeURIComponent(full)}`;
}

/** The school's logo as ED reports it (absolute, protocol-relative or a path). */
function schoolLogoUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  const src = raw.trim().startsWith("//") ? `https:${raw.trim()}` : raw.trim();
  return proxyImageUrl(src);
}

/**
 * Teachers are served from a different host than families and students. Getting
 * this wrong returns an auth error rather than a helpful message, so the host is
 * always derived from the role instead of being hardcoded.
 */
const HOSTS = {
  default: "https://api.ecoledirecte.com/v3",
  teacher: "https://apip.ecoledirecte.com/v3",
} as const;

// Kept in step with BlocksDirecte (Papillon's ED client), which moved to 8.0.0
// in the same change that followed ED's 2FA header rename (BlocksHub/BlocksDirecte@6838d66).
const API_VERSION = "8.0.0";
export const USER_AGENT = `BlocksDirecte/1.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148  EDMOBILE v${API_VERSION}`;

/** An error whose message is safe to show the user, with the HTTP status our API should answer. */
export class EDError extends Error {
  constructor(message: string, public readonly status = 401, public readonly code?: number) {
    super(message);
    this.name = "EDError";
  }
}

/** Adds the client version to a path, as ED's own apps do on every call. */
function withVersion(path: string): string {
  if (/[?&]v=/.test(path)) return path;
  return `${path}${path.includes("?") ? "&" : "?"}v=${API_VERSION}`;
}

/**
 * POST to ED and parse its JSON envelope without trusting it to be JSON: a
 * maintenance page or a blocked request comes back as HTML, and `res.json()`
 * would surface that as an unreadable SyntaxError on the login screen.
 */
async function edPost(
  url: string,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ json: any; headers: Headers }> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { ...getHeaders(), ...extraHeaders },
      body: makeBody(body),
      redirect: "manual",
    });
  } catch (err) {
    const cause = err instanceof Error ? err.message : String(err);
    throw new EDError(`Impossible de joindre École Directe (${cause})`, 502);
  }

  const text = await res.text();
  try {
    return { json: JSON.parse(text), headers: res.headers };
  } catch {
    console.error(`[ed] Non-JSON response (HTTP ${res.status}) for ${url}:`, text.slice(0, 200));
    throw new EDError(
      "École Directe ne répond pas correctement pour le moment. Réessayez dans quelques minutes.",
      502
    );
  }
}

/**
 * ED already writes its refusals in French; only the bad-credentials case is
 * reworded. The code is kept in the fallback so a report can be diagnosed.
 */
function loginErrorMessage(code: number, message?: string): string {
  if (code === 505) return "Identifiant ou mot de passe incorrect.";
  return message || `Connexion refusée par École Directe (code ${code}).`;
}

/** `typeCompte` as École Directe reports it on the login response. */
export function roleFromTypeCompte(typeCompte: string): AccountRole {
  if (typeCompte === "P") return "teacher";
  // "1" is a family account; "2" appears for some second-guardian logins.
  if (typeCompte === "1" || typeCompte === "2") return "parent";
  return "student";
}

function baseUrlFor(role: AccountRole): string {
  return role === "teacher" ? HOSTS.teacher : HOSTS.default;
}

function getHeaders(token?: string): Record<string, string> {
  const h: Record<string, string> = {
    // ED is lenient about the missing "application/" prefix, but the correct
    // media type is what its own clients send.
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": USER_AGENT,
  };
  if (token) h["X-Token"] = token;
  return h;
}

function makeBody(data: Record<string, unknown> = {}): string {
  return new URLSearchParams({ data: JSON.stringify(data) }).toString();
}

async function edFetch(
  path: string,
  token: string,
  body: Record<string, unknown> = {},
  role: AccountRole = "student"
) {
  let res: Response;
  try {
    res = await fetch(`${baseUrlFor(role)}${withVersion(path)}`, {
      method: "POST",
      headers: getHeaders(token),
      body: makeBody(body),
    });
  } catch (err) {
    // A transport failure is not an auth problem — say so, rather than letting
    // the caller report "identifiants incorrects" for a network outage.
    const cause = err instanceof Error ? err.message : String(err);
    throw new Error(`Impossible de joindre École Directe (${cause})`);
  }

  const text = await res.text();
  if (!text || !text.trim()) {
    throw new Error(`ED API returned empty response for ${path}`);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`ED API returned invalid JSON for ${path}`);
  }

  if (json.code !== 200) {
    throw new Error(json.message || `ED API Error (${json.code})`);
  }
  return { data: json.data, token: json.token || token };
}

/**
 * Parent accounts address each child through their own id, and ED requires the
 * token context to be renewed before querying a child other than the default.
 */
export async function renewEDToken(
  token: string,
  accountId: number
): Promise<{ newToken: string }> {
  const { token: newToken } = await edFetch("/renewtoken.awp?verbe=post", token, {
    idEleve: accountId,
  });
  return { newToken };
}

export interface EDLoginResult {
  student: StudentInfo;
  /** Proxied URL of the school's logo, when ED provides one. */
  schoolLogo?: string;
  token: string;
  accountId: number;
  accountType: string;
  role: AccountRole;
  /** Parent accounts only: every child this login can see. */
  children: ChildInfo[];
  /** Features this school has enabled. */
  modules: SchoolModule[];
}

export interface ED2FAChallenge {
  twoFactor: true;
  twoFAToken: string;
  question: string;
  propositions: string[];
  /** Raw base64 values to send back to ED */
  rawPropositions: string[];
  /** Device id ED ties the 2FA keys to: the re-login must send the same one. */
  uuid: string;
  /** Credentials to re-login after 2FA */
  username: string;
  password: string;
}

function extractAccount(account: Record<string, unknown>): StudentInfo {
  const profile = account.profile as Record<string, unknown> | undefined;
  const classe = profile?.classe as Record<string, string> | undefined;
  return {
    id: String(account.id),
    firstName: (account.prenom as string) || "",
    lastName: (account.nom as string) || "",
    className: classe?.libelle || classe?.code || "",
    school: (account.nomEtablissement as string) || "",
  };
}

/**
 * Which features this school has switched on.
 *
 * Schools pick their own module set, so this is the only reliable way to know
 * whether the canteen, QCMs or digital textbooks exist for this account.
 */
function extractModules(account: Record<string, unknown>): SchoolModule[] {
  const modules = account.modules;
  if (!Array.isArray(modules)) return [];

  return (modules as Record<string, unknown>[])
    .filter((m) => m && typeof m.code === "string")
    .map((m) => ({
      code: String(m.code),
      enabled: m.enable !== false,
      order: typeof m.ordre === "number" ? m.ordre : undefined,
      badge: typeof m.badge === "number" ? m.badge : undefined,
    }));
}

/**
 * Children hang off `profile.eleves` on a family account. Each one carries its
 * own id, which is what every student-scoped call must use — not the parent's.
 */
function extractChildren(account: Record<string, unknown>): ChildInfo[] {
  const profile = account.profile as Record<string, unknown> | undefined;
  const eleves = profile?.eleves;
  if (!Array.isArray(eleves)) return [];

  return (eleves as Record<string, unknown>[]).map((child) => {
    const classe = child.classe as Record<string, string> | undefined;
    return {
      id: String(child.id),
      firstName: (child.prenom as string) || "",
      lastName: (child.nom as string) || "",
      className: classe?.libelle || classe?.code || "",
      school: (child.nomEtablissement as string) || (account.nomEtablissement as string) || "",
    };
  });
}

export async function loginEcoleDirecte(
  username: string,
  password: string,
  fa?: { cn: string; cv: string },
  uuid: string = crypto.randomUUID()
): Promise<EDLoginResult | ED2FAChallenge> {
  // Same body as BlocksDirecte (what Papillon sends today). The 2FA keys go at
  // the top level; `fa` is kept as well for the older shape, ED ignores extras.
  const loginPayload: Record<string, unknown> = {
    isReLogin: false,
    identifiant: username,
    motdepasse: password,
    sesouvenirdemoi: true,
    uuid,
  };
  if (fa) {
    loginPayload.cn = fa.cn;
    loginPayload.cv = fa.cv;
    loginPayload.fa = [fa];
  }

  // Login always goes through the family/student host: the response is what
  // tells us whether this is a teacher, so the host cannot be chosen earlier.
  const { json, headers } = await edPost(`${HOSTS.default}/login.awp?v=${API_VERSION}`, loginPayload);

  // Code 250 = 2FA required
  if (json.code === 250) {
    if (fa) {
      throw new EDError("École Directe redemande la double authentification. Reconnectez-vous.");
    }

    // ED renamed this header from X-Token to 2FA-Token in August 2026; older
    // responses carried it in the body, so every place is tried.
    const twoFAToken = headers.get("2fa-token") || headers.get("x-token") || json.token || "";
    if (!twoFAToken) {
      throw new EDError("École Directe n'a pas fourni de jeton de vérification. Réessayez.", 502);
    }

    const { json: questionJson, headers: questionHeaders } = await edPost(
      `${HOSTS.default}/connexion/doubleauth.awp?verbe=get&v=${API_VERSION}`,
      {},
      { "2FA-Token": twoFAToken }
    );

    // Without this check a dead token showed an empty question with a free-text
    // field, where no answer could ever be accepted.
    if (questionJson.code !== 200) {
      console.error("[ed] doubleauth get failed:", questionJson.code, questionJson.message);
      throw new EDError(
        questionJson.code === 520
          ? "La vérification École Directe a expiré. Reconnectez-vous."
          : questionJson.message || "Impossible d'obtenir la question de sécurité.",
        502,
        questionJson.code
      );
    }

    const rawPropositions: string[] = questionJson.data?.propositions || [];
    if (rawPropositions.length === 0) {
      throw new EDError("École Directe n'a proposé aucune réponse à la question de sécurité. Réessayez.", 502);
    }
    const question = decodeBase64(questionJson.data?.question || "") || "Question de sécurité";
    const propositions: string[] = rawPropositions.map((p: string) => decodeBase64(p));

    return {
      twoFactor: true,
      twoFAToken: questionHeaders.get("2fa-token") || twoFAToken,
      question,
      propositions,
      rawPropositions,
      uuid,
      username,
      password,
    };
  }

  if (json.code !== 200) {
    console.error("[ed] login refused:", json.code, json.message);
    throw new EDError(loginErrorMessage(json.code, json.message), 401, json.code);
  }

  const account = json.data.accounts?.[0];
  if (!account) throw new Error("Aucun compte trouvé");

  const accountType = account.typeCompte || "E";
  const role = roleFromTypeCompte(accountType);
  const children = role === "parent" ? extractChildren(account) : [];

  // A family account's own name is the parent's; the header should show whose
  // data is on screen, so fall back to the first child when there is one.
  const student =
    role === "parent" && children.length > 0
      ? { ...children[0], id: children[0].id }
      : extractAccount(account);

  return {
    student,
    token: json.token,
    accountId: account.id,
    accountType,
    role,
    children,
    modules: extractModules(account),
    schoolLogo: schoolLogoUrl(account.logoEtablissement),
  };
}

/**
 * Validate the 2FA answer, get cn/cv keys, then re-login with them.
 */
export async function validateED2FA(
  twoFAToken: string,
  answer: string,
  username: string,
  password: string,
  uuid: string
): Promise<EDLoginResult> {
  // `answer` is the proposition exactly as ED sent it, still base64-encoded.
  const { json } = await edPost(
    `${HOSTS.default}/connexion/doubleauth.awp?verbe=post&v=${API_VERSION}`,
    { choix: answer },
    { "2FA-Token": twoFAToken }
  );

  if (json.code !== 200) {
    console.error("[ed] doubleauth post failed:", json.code, json.message);
    // ED allows one answer per token, so either way the user must start over.
    throw new EDError(
      json.code === 520
        ? "La vérification École Directe a expiré. Reconnectez-vous."
        : "Réponse incorrecte à la question de sécurité. Reconnectez-vous pour en obtenir une nouvelle.",
      401,
      json.code
    );
  }

  const cn = json.data?.cn || "";
  const cv = json.data?.cv || "";
  if (!cn || !cv) {
    throw new EDError("École Directe n'a pas renvoyé les clés de vérification. Reconnectez-vous.", 502);
  }

  // Re-login with the keys, from the same device id the challenge was issued to.
  const loginResult = await loginEcoleDirecte(username, password, { cn, cv }, uuid);
  if ("twoFactor" in loginResult) {
    throw new EDError("École Directe redemande la double authentification. Reconnectez-vous.");
  }
  return loginResult;
}

export async function getEDGrades(
  token: string,
  accountId: number
): Promise<{ grades: Grade[]; newToken: string }> {
  const { data, token: newToken } = await edFetch(
    `/eleves/${accountId}/notes.awp?verbe=get`,
    token
  );

  // Period labels ("1er Trimestre") keyed by the code each grade carries.
  const periodLabels = new Map<string, string>();
  if (Array.isArray(data?.periodes)) {
    for (const p of data.periodes) {
      if (p?.codePeriode && p?.periode) periodLabels.set(String(p.codePeriode), String(p.periode));
    }
  }

  const grades: Grade[] = [];
  if (data?.notes) {
    for (const note of data.notes) {
      // Skip non-numeric grades
      const value = parseFloat(String(note.valeur).replace(",", "."));
      const outOf = parseFloat(String(note.noteSur).replace(",", "."));
      if (isNaN(value) || isNaN(outOf)) continue;

      grades.push({
        id: String(note.id || `${note.codeMatiere}-${note.dateSaisie}`),
        subject: note.libelleMatiere || note.codeMatiere || "Inconnu",
        // `devoir` is the assessment's own name; the type is only a fallback.
        title: note.devoir || note.typeDevoir || "Évaluation",
        value,
        outOf,
        coefficient: parseFloat(String(note.coef).replace(",", ".")) || 1,
        date: note.date || note.dateSaisie || "",
        classAverage: parseFloat(String(note.moyenneClasse).replace(",", ".")) || undefined,
        classMin: parseFloat(String(note.minClasse).replace(",", ".")) || undefined,
        classMax: parseFloat(String(note.maxClasse).replace(",", ".")) || undefined,
        period: note.codePeriode ? String(note.codePeriode) : undefined,
        periodLabel: note.codePeriode ? periodLabels.get(String(note.codePeriode)) : undefined,
        kind: note.typeDevoir || undefined,
        significant: note.nonSignificatif !== true,
        comment: typeof note.commentaire === "string" && note.commentaire.trim() ? note.commentaire.trim() : undefined,
      });
    }
  }

  return { grades, newToken };
}

export async function getEDTimetable(
  token: string,
  accountId: number,
  dateStart: string,
  dateEnd: string
): Promise<{ entries: TimetableEntry[]; newToken: string }> {
  const { data, token: newToken } = await edFetch(
    `/E/${accountId}/emploidutemps.awp?verbe=get`,
    token,
    { dateDebut: dateStart, dateFin: dateEnd, avecTrous: false }
  );

  const entries: TimetableEntry[] = [];
  if (Array.isArray(data)) {
    for (const item of data) {
      entries.push({
        id: String(item.id || Math.random()),
        subject: item.matiere || "Cours",
        teacher: item.prof || "",
        room: item.salle || "",
        start: item.start_date || item.debut || "",
        end: item.end_date || item.fin || "",
        color: item.color || "#3b82f6",
        status: item.isAnnule ? "cancelled" : item.isModifie ? "modified" : "normal",
      });
    }
  }

  return { entries, newToken };
}

export async function getEDHomework(
  token: string,
  accountId: number
): Promise<{ homework: HomeworkEntry[]; newToken: string }> {
  const { data, token: newToken } = await edFetch(
    `/Eleves/${accountId}/cahierdetexte.awp?verbe=get`,
    token
  );

  if (!data) return { homework: [], newToken };

  // Collect dates that need a detail fetch (aFaire === true → no inline description)
  const datesToFetch = new Set<string>();
  for (const [date, items] of Object.entries(data)) {
    if (!Array.isArray(items)) continue;
    for (const item of items as Record<string, unknown>[]) {
      if (item.aFaire === true) datesToFetch.add(date);
    }
  }

  // Fetch all date details in parallel; build maps: idDevoir → description / documents / images
  const descMap: Record<string, string> = {};
  const docsMap: Record<string, { id: number; name: string }[]> = {};
  const htmlMap: Record<string, string> = {}; // idDevoir → sanitized HTML
  const teacherMap: Record<string, string> = {};
  await Promise.all(
    [...datesToFetch].map(async (date) => {
      try {
        const { data: detail } = await edFetch(
          `/Eleves/${accountId}/cahierdetexte/${date}.awp?verbe=get`,
          newToken
        );
        // detail = { date, matieres: [{ aFaire: { idDevoir, contenu, documents, ... } }] }
        const matieres = (detail as Record<string, unknown>)?.matieres;
        if (!Array.isArray(matieres)) return;
        for (const seance of matieres as Record<string, unknown>[]) {
          const af = seance.aFaire;
          if (typeof af === "object" && af !== null) {
            const afObj = af as Record<string, unknown>;
            const id = afObj.idDevoir ?? afObj.id;
            if (id == null) continue;
            const key = String(id);
            if (seance.nomProf) teacherMap[key] = String(seance.nomProf).trim();
            if (afObj.contenu) {
              const html = decodeBase64(String(afObj.contenu));
              // Teacher-written HTML is untrusted: it goes through the real
              // sanitizer, which also routes images through our proxy.
              htmlMap[key] = sanitizeMessageHtml(html, proxyImageUrl);
              const raw = stripHtml(html);
              if (raw) descMap[key] = raw;
            }
            if (Array.isArray(afObj.documents)) {
              docsMap[key] = (afObj.documents as Record<string, unknown>[]).map((d) => ({
                id: Number(d.id),
                name: String(d.libelle || d.name || `Document ${d.id}`),
              }));
            }
          }
        }
      } catch {
        // detail fetch is best-effort
      }
    })
  );

  const homework: HomeworkEntry[] = [];
  for (const [date, items] of Object.entries(data)) {
    if (!Array.isArray(items)) continue;
    for (const item of items as Record<string, unknown>[]) {
      const aFaire  = item.aFaire;
      const contenu = item.contenu;
      const subject = String(item.matiere || "Inconnu");
      const devoirId = item.idDevoir != null ? String(item.idDevoir) : "";

      let done = Boolean(item.effectue);
      let description = "";
      let descriptionHtml: string | undefined;

      const processHtml = (html: string) => {
        description = stripHtml(html);
        if (html.trim()) descriptionHtml = sanitizeMessageHtml(html, proxyImageUrl);
      };

      if (typeof aFaire === "object" && aFaire !== null) {
        const af = aFaire as Record<string, unknown>;
        processHtml(decodeBase64(String(af.contenu || "")));
        if (af.effectue !== undefined) done = Boolean(af.effectue);
      } else if (typeof aFaire === "string") {
        processHtml(decodeBase64(aFaire));
      } else if (typeof contenu === "string") {
        processHtml(decodeBase64(contenu));
      } else if (aFaire === true && devoirId) {
        description = descMap[devoirId] ?? "";
        descriptionHtml = htmlMap[devoirId];
      }

      if (!aFaire && !contenu) continue;

      const firstLine = description.split("\n").find((l) => l.trim()) || description;
      const title = firstLine.length > 80 ? firstLine.substring(0, 80) + "…" : firstLine || subject;
      const documents = devoirId && docsMap[devoirId] ? docsMap[devoirId] : undefined;

      homework.push({
        id: devoirId || `${date}-${Math.random()}`,
        subject,
        title,
        description,
        descriptionHtml,
        documents,
        dueDate: date,
        done,
        isTest: Boolean(item.interrogation),
        givenOn: typeof item.donneLe === "string" ? item.donneLe : undefined,
        teacher: devoirId ? teacherMap[devoirId] : undefined,
      });
    }
  }

  return { homework, newToken };
}

export async function markEDHomeworkDone(
  token: string,
  accountId: number,
  homeworkId: string,
  done: boolean
): Promise<{ newToken: string }> {
  const id = Number(homeworkId);
  const { token: newToken } = await edFetch(
    `/Eleves/${accountId}/cahierdetexte.awp?verbe=put`,
    token,
    {
      idDevoirsEffectues:    done ? [id] : [],
      idDevoirsNonEffectues: done ? [] : [id],
    }
  );
  return { newToken };
}

export async function getEDNews(
  token: string,
  accountId: number
): Promise<{ news: NewsEntry[]; newToken: string }> {
  let data: unknown;
  let newToken = token;
  try {
    ({ data, token: newToken } = await edFetch(
      `/eleves/${accountId}/actualites.awp?verbe=get`,
      token
    ));
  } catch {
    // Endpoint may return empty body when school doesn't use this feature
    return { news: [], newToken: token };
  }

  const newsItems: NewsEntry[] = [];
  if (Array.isArray(data)) {
    for (const item of data) {
      const html = decodeBase64(item.contenu || "");
      newsItems.push({
        id: String(item.id || Math.random()),
        title: item.titre || "Sans titre",
        content: stripHtml(html),
        contentHtml: sanitizeMessageHtml(html, proxyImageUrl),
        date: item.date || "",
        author: item.auteur || "Établissement",
        category: "info",
      });
    }
  }

  return { news: newsItems, newToken };
}

export async function getEDAttendance(
  token: string,
  accountId: number
): Promise<{ records: AttendanceEntry[]; newToken: string }> {
  const { data, token: newToken } = await edFetch(
    `/eleves/${accountId}/viescolaire.awp?verbe=get`,
    token
  );

  const records: AttendanceEntry[] = [];

  if (data?.absencesRetards) {
    for (const item of data.absencesRetards) {
      records.push({
        id: String(item.id || Math.random()),
        type: item.typeElement === "Retard" ? "late" : "absence",
        date: item.date || "",
        startTime: item.displayDate || "",
        endTime: item.dateFin || undefined,
        reason: item.motif || undefined,
        justified: Boolean(item.justifie),
        subject: item.matiere || undefined,
        label: plainText(item.libelle),
        givenBy: plainText(item.par),
        comment: plainText(item.commentaire),
      });
    }
  }

  if (data?.sanctionsEncouragements) {
    for (const item of data.sanctionsEncouragements) {
      if (item.typeElement === "Punition") {
        records.push({
          id: String(item.id || Math.random()),
          type: "punishment",
          date: item.date || "",
          startTime: "",
          reason: item.motif || item.libelle || "",
          justified: true,
          label: plainText(item.libelle),
          givenBy: plainText(item.par),
          work: plainText(item.aFaire),
          comment: plainText(item.commentaire),
        });
      }
    }
  }

  return { records, newToken };
}

/** An optional free-text field as plain text, or undefined when empty. */
function plainText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return stripHtml(value) || undefined;
}

function stripHtml(str: string): string {
  return str
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeBase64(str: string): string {
  if (!str) return "";
  try {
    return Buffer.from(str, "base64").toString("utf-8");
  } catch {
    return str;
  }
}

/* ── Messaging ────────────────────────────────────────────────────────────── */

/**
 * Mailboxes live under a different segment per role: families and students each
 * read their own, teachers read theirs from the `apip` host.
 */
function messagesPath(role: AccountRole, accountId: number): string {
  if (role === "teacher") return `/enseignants/${accountId}/messages.awp`;
  if (role === "parent") return `/familles/${accountId}/messages.awp`;
  return `/eleves/${accountId}/messages.awp`;
}

export async function getEDMessages(
  token: string,
  accountId: number,
  role: AccountRole = "student",
  folderId?: number,
  /** School year the mailbox should read from, e.g. "2024" for 2024-2025. Empty string means "current". */
  year = ""
): Promise<{ messages: MessageEntry[]; folders: MessageFolder[]; newToken: string }> {
  const query = new URLSearchParams({ verbe: "get", orderBy: "date", order: "desc" });
  if (folderId != null) query.set("idClasseur", String(folderId));

  let data: unknown;
  let newToken = token;
  try {
    ({ data, token: newToken } = await edFetch(
      `${messagesPath(role, accountId)}?${query.toString()}`,
      token,
      { anneeMessages: year },
      role
    ));
  } catch {
    // Schools can disable messaging entirely; an empty inbox beats an error page.
    return { messages: [], folders: [], newToken: token };
  }

  const payload = data as Record<string, unknown> | undefined;
  const received = (payload?.messages as Record<string, unknown> | undefined)?.received;

  const folders: MessageFolder[] = Array.isArray(payload?.classeurs)
    ? (payload.classeurs as Record<string, unknown>[]).map((c) => ({
        id: Number(c.id),
        name: String(c.libelle || "Dossier"),
      }))
    : [];

  const messages: MessageEntry[] = Array.isArray(received)
    ? (received as Record<string, unknown>[]).map((m) => {
        const from = m.from as Record<string, unknown> | undefined;
        const files = m.files as Record<string, unknown>[] | undefined;
        return {
          id: String(m.id),
          subject: String(m.subject || "(sans objet)"),
          preview: stripHtml(decodeBase64(String(m.content || ""))).slice(0, 180),
          from: from
            ? `${from.prenom ?? ""} ${from.nom ?? ""}`.trim() || String(from.libelle ?? "")
            : "Expéditeur inconnu",
          date: String(m.date || ""),
          read: Boolean(m.read),
          hasAttachments: Array.isArray(files) && files.length > 0,
        };
      })
    : [];

  return { messages, folders, newToken };
}

/** Fetches one message's body. ED only sends it on the detail call. */
export async function getEDMessage(
  token: string,
  accountId: number,
  messageId: string,
  role: AccountRole = "student"
): Promise<{ message: MessageEntry | null; newToken: string }> {
  const base = messagesPath(role, accountId).replace(/\.awp$/, "");
  const { data, token: newToken } = await edFetch(
    `${base}/${messageId}.awp?verbe=get&mode=destinataire`,
    token,
    {},
    role
  );

  const m = data as Record<string, unknown> | undefined;
  if (!m) return { message: null, newToken };

  const from = m.from as Record<string, unknown> | undefined;
  const rawFiles = m.files as Record<string, unknown>[] | undefined;
  const raw = decodeBase64(String(m.content || ""));

  const files: HomeworkDocument[] | undefined = Array.isArray(rawFiles)
    ? rawFiles.map((f) => ({
        id: Number(f.id),
        name: String(f.libelle || f.name || `Fichier ${f.id}`),
      }))
    : undefined;

  // Senders write either HTML or plain text; plain text gets the small Markdown
  // pass so lists and emphasis survive. Both end up sanitized either way.
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(raw);
  const body = looksLikeHtml
    ? sanitizeMessageHtml(raw, proxyImageUrl)
    : sanitizeMessageHtml(renderMarkdown(raw), proxyImageUrl);

  return {
    message: {
      id: String(m.id ?? messageId),
      subject: String(m.subject || "(sans objet)"),
      preview: stripHtml(raw).slice(0, 180),
      bodyHtml: body,
      from: from
        ? `${from.prenom ?? ""} ${from.nom ?? ""}`.trim() || String(from.libelle ?? "")
        : "Expéditeur inconnu",
      date: String(m.date || ""),
      read: true,
      hasAttachments: Boolean(files?.length),
      files,
    },
    newToken,
  };
}

/* ── Invoices (parent accounts) ───────────────────────────────────────────── */

export async function getEDInvoices(
  token: string,
  accountId: number
): Promise<{ invoices: InvoiceEntry[]; newToken: string }> {
  let data: unknown;
  let newToken = token;
  try {
    ({ data, token: newToken } = await edFetch(
      `/familles/${accountId}/factures.awp?verbe=get`,
      token,
      {},
      "parent"
    ));
  } catch {
    // Not every school bills through ED.
    return { invoices: [], newToken: token };
  }

  const list = Array.isArray(data)
    ? data
    : ((data as Record<string, unknown> | undefined)?.factures as unknown[] | undefined) ?? [];

  const invoices: InvoiceEntry[] = (list as Record<string, unknown>[]).map((f) => ({
    id: String(f.id ?? f.idFacture ?? Math.random()),
    label: String(f.libelle || f.nom || "Facture"),
    date: String(f.date || f.dateFacture || ""),
    amount: parseFloat(String(f.montant ?? f.montantTTC ?? 0).replace(",", ".")) || 0,
    paid: Boolean(f.solde === 0 || f.paye),
    documentId: f.idDocument != null ? Number(f.idDocument) : undefined,
  }));

  return { invoices, newToken };
}

/* ── Teacher timetable ────────────────────────────────────────────────────── */

/**
 * Teachers read their schedule from `P/{id}` on the apip host.
 *
 * NOTE: written from community API docs and not verified against a real teacher
 * account — the shape of each entry may need adjusting.
 */
export async function getEDTeacherTimetable(
  token: string,
  accountId: number,
  dateStart: string,
  dateEnd: string
): Promise<{ entries: TimetableEntry[]; newToken: string }> {
  const { data, token: newToken } = await edFetch(
    `/P/${accountId}/emploidutemps.awp?verbe=get`,
    token,
    { dateDebut: dateStart, dateFin: dateEnd, avecTrous: false },
    "teacher"
  );

  const entries: TimetableEntry[] = [];
  if (Array.isArray(data)) {
    for (const item of data as Record<string, unknown>[]) {
      entries.push({
        id: String(item.id ?? Math.random()),
        subject: String(item.matiere || item.text || "Cours"),
        // For a teacher the useful "who" is the class, not the teacher.
        teacher: String(item.classe || item.classeLibelle || ""),
        room: String(item.salle || ""),
        start: String(item.start_date || item.debut || ""),
        end: String(item.end_date || item.fin || ""),
        color: String(item.color || "#3b82f6"),
        status: item.isAnnule ? "cancelled" : item.isModifie ? "modified" : "normal",
      });
    }
  }

  return { entries, newToken };
}

/* ── "Quoi de neuf" ────────────────────────────────────────────────────────── */

const TIMELINE_KINDS: Record<string, TimelineEvent["kind"]> = {
  Note: "grade",
  Abscence: "absence", // sic — ED's own spelling
  Absence: "absence",
  Document: "document",
  Messagerie: "message",
  VieScolaire: "schoollife",
};

/**
 * The student's personal feed, the "Quoi de neuf" column of ED's home page:
 * new grades, absences, documents and messages, newest first.
 */
export async function getEDTimeline(
  token: string,
  accountId: number
): Promise<{ events: TimelineEvent[]; newToken: string }> {
  let data: unknown;
  let newToken = token;
  try {
    ({ data, token: newToken } = await edFetch(`/eleves/${accountId}/timeline.awp?verbe=get`, token));
  } catch {
    // Not every school exposes the feed; an empty one is the honest answer.
    return { events: [], newToken: token };
  }

  const events: TimelineEvent[] = [];
  if (Array.isArray(data)) {
    for (const [i, item] of (data as Record<string, unknown>[]).entries()) {
      const clean = (v: unknown) => stripHtml(String(v ?? "")).replace(/\s+/g, " ").trim();
      events.push({
        id: `${item.typeElement ?? "evt"}-${item.idElement ?? i}-${i}`,
        date: String(item.date ?? ""),
        kind: TIMELINE_KINDS[String(item.typeElement)] ?? "other",
        title: clean(item.titre) || "Nouveauté",
        subtitle: clean(item.soustitre) || undefined,
        detail: clean(item.contenu) || undefined,
      });
    }
  }
  events.sort((a, b) => b.date.localeCompare(a.date));
  return { events, newToken };
}

/* ── School-authored content ──────────────────────────────────────────────── */

/**
 * A page or notice the school itself publishes.
 *
 * École Directe has no single "custom pages" endpoint. Schools publish their own
 * content through two places, and this merges them:
 *  - `timelineAccueilCommun` postits — free-form HTML notices on the home screen
 *  - `espacestravail` — shared workspaces (clubs, projects, year groups)
 */
export interface SchoolPage {
  id: string;
  kind: "notice" | "workspace";
  title: string;
  /** Sanitized HTML, safe to render. */
  bodyHtml?: string;
  author?: string;
  date?: string;
  /** Workspaces only. */
  memberCount?: number;
  isMember?: boolean;
}

export async function getEDSchoolPages(
  token: string,
  accountId: number
): Promise<{ pages: SchoolPage[]; newToken: string }> {
  const pages: SchoolPage[] = [];
  let newToken = token;

  // School-wide notice board. Not every school posts here.
  try {
    const { data, token: t } = await edFetch(
      `/E/${accountId}/timelineAccueilCommun.awp?verbe=get&maxLignes=50`,
      newToken
    );
    newToken = t;

    const postits = (data as Record<string, unknown> | undefined)?.postits;
    if (Array.isArray(postits)) {
      for (const p of postits as Record<string, unknown>[]) {
        const author = p.auteur as Record<string, unknown> | undefined;
        const html = decodeBase64(String(p.contenu || ""));
        pages.push({
          id: `notice-${p.id}`,
          kind: "notice",
          // Postits carry no title; use the first line as one.
          title: stripHtml(html).split("\n")[0]?.slice(0, 90) || "Information",
          bodyHtml: sanitizeMessageHtml(html, proxyImageUrl),
          author: author
            ? `${author.civilite ?? ""} ${author.prenom ?? ""} ${author.nom ?? ""}`.trim()
            : "Établissement",
          date: String(p.dateCreation || p.dateDebut || ""),
        });
      }
    }
  } catch {
    // Module disabled — fall through to workspaces.
  }

  // Shared workspaces the school has set up.
  try {
    const { data, token: t } = await edFetch(
      `/E/${accountId}/espacestravail.awp?verbe=get`,
      newToken
    );
    newToken = t;

    if (Array.isArray(data)) {
      for (const w of data as Record<string, unknown>[]) {
        const summary = decodeBase64(String(w.resume || ""));
        pages.push({
          id: `workspace-${w.id}`,
          kind: "workspace",
          title: String(w.titre || "Espace de travail"),
          bodyHtml: summary ? sanitizeMessageHtml(summary, proxyImageUrl) : undefined,
          author: String(w.creePar || ""),
          date: String(w.creeLe || ""),
          memberCount: typeof w.nbMembres === "number" ? w.nbMembres : undefined,
          isMember: Boolean(w.estMembre),
        });
      }
    }
  } catch {
    // Same — a school with neither simply has no custom pages.
  }

  return { pages, newToken };
}

/* ── Administrative documents ─────────────────────────────────────────────── */

export interface SchoolDocument {
  id: number;
  name: string;
  type: string;
  date?: string;
}

export async function getEDDocuments(
  token: string,
  accountId: number,
  role: AccountRole = "student"
): Promise<{ documents: SchoolDocument[]; newToken: string }> {
  // Families and students read from different endpoints.
  const path =
    role === "parent" ? "/familledocuments.awp?verbe=get" : "/elevesDocuments.awp?verbe=get";

  let data: unknown;
  let newToken = token;
  try {
    ({ data, token: newToken } = await edFetch(path, token, { idEleve: accountId }, role));
  } catch {
    return { documents: [], newToken: token };
  }

  const documents: SchoolDocument[] = [];
  const payload = data as Record<string, unknown> | undefined;
  if (!payload) return { documents, newToken };

  // The response groups files by category (notes, vie scolaire, factures…),
  // each an array under its own key.
  for (const [category, value] of Object.entries(payload)) {
    if (!Array.isArray(value)) continue;
    for (const doc of value as Record<string, unknown>[]) {
      if (doc?.id == null) continue;
      documents.push({
        id: Number(doc.id),
        name: String(doc.libelle || doc.nom || `Document ${doc.id}`),
        type: category,
        date: doc.date ? String(doc.date) : undefined,
      });
    }
  }

  return { documents, newToken };
}

/* ── Canteen menus ────────────────────────────────────────────────────────── */

export interface MenuDay {
  date: string;
  /** Course name → dishes, in the order the school lists them. */
  courses: { label: string; dishes: string[] }[];
}

export async function getEDMenus(
  token: string,
  accountId: number
): Promise<{ menus: MenuDay[]; newToken: string }> {
  let data: unknown;
  let newToken = token;
  try {
    ({ data, token: newToken } = await edFetch(
      `/menusRestaurationScolaire.awp?verbe=get`,
      token,
      { idEleve: accountId }
    ));
  } catch {
    return { menus: [], newToken: token };
  }

  const list = Array.isArray(data)
    ? data
    : ((data as Record<string, unknown> | undefined)?.menus as unknown[] | undefined) ?? [];

  const menus: MenuDay[] = [];
  for (const day of list as Record<string, unknown>[]) {
    const repas = day.repas;
    const courses: MenuDay["courses"] = [];

    if (Array.isArray(repas)) {
      for (const meal of repas as Record<string, unknown>[]) {
        const plats = meal.plats;
        if (!Array.isArray(plats)) continue;
        courses.push({
          label: String(meal.libelle || meal.type || "Repas"),
          dishes: (plats as Record<string, unknown>[]).map((p) =>
            String(p.libelle || p.nom || "")
          ).filter(Boolean),
        });
      }
    }

    if (courses.length > 0) {
      menus.push({ date: String(day.date || ""), courses });
    }
  }

  return { menus, newToken };
}

/* ── Personal cloud (MonCloud) ────────────────────────────────────────────── */

export interface CloudItem {
  /** ED's own path-shaped id, e.g. `\\CLOUD26\cloud\0442071M\E\912\file.pdf`. */
  id: string;
  name: string;
  kind: "folder" | "file";
  date?: string;
  /** Bytes — a folder's own size is the sum of what it contains. */
  size?: number;
  isTrash?: boolean;
  /** Present on folders; recursively nested, already parsed. */
  children?: CloudItem[];
}

function parseCloudNode(node: Record<string, unknown>): CloudItem | null {
  if (typeof node?.id !== "string") return null;
  const kind: CloudItem["kind"] = node.type === "folder" ? "folder" : "file";
  const rawChildren = Array.isArray(node.children) ? (node.children as Record<string, unknown>[]) : [];
  return {
    id: node.id,
    name: String(node.libelle || "Sans nom"),
    kind,
    date: node.date ? String(node.date) : undefined,
    size: typeof node.taille === "number" ? node.taille : undefined,
    isTrash: Boolean(node.isTrash),
    children:
      kind === "folder"
        ? rawChildren.map(parseCloudNode).filter((c): c is CloudItem => c !== null)
        : undefined,
  };
}

/**
 * Fetches the account's whole personal cloud storage as one tree — ED returns
 * the entire "MonCloud" hierarchy (including the CORBEILLE/trash folder) from
 * a single call, there is no per-folder pagination.
 */
export async function getEDCloud(
  token: string,
  accountId: number
): Promise<{ root: CloudItem | null; newToken: string }> {
  let data: unknown;
  let newToken = token;
  try {
    ({ data, token: newToken } = await edFetch(`/cloud/E/${accountId}.awp?verbe=get&v=4.102.0`, token));
  } catch {
    return { root: null, newToken: token };
  }

  const list = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  const root = list.length > 0 ? parseCloudNode(list[0]) : null;
  return { root, newToken };
}

/**
 * Uploads a file into the account's personal cloud storage, into `folderId`
 * (the root folder's own id, or a subfolder's).
 *
 * NOTE: this endpoint/shape is inferred from `getEDCloud`'s sibling GET
 * (`/cloud/E/{id}.awp`) and ED's `verbe=get`/`verbe=post` convention on the
 * same path — it has not been confirmed against a captured upload request yet.
 */
export async function uploadEDCloudFile(
  token: string,
  accountId: number,
  folderId: string,
  file: { name: string; type: string; buffer: ArrayBuffer }
): Promise<{ newToken: string }> {
  const form = new FormData();
  form.append("dossierId", folderId);
  form.append("file", new Blob([file.buffer], { type: file.type }), file.name);

  const res = await fetch(`${HOSTS.default}/cloud/E/${accountId}.awp?verbe=post&v=4.102.0`, {
    method: "POST",
    headers: { "X-Token": token, "User-Agent": USER_AGENT },
    body: form,
  });

  const text = await res.text();
  if (!text || !text.trim()) {
    throw new Error("ED API returned empty response for cloud upload");
  }

  let json: { code?: number; message?: string; token?: string };
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("ED API returned invalid JSON for cloud upload");
  }

  if (json.code !== 200) {
    throw new Error(json.message || `ED API Error (${json.code})`);
  }

  return { newToken: json.token || token };
}
