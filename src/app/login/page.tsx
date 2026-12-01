"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import Icon from "@/components/Icon";
import { Logo } from "@/components/Logo";
import {
  Alert,
  Button,
  ChoiceList,
  List,
  PasswordField,
  Row,
  Segmented,
  Spinner,
  TextField,
} from "@/components/kit";
import type { DirectorySchool, NearbyInstance } from "@/lib/services/pronote-schools";

type Service = "ecoledirecte" | "pronote";

interface TwoFactorState {
  question: string;
  propositions: string[];
  rawPropositions: string[];
  twoFAToken: string;
  /** Device id the challenge was issued to; the 2FA re-login must reuse it. */
  uuid: string;
}

/** The Pronote instance the user signs in to. */
interface PronoteSchool {
  name: string;
  url: string;
}

type FinderMode = "name" | "gps" | "url";

/** One screen at a time: service → (Pronote: school) → credentials → security question. */
type Step =
  | { name: "service" }
  | { name: "school" }
  | { name: "credentials"; service: Service }
  | { name: "twofa"; service: Service; twoFA: TwoFactorState };

const SERVICES: Record<Service, { name: string; logo: string; hint: string; userHint: string }> = {
  ecoledirecte: {
    name: "École Directe",
    logo: "/ecoledirecte.svg",
    hint: "Élève ou parent",
    userHint: "L'identifiant de votre compte École Directe, élève ou parent.",
  },
  pronote: {
    name: "Pronote",
    logo: "/pronote.svg",
    hint: "Espace élève",
    userHint: "L'identifiant de votre espace élève Pronote.",
  },
};

/** Reads an API response without assuming it is JSON (a crashed route returns HTML). */
async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export default function LoginPage() {
  const [step, setStep] = useState<Step>({ name: "service" });
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [school, setSchool] = useState<PronoteSchool | null>(null);
  // Kept here so "Changer" on the credentials screen returns to the same search
  const [finderMode, setFinderMode] = useState<FinderMode>("name");
  const [schoolQuery, setSchoolQuery] = useState("");
  // Index into the propositions: two answers can decode to the same text.
  const [answer, setAnswer] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { refreshSession } = useAuth();
  const router = useRouter();

  /** The cookie was set by the login route; make sure the browser kept it. */
  const enterApp = async () => {
    if (!(await refreshSession())) {
      throw new Error(
        // Most often the server restarted between the two calls (sessions live
        // in its memory); a browser blocking cookies gives the same symptom.
        "Connexion réussie, mais la session n'a pas été retrouvée : le serveur a peut-être redémarré. Réessayez."
      );
    }
    router.replace("/");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Enter still submits while the button spins, and a second ED login would
    // invalidate the first one's security question.
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      if (step.name === "twofa") {
        const raw = answer === null ? undefined : step.twoFA.rawPropositions[answer];
        if (!raw) return;
        const res = await fetch("/api/auth/2fa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            twoFAToken: step.twoFA.twoFAToken,
            answer: raw,
            uuid: step.twoFA.uuid,
            username: username.trim(),
            password,
          }),
        });
        const data = await readJson(res);
        if (!res.ok) {
          // ED accepts one answer per question: going back is the only way to
          // get a fresh one, so don't leave the user retrying a dead token.
          setAnswer(null);
          setStep({ name: "credentials", service: step.service });
          throw new Error(String(data.error || "Réponse incorrecte. Reconnectez-vous."));
        }
        await enterApp();
        return;
      }

      if (step.name !== "credentials") return;

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: step.service,
          username: username.trim(),
          password,
          ...(step.service === "pronote" ? { pronoteUrl: school?.url } : {}),
        }),
      });
      const data = await readJson(res);

      if (res.ok && data.twoFactor) {
        setAnswer(null);
        setStep({
          name: "twofa",
          service: step.service,
          twoFA: {
            question: String(data.question || "Question de sécurité"),
            propositions: (data.propositions as string[]) || [],
            rawPropositions: (data.rawPropositions as string[]) || [],
            twoFAToken: String(data.twoFAToken),
            uuid: String(data.uuid),
          },
        });
        return;
      }

      if (!res.ok) {
        throw new Error(String(data.error || `Échec de la connexion (erreur ${res.status}). Réessayez.`));
      }
      await enterApp();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de connexion");
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    setError(null);
    if (step.name === "twofa") {
      setAnswer(null);
      setStep({ name: "credentials", service: step.service });
    } else if (step.name === "credentials" && step.service === "pronote") {
      setStep({ name: "school" });
    } else {
      setPassword("");
      setSchool(null);
      setSchoolQuery("");
      setFinderMode("name");
      setStep({ name: "service" });
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center px-5">
        <Logo size={22} />
      </header>

      <main className="flex flex-1 justify-center px-5 pb-16 pt-[8vh]">
        {/* key remounts each screen so focus and entrance reset */}
        <div key={step.name} className="sc-fade flex w-full max-w-[360px] flex-col gap-6">
          {step.name === "service" && (
            <ServiceStep
              onSelect={(service) => {
                setError(null);
                setStep(service === "pronote" ? { name: "school" } : { name: "credentials", service });
              }}
            />
          )}

          {step.name === "school" && (
            <SchoolStep
              mode={finderMode}
              query={schoolQuery}
              onMode={setFinderMode}
              onQuery={setSchoolQuery}
              onPick={(picked) => {
                setSchool(picked);
                setStep({ name: "credentials", service: "pronote" });
              }}
              onBack={goBack}
            />
          )}

          {step.name === "credentials" && (
            <CredentialsStep
              service={step.service}
              school={school}
              username={username}
              password={password}
              loading={loading}
              error={error}
              onUsername={setUsername}
              onPassword={setPassword}
              onBack={goBack}
              onSubmit={submit}
            />
          )}

          {step.name === "twofa" && (
            <TwoFactorStep
              twoFA={step.twoFA}
              answer={answer}
              loading={loading}
              error={error}
              onAnswer={setAnswer}
              onBack={goBack}
              onSubmit={submit}
            />
          )}
        </div>
      </main>
    </div>
  );
}

