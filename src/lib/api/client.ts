import axios from 'axios'
import { getCookie } from '../utils/cookies'
import { AUTH_COOKIE_KEY } from '../../features/auth/constants'
import { endSession, hasSessionCookie } from '../../features/auth/session'

const resolveBaseURL = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL as string
  }
  // In dev, hit the Vite proxy so the browser sees same-origin and CORS is bypassed.
  if (import.meta.env.DEV) {
    return ''
  }
  return 'https://7ddesign-backend.maverickz.online'
}

const client = axios.create({
  baseURL: resolveBaseURL(),
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

client.interceptors.request.use(
  async (config) => {
    const raw = getCookie(AUTH_COOKIE_KEY)

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { token?: string }

        if (parsed.token) {
          const headers = (config.headers ?? {}) as Record<string, unknown>
          headers.Authorization = `Bearer ${parsed.token}`
          config.headers = headers as any
        }
      } catch {
        // Ignore malformed cookie data.
      }
    }

    return config
  },
  (error) => Promise.reject(error),
)

const LOGIN_PATH = '/api/admin/login'

client.interceptors.response.use(
  (response) => response,
  (error) => {
    // The server rejected our token (expired or revoked). Clear the session so the
    // dashboard shows "Session timed out" instead of leaving the user on a page
    // where every request fails. A 401 from the login call itself just means
    // wrong credentials, so it's left for the login form to report.
    const status = error?.response?.status
    const url: string = error?.config?.url ?? ''
    if (status === 401 && !url.includes(LOGIN_PATH) && hasSessionCookie()) {
      endSession()
    }
    return Promise.reject(error)
  },
)

export default client
