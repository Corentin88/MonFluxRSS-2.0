import { ArrowUpRightIcon, BookOpenIcon, ServerStackIcon, ComputerDesktopIcon } from "@heroicons/react/24/outline";

const documents = [
  { title: "Documentation du projet", text: "Le README principal présente le projet et le démarrage local avec Docker.", url: "https://github.com/Corentin88/MonFluxRSS-2.0/blob/master/README.md", icon: BookOpenIcon },
  { title: "Backend et administration", text: "Retrouvez la documentation Symfony, notamment la création d’un compte administrateur et la gestion des flux.", url: "https://github.com/Corentin88/MonFluxRSS-2.0/blob/master/backend/monfluxrss_readme.md", icon: ServerStackIcon },
  { title: "Frontend Next.js", text: "Consultez le README du frontend pour son installation et son utilisation.", url: "https://github.com/Corentin88/MonFluxRSS-2.0/blob/master/frontend/README.md", icon: ComputerDesktopIcon },
];

export default function Installation() {
  return <section className="secondary-page installation-page" aria-labelledby="installation-title">
    <div className="secondary-heading"><div><p className="page-eyebrow">Documentation</p><h1 id="installation-title">Installation</h1><p>Les ressources du projet, réunies pour vous orienter.</p></div></div>
    <div className="documentation-notice"><BookOpenIcon aria-hidden="true" /><p>Cette page est en cours de création. Les instructions restent disponibles dans les README du projet sur GitHub.</p></div>
    <ol className="documentation-list">{documents.map(({ title, text, url, icon: Icon }, index) => <li key={url} className="secondary-panel documentation-item"><span className="document-number">0{index + 1}</span><div><Icon aria-hidden="true" /><h2>{title}</h2><p>{text}</p><a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Consulter : ${title} sur GitHub (nouvel onglet)`}>Consulter sur GitHub<ArrowUpRightIcon aria-hidden="true" /></a></div></li>)}</ol>
  </section>;
}
