export function formatRssSync(value) {
  if (!value) return "Aucune synchronisation enregistrée";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Dernière synchronisation indisponible";
  const options = { timeZone: "Europe/Paris" };
  const day = new Intl.DateTimeFormat("fr-FR", { ...options, day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  const time = new Intl.DateTimeFormat("fr-FR", { ...options, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  return `Dernière synchronisation : ${day} à ${time}`;
}
