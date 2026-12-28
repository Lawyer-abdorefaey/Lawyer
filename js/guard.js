(function () {
  const SUPABASE_URL = window.AL_MIZAN_SUPABASE_URL || 'https://ckgstxbyfvhpzeorifvn.supabase.co';
  const SUPABASE_ANON_KEY = window.AL_MIZAN_SUPABASE_ANON_KEY || '';

  function createClient() {
    if (window.supabaseClient) return window.supabaseClient;
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error('مكتبة Supabase غير محمّلة. تأكد من ترتيب السكربتات.');
    }
    if (!SUPABASE_ANON_KEY) {
      throw new Error('مفتاح Supabase anon غير مضبوط في js/guard.js أو js/config.js.');
    }
    window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    return window.supabaseClient;
  }

  async function fetchAccessContext(client, userId) {
    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('id, full_name, role, is_active')
      .eq('id', userId)
      .maybeSingle();

    if (profileError) {
      return { ok: false, reason: 'تعذر قراءة ملف المستخدم (profiles): ' + profileError.message };
    }
    if (!profile) {
      return { ok: false, reason: 'لا يوجد ملف تعريفي لهذا الحساب في جدول profiles.' };
    }
    if (!profile.is_active) {
      return { ok: false, reason: 'هذا الحساب غير مفعّل في النظام.' };
    }

    const { data: permissions, error: permError } = await client
      .from('user_permissions')
      .select('can_edit_cases, can_view_finance, can_manage_users')
      .eq('user_id', userId)
      .maybeSingle();

    if (permError) {
      return { ok: false, reason: 'تعذر قراءة الصلاحيات (user_permissions): ' + permError.message };
    }

    const isOwner = profile.role === 'owner' || profile.role === 'admin';
    return {
      ok: true,
      profile,
      permissions: permissions || {
        can_edit_cases: isOwner,
        can_view_finance: isOwner,
        can_manage_users: isOwner
      }
    };
  }

  async function signInWithEmail(email, password) {
    const client = createClient();
    const cleanEmail = (email || '').trim().toLowerCase();

    if (!cleanEmail || !password) {
      return { ok: false, error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' };
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password
    });

    if (error) {
      return { ok: false, error: error.message || 'بيانات الدخول غير صحيحة.' };
    }

    const access = await fetchAccessContext(client, data.user.id);
    if (!access.ok) {
      await client.auth.signOut();
      return { ok: false, error: access.reason };
    }

    return { ok: true, user: data.user, ...access };
  }

  async function signOutUser() {
    const client = createClient();
    await client.auth.signOut();
  }

  async function checkGuard() {
    try {
      const client = createClient();
      const { data, error } = await client.auth.getSession();
      if (error) {
        return { authenticated: false, error: error.message };
      }
      const session = data?.session;
      if (!session?.user) {
        return { authenticated: false, error: '' };
      }
      const access = await fetchAccessContext(client, session.user.id);
      if (!access.ok) {
        return { authenticated: false, error: access.reason };
      }
      return { authenticated: true, user: session.user, ...access };
    } catch (err) {
      return { authenticated: false, error: err?.message || 'خطأ غير متوقع في الحارس.' };
    }
  }

  window.AlMizanGuard = {
    createClient,
    signInWithEmail,
    signOutUser,
    checkGuard
  };
})();
