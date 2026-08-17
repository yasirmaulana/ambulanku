export default defineNuxtConfig({
  compatibilityDate: "2026-05-06",
  devtools: { enabled: true },
  modules: ["@nuxtjs/tailwindcss"],
  css: ["~/assets/css/tailwind.css"],
  runtimeConfig: {
    appAuthSecret: process.env.APP_AUTH_SECRET,
    fonnteToken: process.env.FONNTE_TOKEN,
    adminBankName: process.env.ADMIN_BANK_NAME ?? "",
    adminBankAccountNumber: process.env.ADMIN_BANK_ACCOUNT_NUMBER ?? "",
    adminBankAccountHolder: process.env.ADMIN_BANK_ACCOUNT_HOLDER ?? ""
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
