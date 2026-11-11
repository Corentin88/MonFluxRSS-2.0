"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import {
  RssIcon, Squares2X2Icon, BookOpenIcon, PlusCircleIcon, TrashIcon,
  Bars3Icon, XMarkIcon, ArrowPathIcon, ArrowRightOnRectangleIcon,
  ArrowLeftOnRectangleIcon, ChevronRightIcon, CheckIcon, MoonIcon, SunIcon,
  CpuChipIcon, PuzzlePieceIcon, CakeIcon, RocketLaunchIcon, ArrowUpRightIcon,
} from "@heroicons/react/24/outline";
import { useAuth } from "@/context/AuthContext";
import { CATEGORIES, useCategory } from "@/context/CategoryContext";
import { useTheme } from "@/context/ThemeContext";
import api from "@/services/api";
import RssSyncDiagnostics from "@/components/RssSyncDiagnostics";
import AccessibilityPreferences from "@/components/AccessibilityPreferences";

const categoryIcons = [CpuChipIcon, PuzzlePieceIcon, CakeIcon, RocketLaunchIcon];
const navigation = [
  { href: "/", label: "Articles", icon: Squares2X2Icon },
  { href: "/sources", label: "Sources RSS", icon: RssIcon },
  { href: "/installation", label: "Installation", icon: BookOpenIcon },
];
const administration = [
  { href: "/ajoutFlux", label: "Ajouter une source", icon: PlusCircleIcon },
  { href: "/deleteFlux", label: "Supprimer une source", icon: TrashIcon },
];

function Brand({ onNavigate }) {
  return (
    <Link href="/" className="brand" onClick={onNavigate} aria-label="MonFluxRSS, accueil des articles">
      <span className="brand-mark"><RssIcon aria-hidden="true" /></span>
      <span><span className="brand-name">MonFlux<span>RSS</span></span><span className="brand-caption">Votre espace de veille</span></span>
    </Link>
  );
}

function Navigation({ pathname, isAdmin, onNavigate, onDiagnostics }) {
  const { selectedType, setSelectedType } = useCategory();
  const renderLink = ({ href, label, icon: Icon }) => (
    <Link key={href} href={href} onClick={onNavigate} aria-current={pathname === href ? "page" : undefined} className={`nav-link ${pathname === href ? "is-active" : ""}`}>
      <Icon aria-hidden="true" /><span>{label}</span>
      {pathname === href && <ChevronRightIcon aria-hidden="true" className="nav-chevron" />}
    </Link>
  );
  return (
    <>
      <nav aria-label="Navigation principale" className="sidebar-nav">
        <p className="nav-section-label">Votre espace</p>
        <div className="nav-group">{navigation.map(renderLink)}</div>
        <p className="nav-section-label">Catégories</p>
        <div className="nav-group">
          {CATEGORIES.map(({ value, label }, index) => {
            const Icon = categoryIcons[index];
            const active = pathname === "/" && selectedType === value;
            return (
              <Link key={value} href="/" aria-current={active ? "true" : undefined} className={`nav-link category-link ${active ? "is-selected" : ""}`} onClick={() => { setSelectedType(value); onNavigate?.(); }}>
                <Icon aria-hidden="true" /><span>{label}</span>{active && <><span className="category-dot" aria-hidden="true" /><CheckIcon className="selection-check" aria-hidden="true" /></>}
              </Link>
            );
          })}
        </div>
        {isAdmin && <><p className="nav-section-label">Administration</p><div className="nav-group">{administration.map(renderLink)}<button type="button" className="nav-link" onClick={onDiagnostics}><ArrowPathIcon aria-hidden="true" /><span>Synchronisations RSS</span></button></div></>}
      </nav>
      <div className="sidebar-note">
        <ArrowUpRightIcon aria-hidden="true" />
        <p>Le meilleur de vos sources.<br /><span>À lire sur leurs sites d’origine.</span></p>
      </div>
      <div className="sidebar-bottom"><span className="status-dot" aria-hidden="true" /> Agrégateur RSS <span className="version-label">2.0</span></div>
    </>
  );
}

