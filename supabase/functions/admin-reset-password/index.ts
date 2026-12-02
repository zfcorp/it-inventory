// Edge Function: admin-reset-password
// Lets an authenticated admin reset another user's password without ever
// shipping the service-role key to the browser.
//
// Deploy:
//   supabase functions deploy admin-reset-password
// Set the secret (server-side only, never in VITE_*):
//   supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
//
// The client calls it via supabase.functions.invoke('admin-reset-password', ...),
// which attaches the caller's session JWT in the Authorization header.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  if (!SERVICE_ROLE_KEY) {
    return new Response(
      JSON.stringify({ error: 'SUPABASE_SERVICE_ROLE_KEY secret is not set. Run: supabase secrets set SUPABASE_SERVICE_ROLE_KEY=...' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    )
  }

  // ── 1. Verify the caller's session JWT ─────────────────────
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace('Bearer ', '')
  if (!token) {
    return new Response(JSON.stringify({ error: 'Missing authorization token' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const callerClient = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: { user: caller }, error: userError } = await callerClient.auth.getUser(token)
  if (userError || !caller) {
    return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // ── 2. Verify the caller is an admin ───────────────────────
  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: profile, error: profileError } = await adminClient
    .from('user_profiles')
    .select('role')
    .eq('id', caller.id)
    .single()

  if (profileError || !profile || profile.role !== 'admin') {
    return new Response(JSON.stringify({ error: 'Only admins can reset passwords' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // ── 3. Validate the request body ────────────────────────────
  let body: { user_id?: string; new_password?: string }
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const { user_id, new_password } = body
  if (!user_id || typeof user_id !== 'string') {
    return new Response(JSON.stringify({ error: 'user_id is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  if (!new_password || typeof new_password !== 'string' || new_password.length < 6) {
    return new Response(JSON.stringify({ error: 'new_password must be at least 6 characters' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // ── 4. Perform the admin password update ───────────────────
  const { error: updateError } = await adminClient.auth.admin.updateUserById(user_id, {
    password: new_password,
  })

  if (updateError) {
    return new Response(JSON.stringify({ error: updateError.message }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
})
