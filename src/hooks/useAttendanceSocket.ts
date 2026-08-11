import { useEffect, useRef, useState } from 'react';
import { WS_BASE_URL } from '../services/attendanceApi';

export interface LiveStatusEvent {
  userId: string;
  department: string;
  status: 'checked_in' | 'on_break' | 'working' | 'checked_out';
  sessionId: string;
}

export interface NotificationEvent {
  id: string;
  type: string;
  message: string;
  createdAt: string;
}

/**
 * Subscribes to the attendance WebSocket for real-time status changes and
 * notifications. Falls back gracefully (no crash, `connected: false`) if
 * the socket can't be reached -- the rest of the UI still works from
 * polling / manual refresh.
 */
export function useAttendanceSocket(token: string | null) {
  const [connected, setConnected] = useState(false);
  const [lastStatusEvent, setLastStatusEvent] = useState<LiveStatusEvent | null>(null);
  const [notifications, setNotifications] = useState<NotificationEvent[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${WS_BASE_URL}/ws?token=${encodeURIComponent(token)}`);
    } catch {
      return;
    }
    wsRef.current = ws;

    ws.onopen = () => !cancelled && setConnected(true);
    ws.onclose = () => !cancelled && setConnected(false);
    ws.onerror = () => !cancelled && setConnected(false);
    ws.onmessage = (event) => {
      if (cancelled) return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'attendance_status') setLastStatusEvent(msg.payload);
        if (msg.type === 'notification') setNotifications((prev) => [msg.payload, ...prev].slice(0, 20));
      } catch {
        /* ignore malformed frame */
      }
    };

    return () => {
      cancelled = true;
      ws.close();
    };
  }, [token]);

  return { connected, lastStatusEvent, notifications };
}
