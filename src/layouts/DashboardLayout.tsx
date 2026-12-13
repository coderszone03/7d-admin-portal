import { useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../app/hooks'
import Sidebar from '../components/navigation/Sidebar'
import TopNav from '../components/navigation/TopNav'
import { logout, selectIsAuthenticated } from '../features/auth/authSlice'
import { AUTH_IDLE_TIMEOUT_MINUTES, AUTH_IDLE_WARNING_SECONDS } from '../features/auth/constants'
import {
  IDLE_TIMEOUT_MS,
  getLastActivity,
  hasSessionCookie,
  touchSession,
} from '../features/auth/session'

const IDLE_WARNING_DURATION_MS = AUTH_IDLE_WARNING_SECONDS * 1000
// How often the session state is re-checked. Checking against wall-clock timestamps
// (rather than relying on one long setTimeout) stays correct after the laptop sleeps
// or the tab is throttled in the background.
const SESSION_CHECK_INTERVAL_MS = 1000
// Activity events fire constantly (mousemove, scroll); renewing the session at most
// this often is plenty given a 15-minute window.
const ACTIVITY_THROTTLE_MS = 10 * 1000
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart'] as const

const SESSION_TIMEOUT_LABEL = `${AUTH_IDLE_TIMEOUT_MINUTES} minutes of inactivity`

const DashboardLayout = () => {
  const dispatch = useAppDispatch()
  const isAuthenticated = useAppSelector(selectIsAuthenticated)
  const location = useLocation()
  const navigate = useNavigate()
  const [sessionExpired, setSessionExpired] = useState(false)
  const [isIdleWarningOpen, setIsIdleWarningOpen] = useState(false)
  const [isMobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const expiryHandledRef = useRef(false)
  const isIdleWarningOpenRef = useRef(false)

  useEffect(() => {
    if (isAuthenticated) {
      setSessionExpired(false)
      expiryHandledRef.current = false
    }
  }, [isAuthenticated])

  // Sliding 15-minute idle session, shared across tabs:
  //  - any interaction (in any tab) renews the cookie and the shared last-activity time
  //  - every tab compares "now" with that shared time, so working in one tab keeps
  //    the others alive instead of an idle tab logging everyone out
  //  - 30s before the cut-off a warning lets the user stay signed in
  useEffect(() => {
    if (!isAuthenticated) {
      return
    }

    const expireSession = () => {
      if (expiryHandledRef.current) return
      expiryHandledRef.current = true
      isIdleWarningOpenRef.current = false
      setIsIdleWarningOpen(false)
      setSessionExpired(true)
      dispatch(logout())
    }

    const checkSession = () => {
      // Cookie gone: it expired (idle / browser closed), the user logged out in
      // another tab, or the API rejected the token.
      if (!hasSessionCookie()) {
        expireSession()
        return
      }
      const lastActivity = getLastActivity() ?? Date.now()
      const remaining = lastActivity + IDLE_TIMEOUT_MS - Date.now()
      if (remaining <= 0) {
        expireSession()
        return
      }
      const shouldWarn = remaining <= IDLE_WARNING_DURATION_MS
      if (shouldWarn !== isIdleWarningOpenRef.current) {
        isIdleWarningOpenRef.current = shouldWarn
        setIsIdleWarningOpen(shouldWarn)
      }
    }

    let lastTouch = 0
    const handleActivity = () => {
      // While the warning is up, only an explicit "Stay logged in" renews the session.
      if (isIdleWarningOpenRef.current) return
      const now = Date.now()
      if (now - lastTouch < ACTIVITY_THROTTLE_MS) return
      lastTouch = now
      touchSession()
    }

    // Capture phase on document so scrolls inside inner containers (e.g. <main>)
    // count too — scroll events don't bubble up to window.
    ACTIVITY_EVENTS.forEach((eventName) => {
      document.addEventListener(eventName, handleActivity, { capture: true, passive: true })
    })
    // Re-check immediately when the tab becomes visible again (e.g. after sleep).
    document.addEventListener('visibilitychange', checkSession)

    // Opening the dashboard counts as activity — unless the session already lapsed.
    checkSession()
    if (!expiryHandledRef.current) {
      touchSession()
      lastTouch = Date.now()
    }
    const interval = window.setInterval(checkSession, SESSION_CHECK_INTERVAL_MS)

    return () => {
      ACTIVITY_EVENTS.forEach((eventName) => {
        document.removeEventListener(eventName, handleActivity, { capture: true })
      })
      document.removeEventListener('visibilitychange', checkSession)
      window.clearInterval(interval)
    }
  }, [dispatch, isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated && !sessionExpired) {
      navigate('/login', { replace: true, state: { from: location } })
    }
  }, [isAuthenticated, sessionExpired, navigate, location])

  useEffect(() => {
    setMobileSidebarOpen(false)
  }, [location.pathname, sessionExpired])

  const handleGoToLogin = () => {
    setSessionExpired(false)
    navigate('/login', { replace: true })
  }

  const handleIdleStayLoggedIn = () => {
    touchSession()
    isIdleWarningOpenRef.current = false
    setIsIdleWarningOpen(false)
  }

  const handleIdleLogout = () => {
    isIdleWarningOpenRef.current = false
    setIsIdleWarningOpen(false)
    dispatch(logout())
  }

  const handleToggleSidebar = () => {
    setMobileSidebarOpen((prev) => !prev)
  }

  const handleCloseSidebar = () => {
    setMobileSidebarOpen(false)
  }

  if (!isAuthenticated && !sessionExpired) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return (
    <div className="relative flex h-screen overflow-hidden bg-background text-text-primary">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-surface-glow" />
      <Sidebar isMobileOpen={isMobileSidebarOpen} onClose={handleCloseSidebar} />
      <div className="flex min-h-screen flex-1 flex-col">
        <TopNav onToggleSidebar={handleToggleSidebar} />
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
          <div className="mx-auto w-full max-w-6xl space-y-6">
            <Outlet />
          </div>
        </main>
      </div>
      {isIdleWarningOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="relative w-full max-w-md rounded-3xl border border-border/60 bg-surface/95 p-8 shadow-[0_30px_80px_-40px_rgba(99,102,241,0.8)]">
            <div className="absolute -left-16 -top-16 h-32 w-32 rounded-full bg-accent/20 blur-3xl" />
            <div className="absolute -bottom-20 -right-16 h-40 w-40 rounded-full bg-warning/20 blur-3xl" />
            <div className="relative space-y-4 text-center">
              <h2 className="text-xl font-semibold text-text-primary">You are in idle mode</h2>
              <p className="text-sm text-text-muted">
                You’ve been inactive for a while. You will be logged out automatically in{' '}
                {Math.round(IDLE_WARNING_DURATION_MS / 1000)} seconds unless you choose to stay logged in.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={handleIdleStayLoggedIn}
                  className="inline-flex items-center justify-center rounded-2xl border border-border/60 bg-surface-muted/60 px-4 py-2 text-sm font-semibold text-text-secondary transition hover:border-accent/60 hover:text-accent"
                >
                  Stay logged in
                </button>
                <button
                  type="button"
                  onClick={handleIdleLogout}
                  className="inline-flex items-center justify-center rounded-2xl bg-danger/10 px-4 py-2 text-sm font-semibold text-danger transition hover:bg-danger/20"
                >
                  Log out now
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {sessionExpired ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/70 to-black/80 backdrop-blur-md" />
          <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-border/60 bg-surface/95 shadow-[0_30px_80px_-40px_rgba(99,102,241,0.8)]">
            <div className="absolute -left-24 -top-24 h-48 w-48 rounded-full bg-accent/20 blur-3xl" />
            <div className="absolute -bottom-32 -right-24 h-56 w-56 rounded-full bg-danger/20 blur-3xl" />
            <div className="relative px-12 py-12 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-danger/15 text-danger shadow-[0_15px_45px_-20px_rgba(239,68,68,0.7)]">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.4}
                  className="h-7 w-7"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m0 3h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                  />
                </svg>
              </div>
              <h2 className="mt-6 text-2xl font-semibold tracking-tight text-text-primary">
                Session timed out
              </h2>
              <p className="mt-3 text-sm leading-6 text-text-muted">
                You were signed out to keep your account secure. Save your work and sign back in to
                continue managing the workspace.
              </p>
              <div className="mt-8 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={handleGoToLogin}
                  className="inline-flex items-center justify-center rounded-2xl bg-accent px-5 py-3 text-sm font-semibold text-accent-foreground shadow-[0_20px_40px_-18px_rgba(99,102,241,0.8)] transition hover:bg-accent/90"
                >
                  Return to login
                </button>
                <p className="text-xs font-medium uppercase tracking-[0.25em] text-text-muted">
                  Session expired after {SESSION_TIMEOUT_LABEL}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default DashboardLayout