/* ── Shared ───────────────────────────────────────────────────────────────── */

function Heading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{title}</h1>
      {children && <p className="text-[13px] leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

function ServiceLogo({ service, size = 28 }: { service: Service; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-(--radius) border border-border bg-white"
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SERVICES[service].logo} alt="" style={{ width: size * 0.74, height: size * 0.74 }} className="object-contain" />
    </span>
  );
}

function BackButton({ onClick, label = "Retour" }: { onClick: () => void; label?: string }) {
  return (
    <Button variant="ghost" size="sm" icon="ArrowLeft" onClick={onClick} className="-ml-2 self-start">
      {label}
    </Button>
  );
}

/* ── 1 · Service ──────────────────────────────────────────────────────────── */

function ServiceStep({ onSelect }: { onSelect: (s: Service) => void }) {
  return (
    <>
      <Heading title="Se connecter">Choisissez le service utilisé par votre établissement.</Heading>

      <div className="overflow-hidden rounded-[8px] border border-border bg-surface shadow-(--shadow-sm)">
        <List>
          {(Object.keys(SERVICES) as Service[]).map((key) => (
            <Row
              key={key}
              onClick={() => onSelect(key)}
              icon={<ServiceLogo service={key} />}
              title={SERVICES[key].name}
              description={SERVICES[key].hint}
              trailing={<Icon name="ChevronRight" size={14} className="text-subtle" />}
              className="py-2.5"
            />
          ))}
        </List>
      </div>

      <p className="flex gap-2 text-[12px] leading-relaxed text-muted">
        <Icon name="Lock" size={13} className="mt-0.5 text-subtle" />
        <span>
          Votre mot de passe sert uniquement à ouvrir la session : Scoly ne le conserve pas. Vos données restent
          chez votre établissement.{" "}
          <Link href="/legal#donnees" className="font-medium text-foreground underline-offset-2 hover:underline">
            Mentions légales et confidentialité
          </Link>
        </span>
      </p>
    </>
  );
}

/* ── 1b · Pronote school ──────────────────────────────────────────────────── */

function SchoolStep({
  mode,
  query,
  onMode,
  onQuery,
  onPick,
  onBack,
}: {
  mode: FinderMode;
  query: string;
  onMode: (m: FinderMode) => void;
  onQuery: (q: string) => void;
  onPick: (s: PronoteSchool) => void;
  onBack: () => void;
}) {
  return (
    <>
      <BackButton onClick={onBack} />
      <Heading title="Votre établissement">Retrouvez votre espace Pronote.</Heading>

      <Segmented
        label="Méthode de recherche"
        block
        value={mode}
        onChange={onMode}
        options={[
          { value: "name", label: "Par nom" },
          { value: "gps", label: "À proximité" },
          { value: "url", label: "Par adresse" },
        ]}
      />

      {mode === "name" && <NameFinder query={query} onQuery={onQuery} onPick={onPick} />}
      {mode === "gps" && <NearbyFinder onPick={onPick} />}
      {mode === "url" && <UrlFinder onPick={onPick} />}
    </>
  );
}

