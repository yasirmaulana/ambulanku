import type { AuthSessionState, UserProfile } from "~/types/domain"

export function useSupabaseAuth() {
  const session = useState<AuthSessionState>("app-auth-session", () => ({
    isAuthenticated: false,
    email: null,
    userId: null,
    loading: true
  }))
  const accessToken = useState<string | null>("app-auth-token", () => null)
  const profile = useState<UserProfile | null>("app-auth-profile", () => null)
  const initialized = useState<boolean>("app-auth-initialized", () => false)

  function applyAuthState(payload: {
    accessToken: string | null
    session: AuthSessionState
    profile: UserProfile | null
  }) {
    accessToken.value = payload.accessToken
    session.value = payload.session
    profile.value = payload.profile
  }

  async function refreshSession() {
    const response = await $fetch<{
      accessToken: string | null
      session: AuthSessionState
      profile: UserProfile | null
    }>("/api/auth/session")

    applyAuthState(response)
    return response
  }

  async function initAuth() {
    if (initialized.value || !import.meta.client) {
      return
    }

    initialized.value = true
    await refreshSession()
  }

  async function requestOtp(input: { phone: string; fullName?: string }) {
    return $fetch<{
      status: string
      phone?: string
      expiresAt?: string
    }>("/api/auth/request-otp", {
      method: "POST",
      body: input
    })
  }

  async function verifyOtp(input: { phone: string; otp: string; fullName?: string }) {
    const response = await $fetch<{
      accessToken: string
      session: AuthSessionState
      profile: UserProfile
    }>("/api/auth/verify-otp", {
      method: "POST",
      body: input
    })

    applyAuthState(response)
    return response
  }

  async function syncProfile() {
    const response = await refreshSession()
    return response.profile
  }

  async function signOut() {
    await $fetch("/api/auth/logout", {
      method: "POST"
    })

    applyAuthState({
      accessToken: null,
      session: {
        isAuthenticated: false,
        email: null,
        userId: null,
        loading: false
      },
      profile: null
    })
  }

  return {
    session: readonly(session),
    accessToken,
    profile: readonly(profile),
    initAuth,
    refreshSession,
    requestOtp,
    verifyOtp,
    syncProfile,
    signOut
  }
}
