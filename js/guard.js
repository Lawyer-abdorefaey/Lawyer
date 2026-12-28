// js/guard.js
export async function loadCurrentUserGuard(supabase) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return { authenticated: false, profile: null, permissions: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_active")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) {
    return { authenticated: false, profile: null, permissions: null };
  }

  const { data: permissions } = await supabase
    .from("user_permissions")
    .select("can_manage_users, can_manage_permissions, can_edit_cases, can_delete_cases, can_view_finance")
    .eq("user_id", user.id)
    .single();

  return {
    authenticated: true,
    profile,
    permissions: permissions || {
      can_manage_users: false,
      can_manage_permissions: false,
      can_edit_cases: false,
      can_delete_cases: false,
      can_view_finance: false,
    },
  };
}

export function enforceAdminUI(guard) {
  const permissionsTab = document.querySelector('[data-tab="permissions"]');
  const usersTab = document.querySelector('[data-tab="users"]');
  const financeTab = document.querySelector('[data-tab="finance"]');

  if (!guard.permissions?.can_manage_permissions && permissionsTab) permissionsTab.remove();
  if (!guard.permissions?.can_manage_users && usersTab) usersTab.remove();
  if (!guard.permissions?.can_view_finance && financeTab) financeTab.remove();
}

export function subscribeCasesRealtime(supabase, onChange) {
  return supabase
    .channel("mizan-cases-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "cases" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "hearings" }, onChange)
    .subscribe();
}

