// NITRO AGHQ settings (from Supabase > Project Settings > API).
// The anon key is meant to be public; the database rules keep the data locked to signed-in staff.
window.AGHQ_CONFIG = {
  SUPABASE_URL: "https://soaoijjxzzelohlxojih.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNvYW9pamp4enplbG9obHhvamloIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4MDE1NjYsImV4cCI6MjExMjM3NzU2Nn0.c6VbEZC001-w_ajN_A7sFD4vUBObpGUblmBcNPx-_no",
  STAFF_DOMAIN: "nitroswim.com",
  MICROSOFT_SIGN_IN: false   // change to true once Microsoft sign-in is set up in Supabase (README step 2)
};
