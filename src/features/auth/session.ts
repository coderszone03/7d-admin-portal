import { deleteCookie, getCookie, setCookie } from '../../lib/utils/cookies'
import {
  AUTH_COOKIE_KEY,
  AUTH_COOKIE_MAX_AGE_MINUTES,
  AUTH_IDLE_TIMEOUT_MINUTES,
  AUTH_LAST_ACTIVITY_KEY,
} from './constants'

export const IDLE_TIMEOUT_MS = AUTH_IDLE_TIMEOUT_MINUTES * 60 * 1000

const writeLastActivity = (timestamp: number) => {
  try {
    localStorage.setItem(AUTH_LAST_ACTIVITY_KEY, String(timestamp))
  } catch {
    // Storage can be unavailable (private mode, blocked site data); the cookie
    // expiry still enforces the idle timeout on its own.
  }
}

/** Starts a fresh session after login. */
export const startSession = (cookieValue: string) => {
  setCookie(AUTH_COOKIE_KEY, cookieValue, { minutes: AUTH_COOKIE_MAX_AGE_MINUTES })
  writeLastActivity(Date.now())
}

/**
 * Records user activity: pushes the cookie expiry out to a full idle window from
 * now and updates the shared last-activity time so every open tab sees it.
 * Returns false if there is no session to extend.
 */
export const touchSession = (): boolean => {
  const raw = getCookie(AUTH_COOKIE_KEY)
  if (!raw) return false
  setCookie(AUTH_COOKIE_KEY, raw, { minutes: AUTH_COOKIE_MAX_AGE_MINUTES })
  writeLastActivity(Date.now())
  return true
}

/** Last recorded activity across all tabs, or null if unknown. */
export const getLastActivity = (): number | null => {
  try {
    const value = Number(localStorage.getItem(AUTH_LAST_ACTIVITY_KEY))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

export const hasSessionCookie = () => Boolean(getCookie(AUTH_COOKIE_KEY))

/** Clears every trace of the session (cookie + activity marker). */
export const endSession = () => {
  deleteCookie(AUTH_COOKIE_KEY)
  try {
    localStorage.removeItem(AUTH_LAST_ACTIVITY_KEY)
  } catch {
    // Ignore unavailable storage.
  }
}
