"use client";

import Link from "next/link";
import { useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { LogoMark } from "@/components/Logo";
import { AccessibilityPanel } from "@/components/a11y/AccessibilityPanel";
import { Alert, Avatar, Badge, Button, List, Page, Panel, Segmented, cx } from "@/components/kit";
import type { AccountRole, SessionData } from "@/lib/services/types";

export type ThemeChoice = "system" | "light" | "dark";

export interface SettingsViewProps {
  session: SessionData | null;
  theme: ThemeChoice;
  onThemeChange: (theme: ThemeChoice) => void;
  /** Parent accounts: the child being switched to, while it loads. */
  switching: string | null;
  switchError: string | null;
  onSwitchChild: (id: string) => void;
  loggingOut: boolean;
  onLogout: () => void;
}

const SERVICES = {
  ecoledirecte: { name: "École Directe", logo: "/ecoledirecte.svg" },
  pronote: { name: "Pronote", logo: "/pronote.svg" },
} as const;

const ROLES: Record<AccountRole, string> = {
  student: "Élève",
  parent: "Parent",
  teacher: "Enseignant",
};

const LINKS: { label: string; href: string; host: string; icon: IconName }[] = [
  {
    label: "Code source",
    href: "https://github.com/PapillonApp/Papillon",
    host: "github.com/PapillonApp/Papillon",
    icon: "Code",
  },
  { label: "Documentation", href: "https://docs.papillon.bzh", host: "docs.papillon.bzh", icon: "Book" },
  {
    label: "Soutenir Papillon",
    href: "https://ko-fi.com/thepapillonapp",
    host: "ko-fi.com/thepapillonapp",
    icon: "Heart",
  },
];

/** Every block shares one readable column, centred in the page. */
const COLUMN = "w-full max-w-[720px] self-center";

export function SettingsView({
  session,
  theme,
  onThemeChange,
  switching,
  switchError,
  onSwitchChild,
  loggingOut,
  onLogout,
}: SettingsViewProps) {
  const student = session?.student;
  const fullName = student ? `${student.firstName} ${student.lastName}`.trim() : "";
  const service = session ? SERVICES[session.service] : undefined;
  const role = session?.role;
  const kids = role === "parent" ? (session?.children ?? []) : [];
  const activeChild = kids.find((c) => c.id === session?.activeChildId) ?? kids[0];

  return (
    <Page>
      {/* ── Account ── */}
      <Panel title="Compte" flush className={COLUMN}>
        <div className="flex items-center gap-3 px-3.5 py-3.5">
          <Avatar name={fullName || "?"} size={40} active />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em]">{fullName || "—"}</p>
            <p className="truncate text-[12.5px] text-muted">
              {[student?.className, student?.school].filter(Boolean).join(" · ") || "Aucune classe renseignée"}
            </p>
          </div>
        </div>
        <List className="border-t border-separator">
          <SettingRow label="Établissement">
            <Value>{student?.school || "—"}</Value>
          </SettingRow>
          <SettingRow label="Classe">
            <Value>{student?.className || "—"}</Value>
          </SettingRow>
          <SettingRow label="Service" description="Où Scoly lit vos informations.">
            {service ? <ServiceChip name={service.name} logo={service.logo} /> : <Value>—</Value>}
          </SettingRow>
          {role && (
            <SettingRow label="Type de compte">
              <Value>{ROLES[role]}</Value>
            </SettingRow>
          )}
        </List>
      </Panel>

      {/* ── Children (parent accounts) ── */}
      {kids.length > 0 && (
        <Panel
          title="Enfants"
          meta={`${kids.length}`}
          flush
          className={COLUMN}
        >
          <p className="border-b border-separator px-3.5 py-2.5 text-[12px] text-muted">
            {kids.length > 1
              ? "Toutes les pages affichent les informations de l'enfant sélectionné."
              : "Les pages affichent les informations de cet enfant."}
          </p>
          <List>
            {kids.map((child) => {
              const name = `${child.firstName} ${child.lastName}`.trim();
              const isActive = child.id === activeChild?.id;
              return (
                <div key={child.id} className="flex items-center gap-2.5 px-3.5 py-2.5">
                  <Avatar name={name} size={28} active={isActive} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{name}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {[child.className, child.school].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {isActive ? (
                    <Badge tone="accent">Affiché</Badge>
                  ) : (
                    <Button
                      size="sm"
                      loading={switching === child.id}
                      disabled={switching !== null}
                      onClick={() => onSwitchChild(child.id)}
                      aria-label={`Afficher les informations de ${name}`}
                    >
                      Afficher
                    </Button>
                  )}
                </div>
              );
            })}
          </List>
          {switchError && (
            <div className="border-t border-separator p-3">
              <Alert key={switchError}>{switchError}</Alert>
            </div>
          )}
        </Panel>
      )}

      {/* ── Appearance ── */}
      <Panel title="Apparence" flush className={COLUMN}>
        <SettingRow
          label="Thème"
          description="Automatique suit le réglage clair ou sombre de votre appareil."
          stack
        >
          <Segmented
            size="sm"
            label="Thème"
            value={theme}
            onChange={onThemeChange}
            options={[
              { value: "system", label: <ThemeOption icon="Desktop" label="Automatique" /> },
              { value: "light", label: <ThemeOption icon="Sun" label="Clair" /> },
              { value: "dark", label: <ThemeOption icon="Moon" label="Sombre" /> },
            ]}
          />
        </SettingRow>
      </Panel>

      {/* ── Accessibility (its own panel, stored in this browser) ── */}
      <div className={COLUMN}>
        <AccessibilityPanel />
      </div>

      {/* ── About ── */}
      <Panel title="À propos" flush className={COLUMN}>
        <List>
          <div className="flex items-center gap-3 px-3.5 py-3">
            <LogoMark size={28} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium">Scoly Web</span>
              <span className="block text-[12px] text-muted">Version 1.0.0 — basé sur Papillon</span>
            </span>
          </div>
          <Link
            href="/legal"
            className="group flex items-center gap-3 px-3.5 py-2.5 transition-colors duration-100 hover:bg-surface-2"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius) bg-surface-2 text-muted">
              <Icon name="Shield" size={14} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium">Mentions légales et confidentialité</span>
              <span className="block truncate text-[12px] text-muted">Éditeur, données personnelles, cookies, vos droits</span>
            </span>
            <Icon
              name="ChevronRight"
              size={13}
              className="text-subtle transition-transform duration-150 ease-(--ease-out) group-hover:translate-x-0.5"
            />
          </Link>
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 px-3.5 py-2.5 transition-colors duration-100 hover:bg-surface-2"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius) bg-surface-2 text-muted">
                <Icon name={link.icon} size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium">{link.label}</span>
                <span className="block truncate text-[12px] text-muted">{link.host}</span>
              </span>
              <Icon
                name="ExternalLink"
                size={13}
                className="text-subtle transition-transform duration-150 ease-(--ease-out) group-hover:-translate-y-px group-hover:translate-x-px"
              />
              <span className="sr-only">(nouvel onglet)</span>
            </a>
          ))}
        </List>
      </Panel>

      {/* ── Session ── */}
      <Panel flush className={COLUMN}>
        <SettingRow
          label="Se déconnecter"
          description="Ferme votre session sur cet appareil. Il faudra vous reconnecter pour revenir."
        >
          <Button variant="danger" icon="Logout" loading={loggingOut} onClick={onLogout}>
            Se déconnecter
          </Button>
        </SettingRow>
      </Panel>

      <p className={cx(COLUMN, "pb-2 text-center text-[11.5px] text-subtle")}>
        © 2026 Alfycore, association · alfycore.org
      </p>
    </Page>
  );
}

