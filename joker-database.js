(() => {
  const config = window.JOKER_CONFIG;
  if (!window.supabase || !config?.supabaseUrl || !config.supabasePublishableKey ||
      config.supabasePublishableKey.startsWith('PASTE_')) return;
  try {
    window.jokerDatabase = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
      auth: {persistSession: true, autoRefreshToken: true}
    });
  } catch (error) {
    console.error('Joker Store: could not initialize Supabase', error);
  }
})();