function SchoolResults({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-h-[320px] overflow-y-auto rounded-[8px] border border-border bg-surface shadow-(--shadow-sm)">
      <List>{children}</List>
    </div>
  );
}

function NameFinder({
  query,
  onQuery,
  onPick,
}: {
  query: string;
  onQuery: (q: string) => void;
  onPick: (s: PronoteSchool) => void;
}) {
  const [results, setResults] = useState<DirectorySchool[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const trimmed = query.trim();
  const active = trimmed.length >= 3;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    // Debounced so typing a name doesn't fire a request per keystroke
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/pronote/schools?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = await readJson(res);
        if (!res.ok) throw new Error(String(data.error || "Recherche impossible"));
        setResults(data as unknown as DirectorySchool[]);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Recherche impossible");
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, trimmed]);

  const pick = async (s: DirectorySchool) => {
    if (resolving) return;
    setResolving(s.uai);
    setError(null);
    try {
      const res = await fetch(`/api/pronote/resolve?uai=${encodeURIComponent(s.uai)}`);
      const data = await readJson(res);
      if (res.status === 404) {
        throw new Error("Aucun espace Pronote trouvé pour cet établissement. Essayez « À proximité » ou « Par adresse ».");
      }
      if (!res.ok) throw new Error(String(data.error || "Recherche impossible"));
      onPick({ name: s.name, url: String(data.url) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recherche impossible");
      setResolving(null);
    }
  };

  const shown = active ? results : null;

  return (
    <div className="flex flex-col gap-3">
      <TextField
        aria-label="Rechercher un établissement"
        type="search"
        icon="Search"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="Nom, ville ou code UAI"
        autoFocus
        autoComplete="off"
        suffix={searching ? <Spinner size={13} className="text-subtle" /> : undefined}
        hint={!active ? "Tapez au moins 3 caractères." : undefined}
      />

      {error && <Alert key={error}>{error}</Alert>}

      {shown && shown.length === 0 && !searching && (
        <p className="text-[12.5px] text-muted">Aucun établissement trouvé pour « {trimmed} ».</p>
      )}

      {shown && shown.length > 0 && (
        <SchoolResults>
          {shown.map((s) => (
            <Row
              key={s.uai}
              onClick={() => pick(s)}
              title={s.name}
              description={`${s.city} · ${s.postalCode}`}
              dim={resolving !== null && resolving !== s.uai}
              disabled={resolving !== null}
              trailing={
                resolving === s.uai ? (
                  <Spinner size={13} className="text-muted" />
                ) : (
                  <Icon name="ChevronRight" size={13} className="text-subtle" />
                )
              }
            />
          ))}
        </SchoolResults>
      )}
    </div>
  );
}

type NearbyState =
  | { status: "idle" }
  | { status: "locating" }
  | { status: "done"; instances: NearbyInstance[] }
  | { status: "error"; message: string };

function NearbyFinder({ onPick }: { onPick: (s: PronoteSchool) => void }) {
  const [state, setState] = useState<NearbyState>({ status: "idle" });

  const locate = () => {
    // Browsers only expose the position on HTTPS (and localhost)
    if (!window.isSecureContext || !("geolocation" in navigator)) {
      setState({
        status: "error",
        message: "La géolocalisation n'est pas disponible ici. Cherchez par nom.",
      });
      return;
    }

    setState({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const res = await fetch(`/api/pronote/schools?lat=${coords.latitude}&lon=${coords.longitude}`);
          const data = await readJson(res);
          if (!res.ok) throw new Error(String(data.error || "Recherche impossible"));
          setState({ status: "done", instances: data as unknown as NearbyInstance[] });
        } catch (err) {
          setState({ status: "error", message: err instanceof Error ? err.message : "Recherche impossible" });
        }
      },
      (err) =>
        setState({
          status: "error",
          message:
            err.code === err.PERMISSION_DENIED
              ? "Autorisez l'accès à votre position dans le navigateur pour voir les établissements proches."
              : "Impossible de déterminer votre position. Réessayez ou cherchez par nom.",
        }),
      { timeout: 10_000, maximumAge: 5 * 60_000 }
    );
  };

  if (state.status === "done") {
    return state.instances.length === 0 ? (
      <p className="text-[12.5px] text-muted">Aucun établissement Pronote à proximité.</p>
    ) : (
      <SchoolResults>
        {state.instances.map((i) => (
          <Row
            key={i.url}
            onClick={() => onPick({ name: i.name, url: i.url })}
            title={i.name}
            description={i.postalCode}
            trailing={<span className="text-[12px] tabular-nums text-muted">{formatDistance(i.distance)}</span>}
          />
        ))}
      </SchoolResults>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Button size="lg" block icon="MapPin" loading={state.status === "locating"} onClick={locate}>
        {state.status === "locating" ? "Localisation…" : "Utiliser ma position"}
      </Button>
      {state.status === "error" && <Alert key={state.message}>{state.message}</Alert>}
      <p className="text-[12px] text-muted">
        Votre position sert uniquement à lister les établissements proches. Elle n&apos;est pas conservée.
      </p>
    </div>
  );
}

function UrlFinder({ onPick }: { onPick: (s: PronoteSchool) => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error();
      onPick({ name: parsed.host, url: parsed.href });
    } catch {
      setError("Adresse invalide. Copiez l'URL de la page de connexion Pronote.");
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <TextField
        label="Adresse Pronote"
        type="url"
        inputMode="url"
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          setError(null);
        }}
        placeholder="https://0000000a.index-education.net/pronote/"
        autoComplete="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        error={error}
        autoFocus
      />
      <Button type="submit" variant="primary" size="lg" block>
        Continuer
      </Button>
    </form>
  );
}

