export async function formError(response, fallback) {
  if (response.status === 401) return "Votre session a expiré. Reconnectez-vous pour continuer.";
  if (response.status === 403) return "Vous ne disposez pas des droits nécessaires pour cette action.";
  if (response.status >= 500) return `${fallback} Réessayez dans un instant.`;
  const body = await response.json().catch(() => null);
  const data = body && typeof body === "object" ? body : {};
  if (Array.isArray(data.violations) && data.violations.length) {
    const labels = { name: "Nom", url: "Adresse du flux", type: "Catégorie" };
    return data.violations.map(item => `${labels[item.propertyPath] || item.propertyPath || "Champ"} : ${item.message}`).join(" ");
  }
  return [data.detail, data["hydra:description"], data.description, data.message].find(value => typeof value === "string" && value.trim()) || fallback;
}
