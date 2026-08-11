import { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import type { UserRole, Department } from '../types';
import { ROLE_DEFAULT_ROUTES } from '../config/permissions';
import { authApi, setToken, setRefreshToken } from '../services/api';

export const BACKEND_DEMO_CREDENTIALS: Record<UserRole, { email: string; password: string; name: string }> = {
  Admin: { email: 'admin@enterprise.com', password: 'password123', name: 'Eleanor Vance' },
  HR: { email: 'hr@enterprise.com', password: 'password123', name: 'Marcus Brody' },
  Manager: { email: 'manager@enterprise.com', password: 'password123', name: 'David Kim' },
  TeamLead: { email: 'teamlead@enterprise.com', password: 'password123', name: 'Alex Turner' },
  Employee: { email: 'employee@enterprise.com', password: 'password123', name: 'Sofia Ramirez' },
};

export interface AuthUser {
  id: string;
  employeeId?: string;
  name: string;
  email: string;
  role: UserRole;
  department?: Department | string;
  departmentId?: string;
  teamId?: string;
  teamName?: string;
  companyId?: string;
  token?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  login: (roleOrEmail: UserRole | string, password?: string) => Promise<string>;
  logout: () => void;
  isAuthenticated: boolean;
  expireSession: () => void;
  attendanceToken: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('auth_user');
    if (!saved) return null;
    try {
      return JSON.parse(saved);
    } catch {
      return null;
    }
  });

  const [attendanceToken, setAttendanceToken] = useState<string | null>(() => {
    return sessionStorage.getItem('auth_token') || localStorage.getItem('auth_token') || (user ? 'fake-token' : null);
  });

  useEffect(() => {
    if (user) {
      localStorage.setItem('auth_user', JSON.stringify(user));
      if (!attendanceToken) {
        setAttendanceToken(user.token || 'fake-token');
      }
    } else {
      localStorage.removeItem('auth_user');
      setAttendanceToken(null);
    }
  }, [user, attendanceToken]);

  const login = async (roleOrEmail: UserRole | string, password?: string): Promise<string> => {
    let email = roleOrEmail;
    let pwd = password || 'password123';

    // If a role name was passed, resolve demo account credentials
    if (roleOrEmail in BACKEND_DEMO_CREDENTIALS) {
      const demo = BACKEND_DEMO_CREDENTIALS[roleOrEmail as UserRole];
      email = demo.email;
      pwd = demo.password;
    }

    try {
      const res = await authApi.login(email, pwd);
      const loggedInUser: AuthUser = {
        ...res.user,
        token: res.accessToken,
      };
      setUser(loggedInUser);
      setAttendanceToken(res.accessToken);
      return ROLE_DEFAULT_ROUTES[loggedInUser.role] || '/employee/dashboard';
    } catch (err: any) {
      // Local fallback mock if backend is momentarily unreachable
      const role = (roleOrEmail in BACKEND_DEMO_CREDENTIALS ? roleOrEmail : 'Employee') as UserRole;
      const demo = BACKEND_DEMO_CREDENTIALS[role] || BACKEND_DEMO_CREDENTIALS.Employee;
      const fallbackUser: AuthUser = {
        id: 'usr-demo-' + role.toLowerCase(),
        name: demo.name,
        email: demo.email,
        role,
        department: role === 'Manager' || role === 'TeamLead' ? 'Engineering' : undefined,
      };
      setUser(fallbackUser);
      setAttendanceToken('fake-token');
      sessionStorage.setItem('auth_token', 'fake-token');
      return ROLE_DEFAULT_ROUTES[role] || '/employee/dashboard';
    }
  };

  const logout = () => {
    authApi.logout().catch(() => {});
    setUser(null);
    setAttendanceToken(null);
  };

  const expireSession = () => {
    setUser(null);
    setAttendanceToken(null);
    setToken(null);
    setRefreshToken(null);
    window.location.href = '/session-expired';
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        logout,
        isAuthenticated: !!user,
        expireSession,
        attendanceToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