function formatDistance(metres: number): string {
  if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(metres / 1000)} km`;
}

/* ── 2 · Credentials ──────────────────────────────────────────────────────── */

function CredentialsStep({
  service,
  school,
  username,
  password,
  loading,
  error,
  onUsername,
  onPassword,
  onBack,
  onSubmit,
}: {
  service: Service;
  school: PronoteSchool | null;
  username: string;
  password: string;
  loading: boolean;
  error: string | null;
  onUsername: (v: string) => void;
  onPassword: (v: string) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <>
      <BackButton onClick={onBack} label={service === "pronote" ? "Changer d'établissement" : "Changer de service"} />

      <div className="flex items-center gap-3">
        <ServiceLogo service={service} size={36} />
        <div className="min-w-0">
          <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.02em]">{SERVICES[service].name}</h1>
          <p className="truncate text-[12.5px] text-muted">
            {service === "pronote" && school ? school.name : "Connexion avec vos identifiants"}
          </p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          label="Identifiant"
          value={username}
          onChange={(e) => onUsername(e.target.value)}
          autoComplete="username"
          // Phones otherwise capitalise the first letter, and ED then answers
          // "identifiant invalide".
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          autoFocus
          hint={SERVICES[service].userHint}
        />
        <PasswordField
          label="Mot de passe"
          value={password}
          onChange={(e) => onPassword(e.target.value)}
          autoComplete="current-password"
          required
        />

        {error && <Alert key={error}>{error}</Alert>}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          loading={loading}
          disabled={!username.trim() || !password}
        >
          {loading ? "Connexion…" : "Se connecter"}
        </Button>
      </form>
    </>
  );
}

/* ── 3 · Security question ────────────────────────────────────────────────── */

function TwoFactorStep({
  twoFA,
  answer,
  loading,
  error,
  onAnswer,
  onBack,
  onSubmit,
}: {
  twoFA: TwoFactorState;
  answer: number | null;
  loading: boolean;
  error: string | null;
  onAnswer: (index: number) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <>
      <BackButton onClick={onBack} />
      <Heading title="Question de sécurité">
        École Directe vérifie que c&apos;est bien vous. Une seule tentative : en cas d&apos;erreur, une nouvelle
        question vous sera posée.
      </Heading>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <p className="text-[13.5px] font-semibold">{twoFA.question}</p>

        {/* ED only accepts one of its own propositions, so there is no free-text
            fallback: the server refuses a challenge that comes without any. */}
        <div className="max-h-[340px] overflow-y-auto">
          <ChoiceList
            label={twoFA.question}
            value={answer === null ? null : String(answer)}
            onChange={(v) => onAnswer(Number(v))}
            disabled={loading}
            options={twoFA.propositions.map((p, i) => ({ value: String(i), label: p }))}
          />
        </div>

        {error && <Alert key={error}>{error}</Alert>}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          loading={loading}
          disabled={answer === null}
        >
          {loading ? "Vérification…" : "Valider"}
        </Button>
      </form>
    </>
  );
}
