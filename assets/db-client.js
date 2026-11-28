// وحدة الاتصال المباشر بقاعدة البيانات السحابية الحقيقية (سوبابيس)
const SUPABASE_URL = 'https://qvmfaaudskpxiacaxbpn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_gI8IwaPlHai5Vjjv1o1urw_mGJ0KpkI';

const DB_HEADERS = {
  'apikey': SUPABASE_KEY,
  'Authorization': `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json'
};

window.FreedomDB = {
  // جلب إحصاءات الـ ٢٧ محافظة الحقيقية والموزونة بالتعداد السكاني
  async fetchGovernorates() {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/governorates?select=*&order=registered_count.desc`, {
      headers: DB_HEADERS
    });
    if (!res.ok) throw new Error('تعذر الاتصال بقاعدة البيانات السحابية');
    return await res.json();
  },

  // جلب التوزيع الفعلي للمراكز والأقسام داخل محافظة محددة
  async fetchSubdivisionStats(governorateId) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_governorate_subdivision_counts`, {
      method: 'POST',
      headers: DB_HEADERS,
      body: JSON.stringify({ p_governorate_id: governorateId })
    });
    if (!res.ok) return [];
    return await res.json();
  },

  // تسجيل مشارك جديد في يوم الكرامة وحفظ صوته فعلياً في قاعدة البيانات
  async registerParticipant(payload) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/register_participant`, {
      method: 'POST',
      headers: DB_HEADERS,
      body: JSON.stringify({
        p_username: payload.username,
        p_password: payload.password,
        p_governorate_id: payload.governorateId,
        p_subdivision_id: payload.subdivisionId,
        p_subdivision_name_ar: payload.subdivisionNameAr,
        p_age_group: payload.ageGroup,
        p_residence_status: payload.residenceStatus || 'inside_egypt'
      })
    });
    const data = await res.json();
    if (!res.ok) {
      const msg = (data && data.message) || '';
      if (msg.includes('USERNAME_TAKEN')) throw new Error('اسم المعرف هذا مسجل بالفعل، اختر اسماً آخر.');
      if (msg.includes('PASSWORD_TOO_SHORT')) throw new Error('كلمة المرور يجب ألا تقل عن ٦ أحرف أو أرقام.');
      if (msg.includes('INVALID_USERNAME_LENGTH')) throw new Error('اسم المعرف يجب أن يكون بين ٣ و٣٢ حرفاً.');
      throw new Error('تعذر إتمام التسجيل، تأكد من البيانات وحاول مرة أخرى.');
    }
    return data;
  },

  // توثيق الانضمام للجان الشعبية بعد إقرار درع الأمان
  async joinPopularCommittee(participantId) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/join_popular_committee`, {
      method: 'POST',
      headers: DB_HEADERS,
      body: JSON.stringify({ p_participant_id: participantId })
    });
    const data = await res.json();
    if (!res.ok) throw new Error('تعذر تحديث حالة الانضمام للجان الشعبية.');
    return data;
  },

  // تسجيل الدخول للحساب
  async loginParticipant(username, password) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/login_participant`, {
      method: 'POST',
      headers: DB_HEADERS,
      body: JSON.stringify({ p_username: username, p_password: password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error('اسم المعرف أو كلمة المرور غير صحيحة.');
    return data;
  },

  // استعادة كلمة المرور عبر رمز الاسترداد الشخصي الآمن
  async recoverPassword(username, recoveryCode, newPassword) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/recover_participant_password`, {
      method: 'POST',
      headers: DB_HEADERS,
      body: JSON.stringify({
        p_username: username,
        p_recovery_code: recoveryCode,
        p_new_password: newPassword
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error('رمز الاسترداد أو اسم المعرف غير صحيح.');
    return data;
  }
};
