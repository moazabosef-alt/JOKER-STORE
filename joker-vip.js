(() => {
  'use strict';

  const config = window.JOKER_CONFIG || {};
  const get = id => document.getElementById(id);
  const dialog = get('vipDialog');
  const form = get('vipJoinForm');
  const join = get('vipJoin');
  const submit = form.querySelector('button[type="submit"]');
  const errorBox = get('vipJoinError');
  const visitorKey = 'joker_visitor_id_v1';
  const referralKey = 'joker_vip_ref_code_v1';

  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }

  const savedVisitor = read(visitorKey);
  const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const visitor = uuidPattern.test(savedVisitor || '') ? savedVisitor :
    globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
      const random = Math.floor(Math.random() * 16);
      return (char === 'x' ? random : (random & 3) | 8).toString(16);
    });
  write(visitorKey, visitor);
  window.jokerVisitorId = visitor;

  async function rpc(name, args = {}) {
    const {supabaseUrl, supabasePublishableKey: key} = config;
    if (!supabaseUrl?.startsWith('https://') || !key || key.startsWith('PASTE_')) {
      throw Error('الاتصال بقاعدة البيانات غير متاح حاليًا. حاول مرة أخرى لاحقًا.');
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(new URL('/rest/v1/rpc/' + name, supabaseUrl), {
        method: 'POST',
        headers: {apikey: key, 'Content-Type': 'application/json'},
        signal: controller.signal,
        body: JSON.stringify(args)
      });
      const result = await response.json();
      if (!response.ok) throw Error(result?.message || 'تعذّر الاتصال بخدمة VIP.');
      return Array.isArray(result) ? result[0] : result;
    } catch (error) {
      if (error.name === 'AbortError' || error instanceof TypeError) {
        throw Error('تعذّر الاتصال بخدمة VIP. تحقق من الإنترنت وحاول مرة أخرى.');
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
  }

  function showInvite(code) {
    if (!code) return;
    get('vipInviteTools').hidden = false;
    get('vipCopyInvite').onclick = async () => {
      const url = new URL(location.href);
      url.searchParams.set('ref', code);
      url.hash = 'vip';
      try {
        await navigator.clipboard.writeText(url.href);
        get('vipConfirmation').textContent = 'تم نسخ رابط الدعوة.';
      } catch {
        window.prompt('انسخ رابط الدعوة:', url.href);
      }
    };
  }

  function setTotal(total) {
    if (total != null) get('vipTotal').textContent = Number(total).toLocaleString('ar-LY');
  }

  join.addEventListener('click', () => {
    showError('');
    if (!dialog.open) dialog.showModal();
  });
  get('vipDialogClose').addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const fields = new FormData(form);
    const name = String(fields.get('name')).trim();
    const phone = String(fields.get('phone')).trim();
    if (name.length < 2) {
      showError('الاسم يجب أن يكون بين حرفين و100 حرف.');
      return;
    }

    submit.disabled = true;
    showError('');
    try {
      const result = await rpc('joker_vip_register', {
        p_visitor: visitor,
        p_name: name,
        p_phone: phone,
        p_whatsapp: String(fields.get('whatsapp')).trim() || phone,
        p_address: String(fields.get('address')).trim() || null,
        p_referral_code: new URLSearchParams(location.search).get('ref') || null,
        p_allow_public_feature: fields.has('publicName')
      });
      if (!result?.ok) throw Error('تعذّر إكمال التسجيل. حاول مرة أخرى.');
      setTotal(result.vip_total);
      if (result.referral_code) {
        write(referralKey, result.referral_code);
        showInvite(result.referral_code);
      }
      form.reset();
      dialog.close();
      get('vipConfirmation').textContent = 'تم تسجيل عضويتك بنجاح. أهلاً بك في VIP!';
    } catch (error) {
      showError(error.message || 'تعذّر إكمال التسجيل.');
    } finally {
      submit.disabled = false;
    }
  });

  const referral = read(referralKey);
  showInvite(referral);
  rpc('joker_vip_counts').then(result => {
    setTotal(result?.total_vip);
    const likes = get('likes');
    if (result?.total_likes != null && likes.textContent === '—') {
      likes.textContent = Number(result.total_likes).toLocaleString('ar-LY');
    }
  }).catch(() => {});
  rpc('joker_vip_member_of_month').then(result => {
    if (!result) return;
    const box = get('vipMonthly');
    const label = document.createElement('span');
    label.textContent = '⭐ عضو الجوكر المميز لهذا الشهر';
    const name = document.createElement('strong');
    name.textContent = result.display_name;
    box.replaceChildren(label, name);
    if (result.note) {
      const note = document.createElement('small');
      note.textContent = result.note;
      box.append(note);
    }
    box.hidden = false;
  }).catch(() => {});
  rpc('joker_vip_track_visit', {p_visitor: visitor}).catch(() => {});
})();