/* ── Pieces ───────────────────────────────────────────────────────────────── */

/** Label and help on the left, the control on the right (below it on phones when `stack`). */
function SettingRow({
  label,
  description,
  stack,
  children,
}: {
  label: string;
  description?: string;
  stack?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cx(
        "flex gap-x-6 gap-y-2.5 px-3.5 py-3",
        stack ? "flex-col sm:flex-row sm:items-center" : "items-center"
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{label}</p>
        {description && <p className="mt-0.5 text-[12px] text-muted">{description}</p>}
      </div>
      <div className={cx("min-w-0", stack ? "sm:shrink-0" : "max-w-[60%] shrink-0")}>{children}</div>
    </div>
  );
}

function Value({ children }: { children: React.ReactNode }) {
  return <span className="block truncate text-right text-[13px] text-muted">{children}</span>;
}

function ServiceChip({ name, logo }: { name: string; logo: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="inline-flex h-7 items-center gap-2 rounded-(--radius) border border-border bg-surface px-2 text-[12px] font-medium shadow-(--shadow-sm)">
      {failed ? (
        <Icon name="Lock" size={13} className="text-muted" />
      ) : (
        <span className="flex h-4 w-4 items-center justify-center overflow-hidden rounded-[3px] bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="" className="h-3.5 w-3.5 object-contain" onError={() => setFailed(true)} />
        </span>
      )}
      {name}
    </span>
  );
}

function ThemeOption({ icon, label }: { icon: IconName; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <Icon name={icon} size={12} />
      {label}
    </span>
  );
}
