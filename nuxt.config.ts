export default defineNuxtConfig({
  compatibilityDate: "2026-05-06",
  devtools: { enabled: true },
  modules: ["@nuxtjs/tailwindcss"],
  css: ["~/assets/css/tailwind.css", "~/assets/css/main.css"],
  runtimeConfig: {
    supabaseSecretKey:
      process.env.SUPABASE_SECRET_KEY ??
      process.env.NUXT_SUPABASE_SERVICE_ROLE_KEY ??
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    appAuthSecret: process.env.APP_AUTH_SECRET,
    fonnteToken: process.env.FONNTE_TOKEN,
    adminBankName: process.env.ADMIN_BANK_NAME ?? "",
    adminBankAccountNumber: process.env.ADMIN_BANK_ACCOUNT_NUMBER ?? "",
    adminBankAccountHolder: process.env.ADMIN_BANK_ACCOUNT_HOLDER ?? "",
    public: {
      supabaseUrl:
        process.env.NUXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL,
      supabaseAnonKey:
        process.env.NUXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_KEY
    }
  },
  app: {
    head: {
      title: "AmbulansKu",
      meta: [
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1"
        },
        {
          name: "description",
          content:
            "Marketplace ambulans digital untuk pemesanan darurat, terjadwal, dan jenazah."
        }
      ]
    }
  }
})
