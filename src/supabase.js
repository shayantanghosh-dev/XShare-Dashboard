import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY

if (!supabaseUrl || !supabaseKey) throw new Error('Configure VITE_SUPABASE_URL and VITE_SUPABASE_KEY')
if (supabaseKey.startsWith('sb_secret_')) throw new Error('Never use a secret key in the frontend')
if (supabaseKey.split('.').length === 3) {
  try {
    const payload = JSON.parse(atob(supabaseKey.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (payload.role !== 'anon') throw new Error('Frontend requires an anon key')
  } catch { throw new Error('Frontend requires a valid public anon key') }
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})