import { UserRole } from '../types';

export const ROLE_DEFAULT_ROUTES: Record<UserRole, string> = {
  Admin: '/admin/dashboard',
  HR: '/hr/dashboard',
  Manager: '/manager/dashboard',
  TeamLead: '/teamlead/dashboard',
  Employee: '/employee/dashboard',
};

// Centralized Route Access Controls
export const ROUTE_PERMISSIONS: Record<string, UserRole[]> = {
  '/admin': ['Admin'],
  '/hr': ['Admin', 'HR'],
  '/manager': ['Admin', 'Manager'],
  '/teamlead': ['Admin', 'Manager', 'TeamLead'],
  '/employee': ['Admin', 'HR', 'Manager', 'TeamLead', 'Employee'],
};

export function checkRoutePermission(pathname: string, userRole?: UserRole | null): boolean {
  if (!userRole) return false;
  
  for (const [prefix, allowedRoles] of Object.entries(ROUTE_PERMISSIONS)) {
    if (pathname.startsWith(prefix)) {
      return allowedRoles.includes(userRole);
    }
  }
  
  return true;
}

export interface NavItemConfig {
  name: string;
  path: string;
  icon: string;
  allowedRoles: UserRole[];
  section: 'Admin' | 'HR' | 'Manager' | 'TeamLead' | 'Employee';
}

export const NAVIGATION_ITEMS: NavItemConfig[] = [
  // Admin Routes
  { name: 'Dashboard', path: '/admin/dashboard', icon: 'LayoutDashboard', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Users', path: '/admin/users', icon: 'UserCheck', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Roles & Perms', path: '/admin/roles', icon: 'ShieldCheck', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Departments', path: '/admin/departments', icon: 'Building2', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Check-In / Out', path: '/admin/check-in-out', icon: 'Clock', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Corrections', path: '/admin/attendance-corrections', icon: 'ClipboardEdit', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Approvals', path: '/admin/attendance-approvals', icon: 'ShieldCheck', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Attendance Insights', path: '/admin/attendance-insights', icon: 'BarChart3', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Reports', path: '/admin/reports', icon: 'FileSpreadsheet', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Audit Logs', path: '/admin/audit-logs', icon: 'FileText', allowedRoles: ['Admin'], section: 'Admin' },
  { name: 'Settings', path: '/admin/settings', icon: 'Settings', allowedRoles: ['Admin'], section: 'Admin' },

  // HR Routes
  { name: 'HR Dashboard', path: '/hr/dashboard', icon: 'LayoutDashboard', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Employees', path: '/hr/employees', icon: 'Users', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Recruitment', path: '/hr/recruitment', icon: 'UserPlus', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Check-In / Out', path: '/hr/check-in-out', icon: 'Clock', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Attendance', path: '/hr/attendance', icon: 'Clock', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Corrections', path: '/hr/attendance-corrections', icon: 'ClipboardEdit', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Approvals', path: '/hr/attendance-approvals', icon: 'ShieldCheck', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Attendance Insights', path: '/hr/attendance-insights', icon: 'BarChart3', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Leave Mgmt', path: '/hr/leave', icon: 'CalendarDays', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Performance', path: '/hr/performance', icon: 'TrendingUp', allowedRoles: ['Admin', 'HR'], section: 'HR' },
  { name: 'Analytics', path: '/hr/analytics', icon: 'PieChart', allowedRoles: ['Admin', 'HR'], section: 'HR' },

  // Manager Routes
  { name: 'Dept Dashboard', path: '/manager/dashboard', icon: 'LayoutDashboard', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'My Team', path: '/manager/team', icon: 'Users', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'Check-In / Out', path: '/manager/check-in-out', icon: 'Clock', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'Team Attendance', path: '/manager/attendance', icon: 'Clock', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'Corrections', path: '/manager/attendance-corrections', icon: 'ClipboardEdit', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'Approvals', path: '/manager/attendance-approvals', icon: 'ShieldCheck', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'Attendance Insights', path: '/manager/attendance-insights', icon: 'BarChart3', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'Leave Requests', path: '/manager/leave-requests', icon: 'CalendarCheck', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'Team Performance', path: '/manager/performance', icon: 'TrendingUp', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },
  { name: 'Team Analytics', path: '/manager/analytics', icon: 'PieChart', allowedRoles: ['Admin', 'Manager'], section: 'Manager' },

  // Team Lead Routes
  { name: 'Lead Dashboard', path: '/teamlead/dashboard', icon: 'LayoutDashboard', allowedRoles: ['Admin', 'TeamLead'], section: 'TeamLead' },
  { name: 'Team Productivity', path: '/teamlead/productivity', icon: 'TrendingUp', allowedRoles: ['Admin', 'TeamLead'], section: 'TeamLead' },
  { name: 'Check-In / Out', path: '/teamlead/check-in-out', icon: 'Clock', allowedRoles: ['Admin', 'TeamLead'], section: 'TeamLead' },
  { name: 'Team Attendance', path: '/teamlead/attendance', icon: 'CalendarDays', allowedRoles: ['Admin', 'TeamLead'], section: 'TeamLead' },

  // Employee Routes
  { name: 'My Workspace', path: '/employee/dashboard', icon: 'LayoutDashboard', allowedRoles: ['Admin', 'Employee'], section: 'Employee' },
  { name: 'Check-In / Out', path: '/employee/check-in-out', icon: 'Clock', allowedRoles: ['Admin', 'Employee'], section: 'Employee' },
  { name: 'My Attendance', path: '/employee/attendance', icon: 'CalendarDays', allowedRoles: ['Admin', 'Employee'], section: 'Employee' },
  { name: 'Correction Requests', path: '/employee/corrections', icon: 'ClipboardEdit', allowedRoles: ['Admin', 'Employee'], section: 'Employee' },
];
