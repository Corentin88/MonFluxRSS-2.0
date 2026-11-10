export default function Footer({ className = "" }) {
  return (
    <footer className={`app-footer ${className}`}>
      <p>© {new Date().getFullYear()} Corentin Lanaud · MonFluxRSS</p>
      <p>Les contenus appartiennent à leurs éditeurs.</p>
    </footer>
  );
}
