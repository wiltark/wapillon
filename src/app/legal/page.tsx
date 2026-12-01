"use client";

import Link from "next/link";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { Page, Panel } from "@/components/kit";
import { useAuth } from "@/lib/auth-context";

/*
 * ─── À COMPLÉTER PAR L'ÉDITEUR DU SITE ──────────────────────────────────────
 * La loi (LCEN, art. 6 III) impose d'identifier l'éditeur et l'hébergeur de tout
 * site public. Tant qu'un champ est vide, la page l'affiche en « À compléter ».
 * Une personne physique non professionnelle peut rester anonyme si elle
 * communique ses coordonnées à l'hébergeur ; indiquez alors au moins l'hébergeur.
 */
const EDITOR = {
  /** Nom et prénom, ou raison sociale (et forme juridique, capital, RCS si société). */
  name: "Alfycore, association (alfycore.org)",
  /** Adresse postale. */
  address: "",
  /** Adresse e-mail de contact, aussi utilisée pour les demandes liées aux données personnelles. */
  email: "",
  /** Directeur ou directrice de la publication. */
  director: "",
};

const HOST = {
  /** Nom ou raison sociale de l'hébergeur. */
  name: "Webgunede (kx712.com)",
  address: "",
  phone: "",
};

/** Durée de conservation des journaux techniques chez l'hébergeur, ex. « 30 jours ». */
const LOG_RETENTION = "";

const UPDATED = "1er décembre 2026";
/* ──────────────────────────────────────────────────────────────────────────── */

