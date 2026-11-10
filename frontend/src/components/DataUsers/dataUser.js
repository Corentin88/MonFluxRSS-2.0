"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowPathIcon, ArrowRightOnRectangleIcon } from "@heroicons/react/24/outline";
import { useAuth } from "@/context/AuthContext";
import FormFeedback from "@/components/FormFeedback";
import api from "@/services/api";

export default function LoginBox({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const { login } = useAuth();
  const router = useRouter();

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true; setLoading(true); setError("");
    try {
      // Keep the existing API helper, JWT context and successful login flow.
      const data = await api.post("/api/login", { email, password });
      if (!data?.token) throw new Error("Adresse e-mail ou mot de passe incorrect.");
      login(data.token);
      onLogin?.();
      setEmail(""); setPassword("");
      router.push("/");
    } catch (err) {
      setError(err instanceof TypeError ? "Connexion au serveur impossible. Réessayez dans un instant." : err.status >= 500 ? "Le serveur ne peut pas vous connecter pour le moment. Réessayez." : err.message || "Identifiants invalides.");
    } finally { pending.current = false; setLoading(false); }
  }

  return <>
    <FormFeedback message={error} id="login-error" />
    <form onSubmit={handleSubmit} className="secondary-form" aria-busy={loading} aria-describedby={error ? "login-error" : undefined}>
      <fieldset disabled={loading}>
        <legend className="sr-only">Identifiants administrateur</legend>
        <div className="form-field"><label htmlFor="login-email">Adresse e-mail</label><input id="login-email" name="email" type="email" autoComplete="username" required placeholder="vous@exemple.fr" value={email} onChange={event => setEmail(event.target.value)} /></div>
        <div className="form-field"><label htmlFor="login-password">Mot de passe</label><input id="login-password" name="password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></div>
      </fieldset>
      <button type="submit" className="secondary-button primary full-width" disabled={loading}>{loading ? <ArrowPathIcon className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ArrowRightOnRectangleIcon aria-hidden="true" />}{loading ? "Connexion…" : "Se connecter"}</button>
    </form>
  </>;
}
