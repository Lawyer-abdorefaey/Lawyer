export async function loadCurrentUserGuard(client) {
  const fail = (error) => ({ authenticated: false, error });
  try {
    const { data, error } = await client.auth.getSession();
    if (error) return fail(error.message);
    const user = data?.session?.user;
    if (!user) return fail('');

    const { data: profile, error: pErr } = await client
      .from('profiles').select('id, full_name, role, is_active')
      .eq('id', user.id).maybeSingle();
    if (pErr) return fail('تعذر قراءة جدول profiles: ' + pErr.message);
    if (!profile) return fail('الحساب ده ملوش صف في جدول profiles. الـ ID: ' + user.id);
    if (!profile.is_active) return fail('الحساب غير مفعّل (is_active = false).');

    const { data: perms, error: permErr } = await client
      .from('user_permissions')
      .select('can_edit_cases, can_view_finance, can_manage_users')
      .eq('user_id', user.id).maybeSingle();
    if (permErr) return fail('تعذر قراءة جدول user_permissions: ' + permErr.message);

    const isOwner = profile.role === 'owner' || profile.role === 'admin';
    return {
      authenticated: true, user, profile,
      permissions: perms || { can_edit_cases: isOwner, can_view_finance: isOwner, can_manage_users: isOwner }
    };
  } catch (err) {
    return fail(err?.message || 'خطأ غير متوقع.');
  }
}

export function subscribeCasesRealtime(client, onChange) {
  return client.channel('cases-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cases' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'hearings' }, onChange)
    .subscribe();
}
