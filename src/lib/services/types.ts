// Unified types for all school services (Pronote, École Directe)

export type ServiceType = "pronote" | "ecoledirecte";

export interface StudentInfo {
  id: string;
  firstName: string;
  lastName: string;
  className: string;
  school: string;
  avatarUrl?: string;
}

export interface TimetableEntry {
  id: string;
  subject: string;
  teacher: string;
  room: string;
  start: string; // ISO datetime
  end: string;
  color: string;
  status: "normal" | "cancelled" | "modified";
}

export interface Grade {
  id: string;
  subject: string;
  title: string;
  value: number;
  outOf: number;
  coefficient: number;
  date: string;
  classAverage?: number;
  classMin?: number;
  classMax?: number;
  isNew?: boolean;
  /** Period code (ED "A001"…) and its label ("1er Trimestre"). */
  period?: string;
  periodLabel?: string;
  /** Kind of assessment: "Devoir surveillé", "Oral"… */
  kind?: string;
  /** False when the school marks it as not counting toward averages. */
  significant?: boolean;
  comment?: string;
}

export interface SubjectAverage {
  subject: string;
  average: number;
  classAverage?: number;
  maxAverage?: number;
  minAverage?: number;
  gradeCount: number;
  color: string;
}

export interface HomeworkDocument {
  id: number;
  name: string;
}

export interface HomeworkEntry {
  id: string;
  subject: string;
  title: string;
  description: string;
  /** Sanitized HTML (formatting, links, images through our proxy). */
  descriptionHtml?: string;
  dueDate: string;
  done: boolean;
  documents?: HomeworkDocument[];
  /** A test is announced for that day rather than work to hand in. */
  isTest?: boolean;
  /** When the teacher set it. */
  givenOn?: string;
  teacher?: string;
}

export interface NewsEntry {
  id: string;
  title: string;
  /** Plain text. */
  content: string;
  /** Sanitized HTML, when the source is rich text (École Directe). */
  contentHtml?: string;
  date: string;
  author: string;
  category: "info" | "event" | "urgent" | "menu";
}

export interface AttendanceEntry {
  id: string;
  type: "absence" | "late" | "departure" | "punishment";
  date: string;
  startTime: string;
  endTime?: string;
  reason?: string;
  justified: boolean;
  subject?: string;
  /** The school's own wording: "1 demi-journée", or a punishment's name ("Retenue"). Plain text. */
  label?: string;
  /** Who recorded or gave it. */
  givenBy?: string;
  /** Work set with a punishment. Plain text. */
  work?: string;
  /** Plain text. */
  comment?: string;
}

/**
 * Which kind of account is signed in.
 *
 * École Directe reports this as `typeCompte` on the login response: "E" for a
 * student, "1" for a family (parent) account, "P" for a teacher. The role
 * decides both the API host and the URL segment used for every later call.
 */
export type AccountRole = "student" | "parent" | "teacher";

/**
 * A feature the school has switched on, as reported by `accounts[].modules`.
 *
 * Which pages exist differs per school — one may run the canteen module and no
 * QCMs, another the reverse. Reading this is what lets the nav show exactly
 * what the establishment actually offers, instead of a fixed guess.
 */
export interface SchoolModule {
  code: string;
  enabled: boolean;
  /** Position the school chose for it in their own sidebar. */
  order?: number;
  badge?: number;
}

/** One child attached to a parent account (from `profile.eleves`). */
export interface ChildInfo {
  id: string;
  firstName: string;
  lastName: string;
  className: string;
  school: string;
}

export interface MessageFolder {
  id: number;
  name: string;
}

export interface MessageEntry {
  id: string;
  subject: string;
  /** Plain-text preview; the full body is fetched on demand. */
  preview: string;
  /** Sanitized HTML body, only present once the message has been opened. */
  bodyHtml?: string;
  from: string;
  to?: string;
  date: string;
  read: boolean;
  hasAttachments: boolean;
  files?: HomeworkDocument[];
}

export interface InvoiceEntry {
  id: string;
  label: string;
  date: string;
  /** In euros. */
  amount: number;
  paid: boolean;
  /** Document id for downloading the PDF, when the school provides one. */
  documentId?: number;
}

export interface SessionData {
  id: string;
  service: ServiceType;
  student: StudentInfo;
  token?: string;
  role?: AccountRole;
  /** Parent accounts only: the children this account can switch between. */
  children?: ChildInfo[];
  /** Parent accounts only: which child's data is currently being shown. */
  activeChildId?: string;
  /** Features this school has enabled; drives which nav entries appear. */
  modules?: SchoolModule[];
  /** The school's own logo, already routed through our image proxy. */
  schoolLogo?: string;
}

/**
 * One line of the student's "Quoi de neuf" feed: a new grade, an absence, a
 * document or a message, as École Directe lists them on its home page.
 */
export interface TimelineEvent {
  id: string;
  date: string;
  kind: "grade" | "absence" | "document" | "message" | "schoollife" | "other";
  /** What happened, e.g. "Nouvelle évaluation". */
  title: string;
  /** Usually the subject or the sender. */
  subtitle?: string;
  detail?: string;
}

// Colors assigned to subjects
const SUBJECT_COLORS = [
  "#3b82f6", "#ef4444", "#f59e0b", "#8b5cf6", "#22c55e",
  "#06b6d4", "#f97316", "#ec4899", "#14b8a6", "#6366f1",
  "#a855f7", "#10b981", "#e11d48", "#0ea5e9", "#84cc16",
];

const subjectColorMap = new Map<string, string>();
let colorIndex = 0;

export function getSubjectColor(subject: string): string {
  if (!subjectColorMap.has(subject)) {
    subjectColorMap.set(subject, SUBJECT_COLORS[colorIndex % SUBJECT_COLORS.length]);
    colorIndex++;
  }
  return subjectColorMap.get(subject)!;
}

export function computeGeneralAverage(grades: Grade[]): number {
  if (grades.length === 0) return 0;
  let sum = 0;
  let coefSum = 0;
  for (const g of grades) {
    // "Non significative" grades are shown but never averaged.
    if (g.significant === false || !(g.outOf > 0)) continue;
    const norm = (g.value / g.outOf) * 20;
    sum += norm * g.coefficient;
    coefSum += g.coefficient;
  }
  return coefSum > 0 ? sum / coefSum : 0;
}

export function computeSubjectAverages(grades: Grade[]): SubjectAverage[] {
  const map = new Map<string, { sum: number; coef: number; classSum: number; count: number }>();
  for (const g of grades) {
    if (g.significant === false || !(g.outOf > 0)) continue;
    const entry = map.get(g.subject) || { sum: 0, coef: 0, classSum: 0, count: 0 };
    const norm = (g.value / g.outOf) * 20;
    entry.sum += norm * g.coefficient;
    entry.coef += g.coefficient;
    entry.classSum += (g.classAverage ?? norm);
    entry.count += 1;
    map.set(g.subject, entry);
  }
  return Array.from(map.entries()).map(([subject, data]) => ({
    subject,
    average: data.coef > 0 ? data.sum / data.coef : 0,
    classAverage: data.count > 0 ? data.classSum / data.count : undefined,
    gradeCount: data.count,
    color: getSubjectColor(subject),
  }));
}

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

export function formatShortDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}
