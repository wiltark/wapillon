"use client";

import { Button, Panel, Segmented, Switch } from "@/components/kit";
import { useA11yPrefs } from "@/lib/a11y";

/**
 * Réglages › Accessibilité. Every choice applies at once and is remembered in
 * this browser; nothing is sent to the server.
 */
export function AccessibilityPanel() {
  const { prefs, set, reset, isDefault } = useA11yPrefs();

  return (
    <Panel
      title="Accessibilité"
      meta="sur cet appareil"
      flush
      actions={
        !isDefault && (
          <Button size="sm" variant="ghost" onClick={reset} className="sc-fade">
            Rétablir
          </Button>
        )
      }
    >
      <div className="divide-y divide-separator">
        <SettingRow
          id="a11y-text"
          label="Taille du texte"
          description="Agrandit le texte et l'interface, comme le zoom du navigateur."
          control={
            <Segmented
              size="sm"
              label="Taille du texte"
              value={prefs.text}
              onChange={(v) => set("text", v)}
              options={[
                { value: "normal", label: "Normale" },
                { value: "large", label: "Grande" },
                { value: "xlarge", label: "Très grande" },
              ]}
            />
          }
        />
        <SettingRow
          id="a11y-contrast"
          label="Contraste élevé"
          description="Texte plus foncé, bordures plus marquées, couleurs plus franches."
          control={<Switch label="Contraste élevé" checked={prefs.contrast === "high"} onChange={(on) => set("contrast", on ? "high" : "normal")} />}
        />
        <SettingRow
          id="a11y-motion"
          label="Réduire les animations"
          description="Coupe les transitions et les mouvements. Par défaut, Scoly suit le réglage de votre système."
          control={<Switch label="Réduire les animations" checked={prefs.motion === "reduce"} onChange={(on) => set("motion", on ? "reduce" : "system")} />}
        />
        <SettingRow
          id="a11y-font"
          label="Police très lisible"
          description="Atkinson Hyperlegible, conçue pour bien distinguer les lettres qui se ressemblent."
          control={<Switch label="Police très lisible" checked={prefs.font === "legible"} onChange={(on) => set("font", on ? "legible" : "default")} />}
        />
        <SettingRow
          id="a11y-spacing"
          label="Espacer le texte"
          description="Plus d'espace entre les lettres, les mots et les lignes, ce qui aide beaucoup de lecteurs dyslexiques."
          control={<Switch label="Espacer le texte" checked={prefs.spacing === "wide"} onChange={(on) => set("spacing", on ? "wide" : "normal")} />}
        />
        <SettingRow
          id="a11y-links"
          label="Souligner les liens"
          description="Repère les liens sans compter sur la couleur."
          control={<Switch label="Souligner les liens" checked={prefs.links === "underline"} onChange={(on) => set("links", on ? "underline" : "normal")} />}
        />
        <SettingRow
          id="a11y-focus"
          label="Focus renforcé"
          description="Contour plus épais autour de l'élément actif quand vous naviguez au clavier."
          control={<Switch label="Focus renforcé" checked={prefs.focus === "strong"} onChange={(on) => set("focus", on ? "strong" : "normal")} />}
        />
      </div>
    </Panel>
  );
}

/** Label and explanation on the left, the control on the right (below on phones for wide controls). */
function SettingRow({
  id,
  label,
  description,
  control,
}: {
  id: string;
  label: string;
  description: string;
  control: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-4" role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-desc`}>
      <div className="min-w-0 flex-1">
        <p id={`${id}-label`} className="text-[13px] font-medium">
          {label}
        </p>
        <p id={`${id}-desc`} className="text-[12px] text-muted">
          {description}
        </p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}
