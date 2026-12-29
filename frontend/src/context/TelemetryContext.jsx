import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { api, API_ORIGIN } from '../lib/api.js';
import { getStoredToken } from '../services/authService.js';

const TelemetryContext = createContext(null);

export function TelemetryProvider({ children }) {
  const [data, setData] = useState(null);
  const [faults, setFaults] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState('database-05');

  useEffect(() => {
    let active = true;
    const receive = (snapshot) => {
      if (!active) return;
      setData({ ...snapshot, receivedAt: Date.now() });
      setError('');
    };

    api('/dashboard')
      .then((snapshot) => {
        receive(snapshot);
        if (active) setFaults(snapshot.faults);
      })
      .catch((err) => active && setError(err.message));

    const socket = io(API_ORIGIN, {
      auth: { token: getStoredToken() },
      withCredentials: true,
      transports: ['websocket', 'polling']
    });
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (err) => {
      setConnected(false);
      if (/unauthorized/i.test(err.message)) setError('Your session expired. Sign out and sign in again.');
    });
    socket.on('telemetryUpdate', receive);
    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  const act = useCallback(async (path, options) => {
    try {
      return await api(path, options);
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, []);

  const value = useMemo(() => {
    const servers = data?.servers || [];
    return {
      data,
      faults,
      connected,
      error,
      servers,
      selected: servers.find((s) => s.id === selectedId) || servers[0],
      select: setSelectedId,
      breakServer: (id, type) => act(`/servers/${id}/fault`, { method: 'POST', body: { type } }),
      stopFaults: () => act('/faults', { method: 'DELETE' }),
      applyAction: (id, action) => act(`/servers/${id}/actions`, { method: 'POST', body: { action } }),
      setAutopilot: (on) => act('/autopilot', { method: 'POST', body: { on } }),
      setCosts: (costs) => act('/costs', { method: 'PUT', body: costs }),
      acknowledge: (id) => act(`/incidents/${id}/acknowledge`, { method: 'POST' })
    };
  }, [data, faults, connected, error, selectedId, act]);

  return <TelemetryContext.Provider value={value}>{children}</TelemetryContext.Provider>;
}

export const useTelemetry = () => useContext(TelemetryContext);
