import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// Anonymous pages, including the learned-context mirror, boot without an account.
// Account, history, and saved analyses use the client only when both values exist.
export const supabase = url && key ? createClient(url, key) : null

// Separate anonymous waitlist transport; do not activate account/history routes.
const waitlistUrl = import.meta.env.VITE_WAITLIST_SUPABASE_URL
const waitlistKey = import.meta.env.VITE_WAITLIST_SUPABASE_KEY
export const waitlistSupabase = waitlistUrl && waitlistKey ? createClient(waitlistUrl, waitlistKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }) : null
