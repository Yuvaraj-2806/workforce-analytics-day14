import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, UserCheck, ShieldCheck, Building2, FileSpreadsheet, FileText, 
  Settings, Users, UserPlus, Clock, CalendarDays, TrendingUp, PieChart, 
  CalendarCheck, BarChart3, LogOut, Menu, FolderKanban, ShieldAlert, ClipboardEdit, Award
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { NAVIGATION_ITEMS, NavItemConfig } from '../../config/permissions';
import styles from '../../styles/layout.module.css';
import { clsx } from 'clsx';
import React from 'react';

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

const ICON_MAP: Record<string, React.ElementType> = {
  LayoutDashboard,
  UserCheck,
  ShieldCheck,
  Building2,
  FileSpreadsheet,
  FileText,
  Settings,
  Users,
  UserPlus,
  Clock,
  CalendarDays,
  TrendingUp,
  PieChart,
  CalendarCheck,
  BarChart3,
  FolderKanban,
  ShieldAlert,
  ClipboardEdit,
  Award,
};

export default function Sidebar({ isOpenMobile, onCloseMobile }: SidebarProps) {
  const { logout, user } = useAuth();
  const { addAuditLog } = usePlatform();

  const userRole = user?.role || 'Admin';
  
  // Filter navigation items permitted for active user role
  const permittedItems = NAVIGATION_ITEMS.filter(item => item.allowedRoles.includes(userRole));

  // Strictly display items for active role module
  const groupedNav: Record<string, NavItemConfig[]> = {
    Admin: userRole === 'Admin' ? permittedItems.filter(i => i.section === 'Admin') : [],
    HR: userRole === 'HR' ? permittedItems.filter(i => i.section === 'HR') : [],
    Manager: userRole === 'Manager' ? permittedItems.filter(i => i.section === 'Manager') : [],
    TeamLead: userRole === 'TeamLead' ? permittedItems.filter(i => i.section === 'TeamLead') : [],
    Employee: userRole === 'Employee' ? permittedItems.filter(i => i.section === 'Employee') : [],
  };

  const initials = (user?.name ?? 'U')
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const roleColor = {
    Admin: '#ef4444',
    HR: '#10b981',
    Manager: '#3b82f6',
    TeamLead: '#f59e0b',
    Employee: '#8b5cf6',
  }[userRole] || '#6366f1';

  return (
    <aside className={clsx(styles.sidebar, isOpenMobile && styles.sidebarOpen)}>
      <div
        className={styles.sidebarHeader}
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div className={styles.brandMark} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            background: roleColor,
            color: '#ffffff',
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: `0 4px 14px -3px ${roleColor}66`,
            flexShrink: 0
          }}>
            {userRole === 'Admin' ? <ShieldCheck size={22} /> :
             userRole === 'HR' ? <Users size={22} /> :
             userRole === 'TeamLead' ? <Award size={22} /> :
             userRole === 'Employee' ? <Clock size={22} /> : <FolderKanban size={22} />}
          </div>
          <div>
            <div className={styles.sidebarTitle} style={{ fontWeight: 800, fontSize: '1.15rem', letterSpacing: '-0.02em', color: 'var(--text-primary)', lineHeight: 1.1 }}>Workforce</div>
            <div style={{ marginTop: '3px' }}>
              <span style={{ 
                display: 'inline-flex', 
                alignItems: 'center', 
                padding: '2px 7px', 
                borderRadius: '10px', 
                fontSize: '0.65rem', 
                fontWeight: 800, 
                letterSpacing: '0.04em',
                background: `${roleColor}22`,
                color: roleColor,
                border: `1px solid ${roleColor}44`,
                textTransform: 'uppercase',
              }}>
                {userRole} PORTAL
              </span>
            </div>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className={styles.iconButton}
          aria-label="Close mobile menu"
          style={{ display: window.innerWidth <= 768 ? "flex" : "none" }}
        >
          <Menu size={20} />
        </button>
      </div>

      <nav className={styles.sidebarNav} aria-label="Main Navigation">
        {(['Admin', 'HR', 'Manager', 'TeamLead', 'Employee'] as const).map(sectionKey => {
          const items = groupedNav[sectionKey];
          if (!items || items.length === 0) return null;

          return (
            <div key={sectionKey} style={{ marginBottom: '1.25rem' }}>
              <div className={styles.navSectionLabel} style={{ textTransform: 'uppercase', fontSize: '0.7rem', letterSpacing: '0.08em', opacity: 0.6, marginBottom: '0.4rem', paddingLeft: '0.75rem' }}>
                {sectionKey} Module
              </div>
              {items.map((item) => {
                const IconComponent = ICON_MAP[item.icon] || LayoutDashboard;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => {
                      if (window.innerWidth <= 768) onCloseMobile();
                    }}
                    className={({ isActive }) =>
                      clsx(styles.navItem, isActive && styles.active)
                    }
                  >
                    <IconComponent size={19} />
                    <span className={styles.navLabel}>{item.name}</span>
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className={styles.sidebarFooter}>
        <div className={styles.userCard}>
          <div className={styles.userAvatar} style={{ background: roleColor, color: '#ffffff', fontWeight: 700 }}>
            {initials}
          </div>
          <div className={styles.userMeta}>
            <div className={styles.userName} style={{ fontWeight: 600 }}>{user?.name ?? "User"}</div>
            <div className={styles.userRole} style={{ fontSize: '0.75rem', opacity: 0.8, textTransform: 'capitalize' }}>
              {user?.role} {user?.department ? `• ${user.department}` : ''}
            </div>
          </div>
        </div>
        <button
          onClick={() => {
            addAuditLog("User Authentication Logout", "Session Terminated", "Success", user?.name ?? "User", user?.role ?? "System");
            logout();
          }}
          className={styles.logoutBtn}
          title="Sign out of HCM Platform"
        >
          <span className={styles.logoutIcon}>
            <LogOut size={18} />
          </span>
          <span className={styles.logoutText}>Logout</span>
          <span className={styles.logoutArrow}>→</span>
        </button>
      </div>
    </aside>
  );
}
