export const AUTH_COOKIE_KEY = '7d-admin-auth'

// Sliding session: the auth cookie lives for this long after the user's *last
// activity* and is renewed on every interaction (in any tab). An active user is
// never asked to log in again; 15 minutes without activity clears the session —
// including when the browser was closed or the laptop was asleep.
export const AUTH_IDLE_TIMEOUT_MINUTES = 15
export const AUTH_COOKIE_MAX_AGE_MINUTES = AUTH_IDLE_TIMEOUT_MINUTES

// How long before the idle cut-off the "Are you still there?" warning appears.
export const AUTH_IDLE_WARNING_SECONDS = 30

// Shared (cross-tab) timestamp of the last user activity.
export const AUTH_LAST_ACTIVITY_KEY = '7d-admin-last-activity'
