import Link from "next/link";
import { LockClosedIcon } from "@heroicons/react/24/outline";
import LoginBox from "@/components/DataUsers/dataUser";

export default function LoginPage() {
  return <section className="secondary-page login-page" aria-labelledby="login-title">
    <div className="login-intro"><span className="login-mark"><LockClosedIcon aria-hidden="true" /></span><p className="page-eyebrow">Espace administrateur</p><h1 id="login-title">Connexion</h1><p>Retrouvez les outils de gestion de votre veille.</p></div>
    <div className="secondary-panel login-panel"><h2>Bienvenue sur MonFluxRSS</h2><p className="panel-intro">Connectez-vous pour gérer les sources et actualiser les articles.</p><LoginBox /></div>
    <p className="login-return">La consultation des articles reste publique. <Link href="/">Retour au fil →</Link></p>
  </section>;
}
