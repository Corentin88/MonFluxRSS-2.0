import "./globals.css";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { AuthProvider } from "@/context/AuthContext";
import { CategoryProvider } from "@/context/CategoryContext";

export const metadata = {
  title: "MonFluxRSS — Votre espace de veille",
  description: "Retrouvez vos sources et consultez les articles sur leurs sites d’origine.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>
        <AuthProvider>
          <CategoryProvider>
            <a href="#contenu" className="skip-link">Aller au contenu</a>
            <Header />
            <div className="app-body">
              <main id="contenu" tabIndex={-1} className="app-main">{children}</main>
              <Footer />
            </div>
          </CategoryProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
