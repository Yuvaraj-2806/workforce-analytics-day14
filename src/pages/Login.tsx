import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth, BACKEND_DEMO_CREDENTIALS } from "../contexts/AuthContext";
import { UserRole } from "../types";
import styles from "../styles/pages.module.css";
import Logo from "../assets/logo.png";
import { Eye, EyeOff, ShieldCheck, Users, Briefcase, Award, UserCheck, LogIn } from "lucide-react";

export default function Login() {
  const [selectedRole, setSelectedRole] = useState<UserRole | null>('Admin');
  const [email, setEmail] = useState("admin@enterprise.com");
  const [password, setPassword] = useState("password123");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleRoleSelect = (role: UserRole) => {
    setSelectedRole(role);
    const creds = BACKEND_DEMO_CREDENTIALS[role];
    if (creds) {
      setEmail(creds.email);
      setPassword(creds.password);
    }
    setErrorMessage("");
  };

  const handleOneClickLogin = async (role: UserRole) => {
    setLoading(true);
    setErrorMessage("");
    try {
      const defaultRoute = await login(role);
      const target = (location.state?.from && location.state.from.pathname !== '/')
        ? location.state.from.pathname
        : defaultRoute;
      navigate(target, { replace: true });
    } catch (err: any) {
      setErrorMessage(err.message || 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setErrorMessage("Please enter both email and password.");
      return;
    }

    setLoading(true);
    setErrorMessage("");
    try {
      const defaultRoute = await login(email, password);
      const target = (location.state?.from && location.state.from.pathname !== '/')
        ? location.state.from.pathname
        : defaultRoute;
      navigate(target, { replace: true });
    } catch (err: any) {
      setErrorMessage(err.message || 'Invalid credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.loginPage}>
      {/* Decorative Background Elements */}
      <div className={styles.shapeOne}></div>
      <div className={styles.shapeTwo}></div>
      <div className={styles.shapeThree}></div>
      <div className={styles.circleOne}></div>
      <div className={styles.circleTwo}></div>

      {/* LEFT BRAND SECTION */}
      <div className={styles.leftSection}>
        <img src={Logo} alt="Stackly" className={styles.logo} />
        <h2 className={styles.welcomeTitle}>Enterprise Workforce</h2>
        <div className={styles.line}></div>
        <p className={styles.description}>
          Next-generation Workforce Analytics & Smart Attendance platform powered by MongoDB, real-time geofencing, IndexedDB offline sync, and role-based operational intelligence.
        </p>
      </div>

      {/* RIGHT LOGIN CARD */}
      <div className={styles.rightSection}>
        <div className={styles.loginCard} style={{ maxWidth: '460px' }}>
          <h2 className={styles.cardTitle}>Sign In</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '14px' }}>
            Choose a demo account or sign in with your enterprise credentials:
          </p>

          {/* 5-Role Selection Grid */}
          <div style={{ marginBottom: '16px', background: 'rgba(99, 102, 241, 0.08)', padding: '12px', borderRadius: '14px', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'white', marginBottom: '8px' }}>
              Quick Role Switch:
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px' }}>
              {[
                { role: 'Admin' as UserRole, label: 'Admin', icon: ShieldCheck, color: '#f87171' },
                { role: 'HR' as UserRole, label: 'HR', icon: Users, color: '#34d399' },
                { role: 'Manager' as UserRole, label: 'Manager', icon: Briefcase, color: '#60a5fa' },
                { role: 'TeamLead' as UserRole, label: 'Lead', icon: Award, color: '#fbbf24' },
                { role: 'Employee' as UserRole, label: 'Employee', icon: UserCheck, color: '#a78bfa' },
              ].map(({ role, label, icon: Icon, color }) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleRoleSelect(role)}
                  style={{
                    background: selectedRole === role ? 'rgba(99, 102, 241, 0.35)' : 'rgba(30, 41, 59, 0.4)',
                    color: 'white',
                    border: selectedRole === role ? `2px solid ${color}` : '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '10px',
                    padding: '8px 2px',
                    fontSize: '0.72rem',
                    fontWeight: selectedRole === role ? 800 : 500,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Icon size={16} color={color} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {errorMessage && (
            <div style={{
              padding: '10px 14px',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid #ef4444',
              color: '#f87171',
              fontSize: '0.85rem',
              fontWeight: 600,
              marginBottom: '14px',
            }}>
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Email / Account</label>
              <div className={styles.inputWrapper}>
                <input
                  type="text"
                  placeholder="name@enterprise.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={styles.formInput}
                  required
                />
              </div>
            </div>

            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Password</label>
              <div className={styles.inputWrapper}>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={styles.formInput}
                  required
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password view"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className={styles.loginButton}
              disabled={loading}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <LogIn size={18} />
              {loading ? 'Authenticating with MongoDB...' : `Sign In as ${selectedRole || 'User'}`}
            </button>
          </form>

          <div style={{ marginTop: '14px', textAlign: 'center' }}>
            <button
              type="button"
              onClick={() => handleOneClickLogin(selectedRole || 'Admin')}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#818cf8',
                fontSize: '0.82rem',
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
            >
              1-Click Demo Login as {selectedRole || 'Admin'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
