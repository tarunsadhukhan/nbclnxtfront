'use client'
export interface User {
    id: string
    email: string
    name?: string
    role?: string
  }
  
  export interface Company {
    id: string
    name: string
    code: string
  }
  
  export function setUser(user: User) {
    if (typeof window === 'undefined') return
    localStorage.setItem('user', JSON.stringify(user))
  }
  
  export function getUser(): User | null {
    if (typeof window === 'undefined') return null
    try {
      const userStr = localStorage.getItem('user')
      if (!userStr) return null
      return JSON.parse(userStr)
    } catch (error) {
      console.error('Error parsing user data:', error)
      return null
    }
  }
  

  // should this get company or organisation ? if we want to get org, then we already have the subdomain so is it needed?
  export function setCompany(company: Company) {
    if (typeof window === 'undefined') return
    localStorage.setItem('selectedCompany', JSON.stringify(company))
  }
  
  export function getCompany(): Company | null {
    if (typeof window === 'undefined') return null
    try {
      const companyStr = localStorage.getItem('selectedCompany')
      if (!companyStr) return null
      return JSON.parse(companyStr)
    } catch (error) {
      console.error('Error parsing company data:', error)
      return null
    }
  }
  
  // export function isAuthenticated(): boolean {
  //   if (typeof window === 'undefined') return false
  //   const user = getUser()
  //   return user !== null
  // }
  
  let loggingOut = false

  /**
   * End the session and go to the login page (`/`).
   *
   * access_token / portal_permission_token are httpOnly, so JavaScript cannot
   * delete them; the backend /authRoutes/logout endpoint clears them. Without
   * that call the expired cookie stays and the next request silently refreshes
   * the session, so "logout" would not really log out.
   *
   * @param reason "expired" shows the session-expired notice on the login page.
   */
  export async function logout(reason?: 'expired' | unknown) {
    if (typeof window === 'undefined' || loggingOut) return
    loggingOut = true
    try {
      // Dynamic import keeps auth.ts free of an import cycle with api.ts.
      const { apiRoutes } = await import('./api')
      await Promise.race([
        fetch(apiRoutes.LOGOUT, { method: 'POST', credentials: 'include', keepalive: true }),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ])
    } catch {
      // Network down: still clear local state and leave the app.
    }
    localStorage.removeItem('user')
    localStorage.removeItem('user_id')
    localStorage.removeItem('subdomain')
    localStorage.removeItem('selectedCompany')
    localStorage.removeItem('sidebar_selectedCompany')
    localStorage.removeItem('sidebar_companies')
    localStorage.removeItem('last_activity_at')
    // Non-httpOnly copies, if any
    document.cookie = 'access_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;'
    document.cookie = 'portal_permission_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;'
    window.location.href = reason === 'expired' ? '/?expired=1' : '/'
  }

  /**
   * Handle API auth errors (401/403) by logging out and redirecting.
   * Returns true if the error was an auth error and handled, false otherwise.
   * @param status - HTTP status code from API response
   */
  export function handleAuthError(status: number): boolean {
    if (status === 401 || status === 403) {
      logout()
      return true
    }
    return false
  }

  export function urlcheck() {
    let compshow = 1;
    let currentHost = "";
  
    if (typeof window !== 'undefined') {
      currentHost = window.location.host; // Get current domain on client side
      console.log("Detected Host:", currentHost, window.location.href);
      
      if (currentHost === "admin.vowerp.co.in" || currentHost === "localhost:3001") {
        compshow = 1;
      } else {
        compshow = 2;
      }
    }
  
    return { compshow, currentHost };
  }

// if for testing should we remove this now ?
  export function urlfixed() {
    const subdomain = "vowsls3.vowerp.co.in"; 
   
    return { subdomain}
  }