import { createClient } from "@supabase/supabase-js"

let client: ReturnType<typeof createClient> | null = null

export function useSupabaseClient() {
  if (client) {
    return client
  }

  const config = useRuntimeConfig()

  if (!config.public.supabaseUrl || !config.public.supabaseAnonKey) {
    throw new Error(
      "Supabase public config belum lengkap. Periksa NUXT_PUBLIC_SUPABASE_URL dan NUXT_PUBLIC_SUPABASE_ANON_KEY."
    )
  }

  client = createClient(
    config.public.supabaseUrl,
    config.public.supabaseAnonKey
  )

  return client
}
