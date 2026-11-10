// UI visibility only. The API remains responsible for authorizing each action.
export function hasAdminRole(payload) {
  return Array.isArray(payload?.roles) && payload.roles.includes("ROLE_ADMIN");
}
