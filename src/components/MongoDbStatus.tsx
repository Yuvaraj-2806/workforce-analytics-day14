import { useState, useEffect } from 'react';
import { Database, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { checkDatabaseConnection, type DatabaseStatusResponse } from '../db';

export default function MongoDbStatus() {
  const [health, setHealth] = useState<DatabaseStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await checkDatabaseConnection();
      setHealth(data);
    } catch (err: any) {
      setError(err.message || 'Unable to reach backend health service');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  const isConnected = health?.database?.connected ?? false;
  const dbName = health?.database?.name || 'enterprise_workforce';
  const dbHost = health?.database?.host || 'MongoDB Atlas';
  const empCount = health?.database?.metrics?.employeeCount;
  const colCount = health?.database?.metrics?.collectionsCount;

  return (
    <div style={{
      padding: '1rem 1.25rem',
      background: isConnected 
        ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(99, 102, 241, 0.08))'
        : 'linear-gradient(135deg, rgba(239, 68, 68, 0.08), rgba(245, 158, 11, 0.08))',
      border: `1px solid ${isConnected ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)'}`,
      borderRadius: '14px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: '12px',
      marginBottom: '1rem',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{
          background: isConnected ? '#10b981' : '#ef4444',
          color: 'white',
          padding: '10px',
          borderRadius: '10px',
          display: 'flex',
          boxShadow: `0 4px 12px ${isConnected ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
        }}>
          <Database size={22} />
        </div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontWeight: 800, fontSize: '0.95rem' }}>
              {isConnected ? 'MongoDB Atlas Connected' : 'Database Disconnected'}
            </span>
            <span style={{
              background: isConnected ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              color: isConnected ? '#10b981' : '#ef4444',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '0.72rem',
              fontWeight: 700,
              textTransform: 'uppercase',
            }}>
              {loading ? 'CHECKING...' : isConnected ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '2px' }}>
            Database: <strong>{dbName}</strong> • Cluster Host: <strong>{dbHost}</strong>
            {empCount !== undefined && empCount > 0 && (
              <> • Live Records: <strong>{empCount} Employees</strong></>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.8rem' }}>
        {colCount !== undefined && colCount > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#10b981', fontWeight: 600 }}>
            <CheckCircle2 size={16} /> {colCount} Collections Verified
          </div>
        )}
        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#ef4444', fontWeight: 600 }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}
        <button
          onClick={fetchHealth}
          disabled={loading}
          aria-label="Refresh database health"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '0.75rem',
            padding: '4px 8px',
          }}
        >
          <RefreshCw size={13} className={loading ? 'spin' : ''} /> Check
        </button>
      </div>
    </div>
  );
}