export default function LegalPage() {
  const { isAuthenticated } = useAuth();

  return (
    <>
      {isAuthenticated ? (
        <Header title="Mentions légales" subtitle="et confidentialité" />
      ) : (
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-5">
          <Link href="/login" aria-label="Scoly, retour à la connexion" className="rounded-(--radius)">
            <Logo size={20} />
          </Link>
          <Link
            href="/login"
            className="sc-press flex h-7 items-center gap-1 rounded-(--radius) px-2 text-[12.5px] font-medium text-muted transition-[color,background-color,transform] hover:bg-surface-2 hover:text-foreground"
          >
            <Icon name="ArrowLeft" size={13} />
            Se connecter
          </Link>
        </header>
      )}

      <Page className="max-w-[820px]!">
        <div className="sc-rise">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">Mentions légales et confidentialité</h1>
          <p className="mt-1 text-[12.5px] text-muted">Dernière mise à jour : {UPDATED}</p>
        </div>

        <nav aria-label="Sommaire" className="flex flex-wrap gap-1.5 text-[12px]">
          {[
            ["editeur", "Éditeur"],
            ["hebergement", "Hébergement"],
            ["independance", "Service indépendant"],
            ["donnees", "Données personnelles"],
            ["cookies", "Cookies"],
            ["droits", "Vos droits"],
            ["accessibilite", "Accessibilité"],
          ].map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-full border border-border bg-surface px-2.5 py-1 font-medium text-muted transition-colors hover:text-foreground"
            >
              {label}
            </a>
          ))}
        </nav>

        <Section id="editeur" title="Éditeur du site">
          <Facts
            rows={[
              ["Éditeur", EDITOR.name],
              ["Adresse", EDITOR.address],
              ["Contact", EDITOR.email],
              ["Directeur de la publication", EDITOR.director],
            ]}
          />
        </Section>

        <Section id="hebergement" title="Hébergement">
          <Facts
            rows={[
              ["Hébergeur", HOST.name],
              ["Adresse", HOST.address],
              ["Téléphone", HOST.phone],
            ]}
          />
        </Section>

        <Section id="independance" title="Service indépendant">
          <p>
            Scoly est un client indépendant qui affiche, sous une autre forme, les informations de votre compte École
            Directe ou Pronote. Il n&apos;est ni édité, ni approuvé par les éditeurs de ces services. École Directe et
            Pronote sont des marques de leurs propriétaires respectifs ; Pronote est édité par Index Éducation.
          </p>
          <p>
            Les informations affichées (notes, emploi du temps, devoirs, messages…) proviennent de ces services et de
            votre établissement. En cas de différence, c&apos;est la version de votre établissement qui fait foi.
          </p>
        </Section>

        <Section id="donnees" title="Données personnelles">
          <p>
            Scoly ne conserve que le strict nécessaire pour fonctionner. Il n&apos;y a ni publicité, ni mesure
            d&apos;audience, ni traceur tiers, et les polices de caractères sont servies par Scoly lui-même.
          </p>
          <div className="-mx-3.5 overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-y border-separator text-[12px] text-muted">
                  <th scope="col" className="px-3.5 py-2 font-medium">Donnée</th>
                  <th scope="col" className="px-3.5 py-2 font-medium">À quoi elle sert</th>
                  <th scope="col" className="px-3.5 py-2 font-medium">Où et combien de temps</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator align-top">
                <DataRow
                  what="Identifiant et mot de passe"
                  why="Ouvrir la session auprès d'École Directe ou de Pronote."
                  where="Transmis au service, jamais enregistrés. Le mot de passe n'apparaît jamais dans les journaux."
                />
                <DataRow
                  what="Réponse à la question de sécurité"
                  why="Valider la double authentification d'École Directe."
                  where="Transmise au service, jamais enregistrée ni journalisée."
                />
                <DataRow
                  what="Jeton de session et informations du compte (nom, classe, établissement, enfants rattachés)"
                  why="Interroger le service à votre place pendant que vous utilisez Scoly."
                  where="Mémoire du serveur Scoly, 24 heures au plus. Effacés à la déconnexion ou au redémarrage du serveur."
                />
                <DataRow
                  what="Données scolaires (notes, emploi du temps, devoirs, messages, documents…)"
                  why="Les afficher."
                  where="Lues à la demande auprès du service et non conservées par le serveur. Les images peuvent rester une heure dans le cache de votre navigateur."
                />
                <DataRow
                  what="Personnalisation des matières (couleur, nom court, image)"
                  why="Afficher l'emploi du temps comme vous l'avez choisi, sur tous vos appareils."
                  where="Base de données du serveur, liée à l'identifiant de votre compte. Jusqu'à ce que vous la réinitialisiez."
                />
                <DataRow
                  what="Préférences d'affichage (thème, accessibilité)"
                  why="Retrouver vos réglages."
                  where="Votre navigateur uniquement (stockage local). Jusqu'à ce que vous les changiez ou effaciez les données du site."
                />
                <DataRow
                  what="Recherche d'établissement Pronote (texte saisi, position si vous l'autorisez)"
                  why="Trouver l'adresse de votre espace Pronote."
                  where="Transmis à l'annuaire de l'Éducation nationale (data.education.gouv.fr) ou au service de géolocalisation d'Index Éducation. Non conservé."
                />
                <DataRow
                  what="Journaux techniques (adresse appelée, code de réponse, durée, identifiant de connexion)"
                  why="Diagnostiquer les pannes. Mots de passe, réponses de sécurité et jetons en sont masqués."
                  where={
                    <>
                      Serveur Scoly. Conservation : <Value value={LOG_RETENTION} />
                    </>
                  }
                />
              </tbody>
            </table>
          </div>
          <p>
            Les images contenues dans les messages et les devoirs passent par le serveur Scoly, pour que votre adresse
            IP ne soit pas transmise à ceux qui les hébergent.
          </p>
          <p>
            Pour les données détenues par École Directe, Pronote ou votre établissement, c&apos;est votre établissement
            qui est responsable de leur traitement : adressez-lui vos demandes les concernant.
          </p>
        </Section>

        <Section id="cookies" title="Cookies et stockage local">
          <p>
            Scoly dépose un seul cookie, <code className="rounded bg-surface-2 px-1 text-[12px]">session_id</code>,
            strictement nécessaire : il relie votre navigateur à votre session et expire au bout de 24 heures. Il
            n&apos;est pas lisible par les scripts de la page et ne sert à aucun suivi. Étant indispensable au service,
            il ne demande pas de consentement.
          </p>
          <p>
            Votre thème et vos réglages d&apos;accessibilité sont gardés dans le stockage local de votre navigateur et
            ne quittent pas votre appareil.
          </p>
        </Section>

        <Section id="droits" title="Vos droits">
          <p>
            Vous pouvez demander l&apos;accès à vos données, leur rectification ou leur effacement, et vous opposer à
            leur traitement (règlement général sur la protection des données, articles 15 à 21). Écrivez à :{" "}
            <Value value={EDITOR.email} />.
          </p>
          <p>
            Vous pouvez aussi adresser une réclamation à la CNIL :{" "}
            <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
              cnil.fr/fr/plaintes
            </a>
            .
          </p>
          <p>
            Pour effacer immédiatement ce que Scoly garde de vous : déconnectez-vous (la session est supprimée),
            réinitialisez vos personnalisations de matières, et effacez les données du site dans votre navigateur.
          </p>
        </Section>

        <Section id="accessibilite" title="Accessibilité">
          <p>
            Scoly se veut utilisable au clavier et avec un lecteur d&apos;écran. Il suit les réglages de votre système
            (thème sombre, animations réduites) et propose dans{" "}
            {isAuthenticated ? (
              <Link href="/settings" className="text-accent underline-offset-2 hover:underline">
                Réglages › Accessibilité
              </Link>
            ) : (
              "Réglages › Accessibilité"
            )}{" "}
            : une taille de texte plus grande, un contraste élevé, la réduction des animations, une police très
            lisible, un texte plus espacé, des liens soulignés et un focus renforcé.
          </p>
          <p>
            Un obstacle vous empêche d&apos;utiliser Scoly ? Signalez-le à <Value value={EDITOR.email} />.
          </p>
        </Section>
      </Page>
    </>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div id={id} className="scroll-mt-16">
      <Panel title={title}>
        <div className="flex flex-col gap-3 text-[13px] leading-relaxed">{children}</div>
      </Panel>
    </div>
  );
}

/** A required legal detail, or a visible "À compléter" while it is missing. */
function Value({ value }: { value: string }) {
  if (value.trim()) return <>{value}</>;
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] bg-warning/15 px-1.5 py-px text-[12px] font-medium text-warning">
      <Icon name="Info" size={11} />À compléter
    </span>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-[200px_1fr]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd>
            <Value value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function DataRow({ what, why, where }: { what: string; why: string; where: React.ReactNode }) {
  return (
    <tr>
      <th scope="row" className="px-3.5 py-2.5 font-medium">{what}</th>
      <td className="px-3.5 py-2.5 text-muted">{why}</td>
      <td className="px-3.5 py-2.5 text-muted">{where}</td>
    </tr>
  );
}