export default function Header() {
  const pathname = usePathname();
  const { isLogged, isAdmin, logout } = useAuth();
  const { selectedType } = useCategory();
  const { resolvedTheme, setPreference } = useTheme();
  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
  const themeAction = nextTheme === "light" ? "Activer le mode clair" : "Activer le mode sombre";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  function openDiagnostics() { setMobileOpen(false); setDiagnosticsOpen(true); }
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateMessage, setUpdateMessage] = useState("");
  const [updateError, setUpdateError] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  const title = [...navigation, ...administration, { href: "/login", label: "Connexion" }].find(item => item.href === pathname)?.label || "MonFluxRSS";
  const currentCategory = CATEGORIES.find(category => category.value === selectedType)?.label;

  async function handleUpdate() {
    setIsUpdating(true);
    setUpdateError(false);
    setUpdateMessage("Actualisation des articles en cours…");
    try {
      const data = await api.post("/api/update-articles");
      if (!data) return; // The existing API helper handles session expiry.
      setUpdateMessage(data.message || "Articles actualisés.");
      window.location.reload();
    } catch (error) {
      setUpdateError(true);
      setUpdateMessage(error.message || "L’actualisation a échoué. Réessayez.");
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <>
      <aside className="desktop-sidebar" aria-label="Barre latérale">
        <Brand />
        <Navigation pathname={pathname} isAdmin={isAdmin} onDiagnostics={openDiagnostics} />
      </aside>
      <header className="app-header">
        <div className="header-location">
          <button type="button" className="icon-button mobile-menu-button" aria-label="Ouvrir la navigation" aria-expanded={mobileOpen} aria-controls={mobileOpen ? "mobile-navigation" : undefined} onClick={() => setMobileOpen(true)}>
            <Bars3Icon aria-hidden="true" />
          </button>
          <div className="header-heading"><p>{title}</p><span>{pathname === "/" ? currentCategory : "MonFluxRSS"}</span></div>
          {pathname === "/" && <span className="header-badge">Vue par catégorie</span>}
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="icon-button theme-toggle"
            aria-label={themeAction}
            title={themeAction}
            disabled={resolvedTheme === null}
            onClick={() => setPreference(nextTheme)}
          >
            {resolvedTheme === "dark" ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
          </button>
          <AccessibilityPreferences />
          {isLogged ? (
            <>
              {isAdmin && <button type="button" className="shell-button" onClick={handleUpdate} disabled={isUpdating} aria-label={isUpdating ? "Actualisation en cours" : "Actualiser les articles"}>
                <ArrowPathIcon className={isUpdating ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden="true" /><span className="action-label">{isUpdating ? "Actualisation…" : "Actualiser"}</span>
              </button>}
              <button type="button" onClick={logout} className="icon-button" aria-label="Se déconnecter" title="Se déconnecter"><ArrowLeftOnRectangleIcon aria-hidden="true" /></button>
            </>
          ) : (
            <Link href="/login" className="shell-button primary header-login" aria-label="Se connecter" aria-current={pathname === "/login" ? "page" : undefined}><ArrowRightOnRectangleIcon aria-hidden="true" /><span className="header-login-label">Se connecter</span></Link>
          )}
        </div>
      </header>
      {updateMessage && <div role={updateError ? "alert" : "status"} className={`shell-message ${updateError ? "is-error" : ""}`}>{updateMessage}</div>}
      <Dialog open={mobileOpen} onClose={setMobileOpen} className="mobile-navigation-dialog">
        <DialogBackdrop className="navigation-backdrop" />
        <DialogPanel id="mobile-navigation" className="mobile-sidebar">
          <DialogTitle className="sr-only">Navigation MonFluxRSS</DialogTitle>
          <div className="mobile-sidebar-brand"><Brand onNavigate={() => setMobileOpen(false)} /><button type="button" className="icon-button" aria-label="Fermer la navigation" onClick={() => setMobileOpen(false)}><XMarkIcon aria-hidden="true" /></button></div>
          <Navigation pathname={pathname} isAdmin={isAdmin} onNavigate={() => setMobileOpen(false)} onDiagnostics={openDiagnostics} />
        </DialogPanel>
      </Dialog>
      {isAdmin && <RssSyncDiagnostics open={diagnosticsOpen} onClose={() => setDiagnosticsOpen(false)} />}
    </>
  );
}
