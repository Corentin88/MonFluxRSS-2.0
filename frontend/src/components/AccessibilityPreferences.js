"use client";

import { useId, useState } from "react";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle, Description } from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useAccessibility } from "@/context/AccessibilityContext";

const toggles = [
  ["textSpacing", "Espacement du texte renforcé"],
  ["highContrast", "Contraste renforcé"],
  ["readingComfort", "Confort de lecture, notamment pour la dyslexie"],
];

export default function AccessibilityPreferences() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const { preferences, storageAvailable, ready, setPreference, resetPreferences } = useAccessibility();
  return <>
    <button type="button" className="icon-button" aria-label="Ouvrir les préférences d’accessibilité" title="Préférences d’accessibilité" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} disabled={!ready} onClick={() => setOpen(true)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="7" r="1.4" fill="currentColor" stroke="none" />
        <path d="m7 10.5 5 1.5 5-1.5M12 12v3m0 0-2.5 4M12 15l2.5 4" />
      </svg>
    </button>
    <Dialog open={open} onClose={setOpen} className="confirmation-dialog accessibility-dialog">
      <DialogBackdrop className="confirmation-backdrop" />
      <div className="confirmation-position"><DialogPanel id={id} className="accessibility-panel">
        <div className="accessibility-heading"><DialogTitle>Préférences d’accessibilité</DialogTitle><button type="button" data-autofocus className="icon-button" aria-label="Fermer les préférences d’accessibilité" onClick={() => setOpen(false)}><XMarkIcon aria-hidden="true" /></button></div>
        <Description className="accessibility-intro">Les réglages de lecture et d’affichage s’appliquent immédiatement. Vos choix sont mémorisés dans ce navigateur.</Description>
        {!storageAvailable && <p className="accessibility-notice" role="status">Stockage indisponible : vos choix sont conservés uniquement pour cette visite.</p>}
        <fieldset className="accessibility-options">
          <legend>Lecture et affichage</legend>
          <label className="accessibility-select"><span>Taille du texte</span><select value={preferences.textSize} onChange={event => setPreference("textSize", Number(event.target.value))}>{[90, 100, 110, 120].map(size => <option key={size} value={size}>{size} %{size === 100 ? " (par défaut)" : ""}</option>)}</select></label>
          {toggles.map(([key, label]) => <label key={key} className="accessibility-toggle"><input type="checkbox" aria-describedby={key === "readingComfort" ? `${id}-comfort-help` : undefined} checked={preferences[key]} onChange={event => setPreference(key, event.target.checked)} /><span>{label}</span></label>)}
          <p id={`${id}-comfort-help`} className="accessibility-comfort-help">Police système Verdana (ou une police de remplacement), lignes et paragraphes aérés. À choisir selon votre confort : aucune police ne convient à tout le monde.</p>
          <label className="accessibility-toggle"><input type="checkbox" aria-describedby={`${id}-visual-help`} checked={preferences.enhancedVisualCues} onChange={event => setPreference("enhancedVisualCues", event.target.checked)} /><span>Repères visuels renforcés</span></label>
          <p id={`${id}-visual-help`} className="accessibility-visual-help">Des coches et des contours renforcés signalent les catégories et sources sélectionnées, sans modifier les images.</p>
          <label className="accessibility-select"><span>Animations</span><select aria-describedby={`${id}-motion-help`} value={preferences.reducedMotion} onChange={event => setPreference("reducedMotion", event.target.value)}><option value="system">Selon le système</option><option value="reduce">Réduites</option></select></label>
          <p id={`${id}-motion-help`} className="accessibility-motion-help">La réduction demandée par votre appareil reste toujours respectée.</p>
        </fieldset>
        <div className="accessibility-actions"><button type="button" onClick={resetPreferences}>Réinitialiser les préférences</button><button type="button" onClick={() => setOpen(false)}>Fermer</button></div>
      </DialogPanel></div>
    </Dialog>
  </>;
}
