"use client";

/**
 * SessionGuard — logs the user out and shows the login page when the session
 * ends, instead of leaving menus, entries and reports failing with errors.
 *
 * Two triggers:
 *  1. Inactivity: no mouse/keyboard/touch/scroll activity in any tab for
 *     IDLE_TIMEOUT_MINUTES (NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES, default 30).
 *     Activity is shared across tabs through localStorage, so working in one
 *     tab keeps the others alive, and a laptop waking from sleep is checked
 *     as soon as the tab is visible again.
 *     While the user IS active, /authRoutes/keepalive is pinged every few
 *     minutes so the access token is renewed before it expires (many backend
 *     endpoints do not refresh it themselves).
 *  2. Server says the session is gone: a global axios interceptor (covers
 *     fetchWithCookie and apiClient, i.e. every page) watches for an expired /
 *     missing token answer and logs out.
 *
 * Only runs on the dashboards; the login page is left alone.
 */

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import axios from "axios";
import { logout } from "@/utils/auth";
import { apiRoutes } from "@/utils/api";

const IDLE_TIMEOUT_MINUTES = (() => {
  const n = Number(process.env.NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES);
  return Number.isFinite(n) && n > 0 ? n : 30;
})();
const IDLE_TIMEOUT_MS = IDLE_TIMEOUT_MINUTES * 60 * 1000;
const LAST_ACTIVITY_KEY = "last_activity_at";
const KEEPALIVE_EVERY_MS = 5 * 60 * 1000;
const DASHBOARD_PREFIXES = ["/dashboardportal", "/dashboardadmin", "/dashboardctrldesk"];

/**
 * 401/403 answers that mean "this request failed" rather than "your session
 * ended" (wrong password for Modify Attendance, permission denied, ...).
 * Anything else that is 401, or a 403 about a missing token, ends the session.
 */
const SESSION_ENDED_403 = [
  "no access token cookie provided",
  "not authenticated",
  "no permission token",
  "user id not found in token",
];
const NOT_SESSION_401 = ["incorrect password", "invalid credentials", "invalid email or password"];

function detailOf(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail.toLowerCase();
  if (detail && typeof detail === "object") {
    const msg = (detail as { message?: unknown }).message;
    if (typeof msg === "string") return msg.toLowerCase();
  }
  return "";
}

export function isSessionEnded(status: number | undefined, data: unknown, url?: string): boolean {
  // Login / password endpoints answer 401 for a bad password: not a session end.
  if (url && /\/authRoutes\/(login|loginconsole|change-password|logout)\b/.test(url)) return false;
  const detail = detailOf(data);
  if (status === 401) return !NOT_SESSION_401.some((d) => detail.includes(d));
  if (status === 403) return SESSION_ENDED_403.some((d) => detail === d);
  return false;
}

function onDashboard(): boolean {
  return DASHBOARD_PREFIXES.some((p) => window.location.pathname.startsWith(p));
}

let interceptorId: number | null = null;

function installInterceptor() {
  if (interceptorId !== null) return;
  const check = (status: number | undefined, data: unknown, url?: string) => {
    if (onDashboard() && isSessionEnded(status, data, url)) void logout("expired");
  };
  interceptorId = axios.interceptors.response.use(
    (response) => {
      // fetchWithCookie / apiClient resolve 4xx (custom validateStatus).
      check(response.status, response.data, response.config?.url);
      return response;
    },
    (error) => {
      if (axios.isAxiosError(error)) check(error.response?.status, error.response?.data, error.config?.url);
      return Promise.reject(error);
    },
  );
}

function readLastActivity(): number {
  const v = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
  return Number.isFinite(v) && v > 0 ? v : 0;
}

export default function SessionGuard() {
  // Mounted once in the root layout: re-run when the user moves between the
  // login page and a dashboard (login navigates client-side).
  const pathname = usePathname() ?? "";
  const isDashboard = DASHBOARD_PREFIXES.some((p) => pathname.startsWith(p));

  useEffect(() => {
    installInterceptor();
    if (!isDashboard) {
      // Login page: forget the previous session's activity so a fresh login
      // is not judged idle by an old timestamp.
      localStorage.removeItem(LAST_ACTIVITY_KEY);
      return;
    }

    let lastWrite = 0;
    const markActive = () => {
      const now = Date.now();
      // Throttle localStorage writes to once every 15 s.
      if (now - lastWrite < 15_000) return;
      lastWrite = now;
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    };

    const checkIdle = () => {
      if (!onDashboard()) return;
      const last = readLastActivity();
      if (last && Date.now() - last >= IDLE_TIMEOUT_MS) {
        localStorage.removeItem(LAST_ACTIVITY_KEY);
        void logout("expired");
      }
    };

    // A stale stamp from a previous visit (browser left closed for hours) ends
    // the session right away; otherwise start the clock now.
    checkIdle();
    lastWrite = 0;
    markActive();

    const events: (keyof WindowEventMap)[] = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "wheel"];
    events.forEach((e) => window.addEventListener(e, markActive, { passive: true }));
    const onVisible = () => { if (document.visibilityState === "visible") checkIdle(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(checkIdle, 30_000);

    // Renew the token only for someone who used the app since the last ping.
    let lastPing = 0; // first ping on load renews a near-expiry token
    const ping = () => {
      if (!onDashboard() || document.visibilityState !== "visible") return;
      if (readLastActivity() < lastPing) return;
      lastPing = Date.now();
      // Goes through axios, so a 401 (refresh token gone) logs out via the interceptor.
      axios.get(apiRoutes.KEEPALIVE, { withCredentials: true, validateStatus: () => true }).catch(() => {});
    };
    ping();
    const keepalive = window.setInterval(ping, KEEPALIVE_EVERY_MS);

    return () => {
      events.forEach((e) => window.removeEventListener(e, markActive));
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
      window.clearInterval(keepalive);
    };
  }, [isDashboard]);

  return null;
}
