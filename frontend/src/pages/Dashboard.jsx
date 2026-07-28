import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import * as authService from '../services/authService.js';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useAuth } from '../hooks/useAuth';

const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || 'http://localhost:5001';
const API_URL = `${API_ORIGIN}/api`;

function statusClass(value = '') {
  return value.toLowerCase().replace(/\s+/g, '-');
}

function makeHistoryData(server) {
  if (!server?.history?.cpu) return [];

  return server.history.cpu.map((cpuValue, index) => ({
    name: `${index + 1}`,
    cpu: cpuValue,
    ram: server.history.ram?.[index] ?? 0,
    disk: server.history.disk?.[index] ?? 0,
    temperature: server.history.temperature?.[index] ?? 0,
    errorRate: server.history.errorRate?.[index] ?? 0,
    network: server.history.network?.[index] ?? 0
  }));
}

function escapePdfText(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function buildServerPdfReport({ server, summary, fleetAnalytics, alerts, reports, intelligence }) {
  const lines = [];
  const pageHeight = 792;
  const left = 44;
  let y = 744;

  const text = (x, size, value, options = {}) => {
    const font = options.bold ? 'F2' : 'F1';
    lines.push(`BT /${font} ${size} Tf ${x} ${y} Td (${escapePdfText(value)}) Tj ET`);
    y -= options.gap ?? size + 8;
  };
  const rule = () => {
    lines.push(`0.82 0.87 0.94 RG ${left} ${y} m 568 ${y} l S`);
    y -= 18;
  };
  const bar = (label, value, color = '0.15 0.39 0.92') => {
    const width = Math.max(8, Math.min(260, Number(value || 0) * 2.6));
    text(left, 10, `${label}: ${value}%`, { gap: 4 });
    lines.push(`0.90 0.93 0.97 rg ${left} ${y - 8} 260 8 re f`);
    lines.push(`${color} rg ${left} ${y - 8} ${width} 8 re f`);
    y -= 22;
  };
  const pair = (label, value) => text(left, 10, `${label}: ${value}`, { gap: 15 });

  lines.push('0.05 0.09 0.17 rg 0 0 612 792 re f');
  lines.push('0.95 0.97 1 rg 28 28 556 736 re f');
  lines.push('0.10 0.22 0.47 rg 28 700 556 64 re f');
  y = 726;
  text(left, 20, 'Sentinel AI Server Reliability Report', { bold: true, gap: 20 });
  text(left, 11, `Generated: ${new Date().toLocaleString()}`, { gap: 34 });

  text(left, 16, server?.name || 'Selected server', { bold: true, gap: 18 });
  pair('Status', server?.status || 'Unknown');
  pair('Failure risk', `${server?.probability ?? '-'}%`);
  pair('Health score', `${server?.healthScore ?? '-'}%`);
  pair('Owner', server?.owner || 'Operator');
  pair('Environment', server?.environment || 'production');
  rule();

  text(left, 14, 'Telemetry Graphs', { bold: true, gap: 18 });
  bar('CPU', server?.cpu || 0, '0.15 0.39 0.92');
  bar('RAM', server?.ram || 0, '0.05 0.46 0.42');
  bar('Disk', server?.disk || 0, '0.92 0.30 0.09');
  bar('Risk', server?.probability || 0, '0.80 0.09 0.09');
  bar('Health', server?.healthScore || 0, '0.06 0.58 0.32');
  rule();

  text(left, 14, 'Python ML Decision Path', { bold: true, gap: 18 });
  pair('Input vector', `${server?.cpu ?? 0}% CPU / ${server?.ram ?? 0}% RAM / ${server?.disk ?? 0}% disk / ${server?.temperature ?? 0} C`);
  pair('Root cause', server?.rootCause || intelligence?.leadingFactor || 'Telemetry drift');
  pair('Confidence', server?.predictedConfidence || 'Pending');
  pair('ETA before failure', server?.estimatedDowntime || 'Pending');
  pair('Recommendation', server?.recommendation || 'Continue monitoring');
  pair('Anomaly score', `${intelligence?.anomalyScore ?? '-'}%`);
  rule();

  text(left, 14, 'Fleet Summary', { bold: true, gap: 18 });
  pair('Healthy / warning / critical', `${summary?.healthy ?? 0} / ${summary?.warning ?? 0} / ${summary?.critical ?? 0}`);
  pair('Average CPU / RAM / latency', `${fleetAnalytics.averageCpu}% / ${fleetAnalytics.averageRam}% / ${fleetAnalytics.averageLatency}ms`);
  pair('Highest risk asset', fleetAnalytics.highestRisk?.name || 'None');
  pair('Active alerts', alerts.length);
  pair('Emergency reports', reports.length);

  const stream = lines.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [servers, setServers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [reports, setReports] = useState([]);
  const [selectedServer, setSelectedServer] = useState('');
  const [serverSearch, setServerSearch] = useState('');
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [error, setError] = useState('');
  const [scenario, setScenario] = useState({
    cpuBoost: 8,
    ramBoost: 6,
    errorBoost: 0.25
  });

  useEffect(() => {
    let ignore = false;

    async function loadDashboard() {
      try {
        const response = await fetch(`${API_URL}/dashboard`, {
          credentials: 'include',
          headers: authService.getAuthHeaders()
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Unable to load dashboard');
        }

        if (!ignore) {
          setServers(data.servers || []);
          setSummary(data.summary || null);
          setAlerts(data.alerts || []);
          setReports(data.reports || []);
          setSelectedServer((current) => current || data.servers?.[0]?.id || '');
          setError('');
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Unable to load dashboard');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    const socket = io(API_ORIGIN, {
      auth: { token: authService.getStoredToken() },
      withCredentials: true,
      transports: ['websocket', 'polling']
    });

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      if (err.message?.toLowerCase().includes('unauthorized')) {
        setError('Your secure live telemetry session expired. Sign out and sign in again.');
      }
    });
    socket.on('telemetryUpdate', (data) => {
      setServers(data.servers || []);
      setSummary(data.summary || null);
      setAlerts(data.alerts || []);
      setReports(data.reports || []);
      setSelectedServer((current) => current || data.servers?.[0]?.id || '');
      setLoading(false);
      setError('');
    });

    return () => {
      ignore = true;
      socket.disconnect();
    };
  }, []);

  const activeServer = useMemo(
    () => servers.find((server) => server.id === selectedServer) || servers[0],
    [servers, selectedServer]
  );

  const historyData = useMemo(() => makeHistoryData(activeServer), [activeServer]);

  const filteredServers = useMemo(() => {
    const query = serverSearch.trim().toLowerCase();
    if (!query) return servers;

    return servers.filter((server) =>
      [server.name, server.role, server.owner, server.environment, server.status]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [servers, serverSearch]);

  const fleetAnalytics = useMemo(() => {
    if (!servers.length) {
      return {
        averageCpu: 0,
        averageRam: 0,
        averageLatency: 0,
        highestRisk: null,
        hottestServer: null,
        automationQueue: []
      };
    }

    const average = (key) => Math.round(servers.reduce((sum, server) => sum + Number(server[key] || 0), 0) / servers.length);
    const highestRisk = [...servers].sort((a, b) => b.probability - a.probability)[0];
    const hottestServer = [...servers].sort((a, b) => b.temperature - a.temperature)[0];
    const busiestServer = [...servers].sort((a, b) => b.cpu - a.cpu)[0];
    const automationQueue = [
      {
        title: 'Scale compute pool',
        detail: `${busiestServer.name} is running at ${busiestServer.cpu}% CPU.`,
        level: busiestServer.cpu > 75 ? 'urgent' : 'watch'
      },
      {
        title: 'Clear disk pressure',
        detail: `${highestRisk.name} has ${highestRisk.disk}% disk usage.`,
        level: highestRisk.disk > 85 ? 'critical' : 'watch'
      },
      {
        title: 'Thermal inspection',
        detail: `${hottestServer.name} is at ${hottestServer.temperature} C.`,
        level: hottestServer.temperature > 72 ? 'urgent' : 'healthy'
      }
    ];

    return {
      averageCpu: average('cpu'),
      averageRam: average('ram'),
      averageLatency: average('latency'),
      highestRisk,
      hottestServer,
      automationQueue
    };
  }, [servers]);

  const activeThreat = useMemo(() => {
    if (!activeServer) return 0;
    return Math.round(
      Math.min(100, (Number(activeServer.cpu || 0) * 0.24 + Number(activeServer.ram || 0) * 0.18 + Number(activeServer.disk || 0) * 0.2 + Number(activeServer.temperature || 0) * 0.14 + Number(activeServer.probability || 0) * 0.24) / 2.2)
    );
  }, [activeServer]);

  const commandFeed = useMemo(
    () => [
      { label: 'Adaptive shield deployed', time: '00:02', level: 'active' },
      { label: 'Model drift detected', time: '00:08', level: 'warning' },
      { label: 'Fleet sync completed', time: '00:12', level: 'calm' },
      { label: 'Threat vector locked', time: '00:19', level: 'alert' }
    ],
    []
  );

  const threatPulseData = useMemo(
    () => (
      activeServer
        ? [
            { name: 'T-4', value: Math.max(10, activeServer.cpu - 8) },
            { name: 'T-3', value: Math.max(12, activeServer.ram - 6) },
            { name: 'T-2', value: Math.max(15, activeServer.disk - 10) },
            { name: 'T-1', value: activeServer.temperature },
            { name: 'Now', value: activeThreat }
          ]
        : []
    ),
    [activeServer, activeThreat]
  );

  const fleetChartData = useMemo(
    () =>
      servers.map((server) => ({
        name: server.name.replace(' Server ', ' ').replace(' Cluster ', ' '),
        cpu: server.cpu,
        ram: server.ram,
        disk: server.disk,
        risk: server.probability,
        health: server.healthScore
      })),
    [servers]
  );

  const projectedMetrics = useMemo(() => {
    if (!activeServer) return null;

    return {
      cpu: Math.min(100, Number(activeServer.cpu || 0) + Number(scenario.cpuBoost)),
      ram: Math.min(100, Number(activeServer.ram || 0) + Number(scenario.ramBoost)),
      disk: Number(activeServer.disk || 0),
      temperature: Math.min(104, Number(activeServer.temperature || 0) + Number(scenario.cpuBoost) * 0.18),
      errorRate: Number((Number(activeServer.errorRate || 0) + Number(scenario.errorBoost)).toFixed(2))
    };
  }, [activeServer, scenario]);

  const handlePredict = async () => {
    if (!projectedMetrics) return;
    setPrediction({ loading: true });

    try {
      const response = await fetch(`${API_URL}/predict`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authService.getAuthHeaders() },
        body: JSON.stringify(projectedMetrics)
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Prediction failed');
      }

      setPrediction(data);
    } catch (err) {
      setPrediction({ error: err.message || 'Prediction failed' });
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleDownloadReport = () => {
    if (!activeServer) return;

    const report = buildServerPdfReport({
      server: activeServer,
      summary,
      fleetAnalytics,
      alerts,
      reports,
      intelligence: serverIntelligence
    });
    const url = URL.createObjectURL(report);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeServer.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-server-report.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const mlFactors = useMemo(() => {
    const factors = activeServer?.explanation || [];
    return [...factors].sort((a, b) => Number(b.weight || 0) - Number(a.weight || 0)).slice(0, 3);
  }, [activeServer]);

  const serverIntelligence = useMemo(() => {
    if (!activeServer) return null;

    const risk = Number(activeServer.probability || 0);
    const anomalyScore = Math.min(
      100,
      Math.round(
        Number(activeServer.cpu || 0) * 0.25 +
        Number(activeServer.ram || 0) * 0.18 +
        Number(activeServer.disk || 0) * 0.22 +
        Number(activeServer.temperature || 0) * 0.18 +
        Number(activeServer.errorRate || 0) * 8
      )
    );
    const leadingFactor = mlFactors[0]?.label || activeServer.rootCause || 'Telemetry drift';
    const maintenanceWindow = risk > 90 ? 'Immediate action' : risk > 70 ? 'Next 30 minutes' : 'Next maintenance window';
    const blastRadius = activeServer.role === 'Database' ? 'Data layer impact' : activeServer.role === 'API' ? 'Customer traffic impact' : 'Service reliability impact';

    return {
      anomalyScore,
      leadingFactor,
      maintenanceWindow,
      blastRadius,
      operatorMove: activeServer.recommendation || 'Keep monitoring live telemetry'
    };
  }, [activeServer, mlFactors]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Sentinel AI Command Center</p>
          <h1>Predictive reliability intelligence</h1>
          <p className="hero-copy">Securely monitor service health, forecast failure risk, and turn Python ML signals into operator action.</p>
        </div>
        <div className="topbar-actions">
          <div className={`connection ${socketConnected ? 'online' : ''}`}>
            <span />
            {socketConnected ? 'Live' : 'Offline'}
          </div>
          <button type="button" className="report-button" onClick={handleDownloadReport} disabled={!activeServer}>
            Download PDF report
          </button>
          <button type="button" className="logout-button" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <section className="command-center-grid">
        <article className="surface command-summary">
          <div className="section-title">
            <div>
              <p className="eyebrow">Command center</p>
              <h2>Threat pulse & AI dispatch</h2>
            </div>
            <span className={`pill ${activeThreat > 75 ? 'critical' : activeThreat > 50 ? 'warning' : 'healthy'}`}>
              {activeThreat}% pulse
            </span>
          </div>
          <div className="command-grid">
            <div className="pulse-widget">
              <div className="pulse-score">{activeThreat}%</div>
              <p className="muted">Active threat heat mapped from live telemetry.</p>
              <div className="metric-strip">
                <div>
                  <span>CPU load</span>
                  <strong>{activeServer?.cpu ?? '--'}%</strong>
                </div>
                <div>
                  <span>RAM load</span>
                  <strong>{activeServer?.ram ?? '--'}%</strong>
                </div>
                <div>
                  <span>Network strain</span>
                  <strong>{activeServer?.latency ?? '--'}ms</strong>
                </div>
              </div>
            </div>
            <div className="pulse-chart">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={threatPulseData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} width={28} />
                  <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.16)', borderRadius: 12, color: '#f8fafc' }} itemStyle={{ color: '#f8fafc' }} labelStyle={{ color: '#94a3b8' }} />
                  <Line type="monotone" dataKey="value" stroke="#8b5cf6" strokeWidth={3} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="command-feed">
            {commandFeed.map((item) => (
              <div key={item.time} className={`command-event ${item.level}`}>
                <span>{item.time}</span>
                <div>
                  <strong>{item.label}</strong>
                  <p className="muted">{item.level === 'alert' ? 'Immediate attention required' : item.level === 'warning' ? 'Monitoring intensively' : item.level === 'calm' ? 'Stable flow' : 'Active deployment'}</p>
                </div>
              </div>
            ))}
          </div>
        </article>
        <article className="surface command-insight">
          <div className="section-title">
            <div>
              <p className="eyebrow">Insight deck</p>
              <h2>AI threat intelligence</h2>
            </div>
            <span className="pill healthy">Fleet status</span>
          </div>
          <div className="insight-grid compact">
            <div className="mini-feature">
              <span>Top risk</span>
              <strong>{fleetAnalytics.highestRisk?.name || 'Awaiting signal'}</strong>
              <p>{fleetAnalytics.highestRisk ? `${fleetAnalytics.highestRisk.probability}% risk` : 'Live telemetry pending.'}</p>
            </div>
            <div className="mini-feature">
              <span>Thermal high</span>
              <strong>{fleetAnalytics.hottestServer?.temperature ?? '--'}°C</strong>
              <p>{fleetAnalytics.hottestServer?.name || 'Awaiting signal'}</p>
            </div>
          </div>
          <div className="forecast-panel">
            <p className="muted">Projected threat impact from active model drift and compute load.</p>
            <div className="forecast-bars">
              <div>
                <span>Threat pulse</span>
                <strong>{activeThreat}%</strong>
              </div>
              <div>
                <span>Fleet health</span>
                <strong>{activeServer?.healthScore ?? '--'}%</strong>
              </div>
            </div>
          </div>
        </article>
      </section>

      <section className="overview-grid">
        <article className="metric-card healthy">
          <span>Healthy</span>
          <strong>{summary?.healthy ?? '-'}</strong>
        </article>
        <article className="metric-card warning">
          <span>Warning</span>
          <strong>{summary?.warning ?? '-'}</strong>
        </article>
        <article className="metric-card critical">
          <span>Critical</span>
          <strong>{summary?.critical ?? '-'}</strong>
        </article>
        <article className="metric-card">
          <span>Average health</span>
          <strong>{summary?.averageHealth ? `${summary.averageHealth}%` : '-'}</strong>
        </article>
        <article className="metric-card">
          <span>Avg CPU</span>
          <strong>{fleetAnalytics.averageCpu}%</strong>
        </article>
        <article className="metric-card">
          <span>Avg RAM</span>
          <strong>{fleetAnalytics.averageRam}%</strong>
        </article>
        <article className="metric-card">
          <span>Latency</span>
          <strong>{fleetAnalytics.averageLatency}ms</strong>
        </article>
        <article className="metric-card critical">
          <span>Highest risk</span>
          <strong>{fleetAnalytics.highestRisk?.probability ?? '-'}%</strong>
        </article>
      </section>

      {error ? <div className="error-banner">{error}</div> : null}

      <section className="insight-grid">
        <article className="surface insight-card">
          <span>Risk leader</span>
          <strong>{fleetAnalytics.highestRisk?.name || 'Waiting for telemetry'}</strong>
          <p>{fleetAnalytics.highestRisk ? `${fleetAnalytics.highestRisk.recommendation} Risk is ${fleetAnalytics.highestRisk.probability}%.` : 'Live risk ranking appears after telemetry loads.'}</p>
        </article>
        <article className="surface insight-card">
          <span>Hottest node</span>
          <strong>{fleetAnalytics.hottestServer?.name || 'Waiting for telemetry'}</strong>
          <p>{fleetAnalytics.hottestServer ? `${fleetAnalytics.hottestServer.temperature} C with ${fleetAnalytics.hottestServer.cpu}% CPU load.` : 'Thermal monitoring appears after telemetry loads.'}</p>
        </article>
        <article className="surface insight-card">
          <span>Operator</span>
          <strong>{user?.name || 'Signed in'}</strong>
          <p>{user?.provider ? `Authenticated with ${user.provider}.` : 'Google and GitHub sign-in are available on the entry page.'}</p>
        </article>
        <article className="surface insight-card ml-card">
          <span>Python ML factors</span>
          <strong>{mlFactors[0]?.label || 'Awaiting model signal'}</strong>
          <p>{mlFactors[0] ? `${mlFactors[0].label} is currently the strongest contributor at ${mlFactors[0].value}.` : 'Model factors appear after telemetry loads.'}</p>
          <div className="ml-factor-list">
            {mlFactors.map((factor) => (
              <div key={factor.label}>
                <span>{factor.label}</span>
                <strong>{factor.value}</strong>
              </div>
            ))}
          </div>
        </article>
        <article className="surface insight-card ml-card">
          <span>Server intelligence</span>
          <strong>{serverIntelligence ? `${serverIntelligence.anomalyScore}% anomaly score` : 'Loading signal'}</strong>
          <p>{serverIntelligence ? `${serverIntelligence.leadingFactor} is shaping the next action: ${serverIntelligence.operatorMove}.` : 'Server intelligence appears after telemetry loads.'}</p>
        </article>
      </section>

      <section className="workspace-grid">
        <aside className="surface fleet-panel">
          <div className="section-title">
            <div>
              <p className="eyebrow">Fleet</p>
              <h2>Server fleet</h2>
            </div>
            <strong>{filteredServers.length}/{servers.length}</strong>
          </div>

          <label className="fleet-search">
            Search fleet
            <input
              type="search"
              value={serverSearch}
              onChange={(event) => setServerSearch(event.target.value)}
              placeholder="Name, owner, role, environment"
            />
          </label>

          <div className="server-list">
            {loading ? <p className="muted">Loading telemetry...</p> : null}
            {!loading && !filteredServers.length ? <p className="muted">No matching telemetry available.</p> : null}
            {filteredServers.map((server) => (
              <button
                key={server.id}
                type="button"
                className={`server-tile ${activeServer?.id === server.id ? 'active' : ''}`}
                onClick={() => setSelectedServer(server.id)}
              >
                <span className="server-name">{server.name}</span>
                <span className={`pill ${statusClass(server.status)}`}>{server.status}</span>
                <span className="mini-metrics">
                  <span>CPU {server.cpu}%</span>
                  <span>RAM {server.ram}%</span>
                  <span>Health {server.healthScore}%</span>
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="surface">
          <div className="section-title">
            <div>
              <p className="eyebrow">Active asset</p>
              <h2>{activeServer?.name || 'Server details'}</h2>
            </div>
            {activeServer ? <span className={`pill ${statusClass(activeServer.status)}`}>{activeServer.status}</span> : null}
          </div>

          {activeServer ? (
            <>
              <div className="health-meter">
                <div>
                  <span>Health score</span>
                  <strong>{activeServer.healthScore}%</strong>
                </div>
                <div className="meter-track">
                  <span style={{ width: `${activeServer.healthScore}%` }} />
                </div>
              </div>

              <div className="detail-grid">
                <div className="detail-item"><span>Role</span><strong>{activeServer.role}</strong></div>
                <div className="detail-item"><span>Owner</span><strong>{activeServer.owner || user?.name || 'Operator'}</strong></div>
                <div className="detail-item"><span>Environment</span><strong>{activeServer.environment || 'production'}</strong></div>
                <div className="detail-item"><span>CPU</span><strong>{activeServer.cpu}%</strong></div>
                <div className="detail-item"><span>RAM</span><strong>{activeServer.ram}%</strong></div>
                <div className="detail-item"><span>Disk</span><strong>{activeServer.disk}%</strong></div>
                <div className="detail-item"><span>Temperature</span><strong>{activeServer.temperature} C</strong></div>
                <div className="detail-item"><span>Error rate</span><strong>{activeServer.errorRate}</strong></div>
                <div className="detail-item"><span>Last updated</span><strong>{new Date(activeServer.lastUpdated).toLocaleTimeString('en-US', { hour12: false })}</strong></div>
              </div>

              {serverIntelligence ? (
                <div className="server-intelligence-grid">
                  <article>
                    <span>Anomaly score</span>
                    <strong>{serverIntelligence.anomalyScore}%</strong>
                    <p>Weighted from CPU, RAM, disk, thermal drift, and error bursts.</p>
                  </article>
                  <article>
                    <span>Primary risk driver</span>
                    <strong>{serverIntelligence.leadingFactor}</strong>
                    <p>{activeServer.rootCause || 'Python model detected multi-factor telemetry drift.'}</p>
                  </article>
                  <article>
                    <span>Maintenance window</span>
                    <strong>{serverIntelligence.maintenanceWindow}</strong>
                    <p>{serverIntelligence.blastRadius}</p>
                  </article>
                  <article>
                    <span>Operator move</span>
                    <strong>{activeServer.status}</strong>
                    <p>{serverIntelligence.operatorMove}</p>
                  </article>
                </div>
              ) : null}

              <div className="prediction-lab">
                <div className="prediction-lab-head">
                  <div>
                    <span>Prediction lab</span>
                    <strong>{activeServer.dangerLabel}</strong>
                    <p>{activeServer.recommendation}</p>
                  </div>
                  <button type="button" onClick={handlePredict}>
                    {prediction?.loading ? 'AI analyzing...' : 'Run scenario'}
                  </button>
                </div>

                <div className="scenario-grid">
                  <label>
                    CPU boost
                    <input
                      type="range"
                      min="0"
                      max="35"
                      value={scenario.cpuBoost}
                      onChange={(event) => setScenario((current) => ({ ...current, cpuBoost: Number(event.target.value) }))}
                    />
                    <strong>+{scenario.cpuBoost}%</strong>
                  </label>
                  <label>
                    RAM boost
                    <input
                      type="range"
                      min="0"
                      max="35"
                      value={scenario.ramBoost}
                      onChange={(event) => setScenario((current) => ({ ...current, ramBoost: Number(event.target.value) }))}
                    />
                    <strong>+{scenario.ramBoost}%</strong>
                  </label>
                  <label>
                    Error burst
                    <input
                      type="range"
                      min="0"
                      max="2"
                      step="0.05"
                      value={scenario.errorBoost}
                      onChange={(event) => setScenario((current) => ({ ...current, errorBoost: Number(event.target.value) }))}
                    />
                    <strong>+{scenario.errorBoost}</strong>
                  </label>
                </div>

                {projectedMetrics ? (
                  <div className="projected-grid">
                    <span>Projected CPU {projectedMetrics.cpu}%</span>
                    <span>Projected RAM {projectedMetrics.ram}%</span>
                    <span>Projected errors {projectedMetrics.errorRate}</span>
                  </div>
                ) : null}
              </div>

              {prediction && !prediction.loading ? (
                <div className="prediction-box">
                  {prediction.error ? (
                    <p className="danger-label">{prediction.error}</p>
                  ) : (
                    <>
                      <p className="danger-label">{prediction.dangerLabel}</p>
                      <div className="detail-grid slim">
                        <div className="detail-item"><span>Risk</span><strong>{prediction.probability}%</strong></div>
                        <div className="detail-item"><span>Confidence</span><strong>{prediction.predictedConfidence}</strong></div>
                        <div className="detail-item"><span>Root cause</span><strong>{prediction.rootCause}</strong></div>
                        <div className="detail-item"><span>ETA before failure</span><strong>{prediction.estimatedDowntime}</strong></div>
                      </div>
                      <p className="muted">{prediction.recommendation}</p>
                      <div className="explain-grid">
                        {prediction.explanation?.map((item) => (
                          <div key={item.label} className="explain-pill">
                            <span>{item.label}</span>
                            <strong>{item.value}</strong>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : null}

              {historyData.length ? (
                <div className="chart-grid">
                  <article className="chart-panel">
                    <h3>Resource history</h3>
                    <ResponsiveContainer width="100%" height={240}>
                      <LineChart data={historyData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey="name" tick={{ fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.16)', borderRadius: 12, color: '#f8fafc' }} itemStyle={{ color: '#f8fafc' }} labelStyle={{ color: '#94a3b8' }} />
                        <Legend wrapperStyle={{ color: '#f8fafc' }} />
                        <Line type="monotone" dataKey="cpu" stroke="#5b9dfc" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="ram" stroke="#0f766e" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="temperature" stroke="#f97316" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </article>

                  <article className="chart-panel">
                    <h3>Network and errors</h3>
                    <ResponsiveContainer width="100%" height={240}>
                      <LineChart data={historyData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey="name" tick={{ fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.16)', borderRadius: 12, color: '#f8fafc' }} itemStyle={{ color: '#f8fafc' }} labelStyle={{ color: '#94a3b8' }} />
                        <Legend wrapperStyle={{ color: '#f8fafc' }} />
                        <Line type="monotone" dataKey="errorRate" stroke="#f97316" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="network" stroke="#7c3aed" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </article>
                </div>
              ) : null}

              {activeServer.timeline?.length ? (
                <div className="timeline-panel">
                  <div className="section-title compact">
                    <h3>Incident timeline</h3>
                    <strong>{activeServer.timeline.length}</strong>
                  </div>
                  <div className="timeline-list">
                    {activeServer.timeline.map((event) => (
                      <div key={`${event.time}-${event.message}`} className="timeline-event">
                        <span>{event.time}</span>
                        <strong>{event.message}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <p className="muted">Select a server to view details.</p>
          )}
        </section>
      </section>

      <section className="bottom-grid">
        <article className="surface wide-panel model-panel">
          <div className="section-title compact">
            <h3>Python ML decision path</h3>
            <strong>{activeServer?.predictedConfidence || 'Pending'}</strong>
          </div>
          {activeServer ? (
            <div className="model-path-grid">
              <div>
                <span>Input vector</span>
                <strong>{activeServer.cpu}% CPU / {activeServer.ram}% RAM / {activeServer.disk}% disk</strong>
                <p>{activeServer.temperature} C temperature and {activeServer.errorRate} error rate are included in the failure model.</p>
              </div>
              <div>
                <span>Classification</span>
                <strong>{activeServer.status}</strong>
                <p>{activeServer.dangerLabel} with {activeServer.probability}% predicted failure risk.</p>
              </div>
              <div>
                <span>Action output</span>
                <strong>{activeServer.estimatedDowntime}</strong>
                <p>{activeServer.recommendation}</p>
              </div>
            </div>
          ) : (
            <p className="muted">Select a server to inspect model decisions.</p>
          )}
        </article>

        <article className="surface wide-panel">
          <div className="section-title compact">
            <h3>Fleet comparison</h3>
            <strong>{servers.length} assets</strong>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={fleetChartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" tick={{ fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.16)', borderRadius: 12, color: '#f8fafc' }} itemStyle={{ color: '#f8fafc' }} labelStyle={{ color: '#94a3b8' }} />
              <Legend wrapperStyle={{ color: '#f8fafc' }} />
              <Bar dataKey="risk" fill="#60a5fa" radius={[4, 4, 0, 0]} />
              <Bar dataKey="health" fill="#0f766e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </article>

        <article className="surface wide-panel">
          <div className="section-title compact">
            <h3>Capacity profile</h3>
            <strong>CPU / RAM / Disk</strong>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={fleetChartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" tick={{ fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.16)', borderRadius: 12, color: '#f8fafc' }} itemStyle={{ color: '#f8fafc' }} labelStyle={{ color: '#94a3b8' }} />
              <Legend wrapperStyle={{ color: '#f8fafc' }} />
              <Area type="monotone" dataKey="cpu" stroke="#60a5fa" fill="#2563eb" />
              <Area type="monotone" dataKey="ram" stroke="#0f766e" fill="#99f6e4" />
              <Area type="monotone" dataKey="disk" stroke="#f97316" fill="#fed7aa" />
            </AreaChart>
          </ResponsiveContainer>
        </article>

        <article className="surface">
          <div className="section-title compact">
            <h3>Urgent alerts</h3>
            <strong>{alerts.length}</strong>
          </div>
          <div className="stack-list">
            {alerts.length ? alerts.map((alert) => (
              <div key={alert.id} className="alert-item">
                <div>
                  <strong>{alert.server}</strong>
                  <p>{alert.message}</p>
                  <span>{alert.detail || 'Immediate investigation required'}</span>
                </div>
                <span className={`pill ${alert.level}`}>{alert.level}</span>
              </div>
            )) : <p className="muted">No active alerts.</p>}
          </div>
        </article>

        <article className="surface">
          <div className="section-title compact">
            <h3>Emergency report</h3>
            <strong>{reports.length}</strong>
          </div>
          <div className="stack-list">
            {reports.length ? reports.map((report) => (
              <div key={report.id} className="report-item">
                <div>
                  <strong>{report.server}</strong>
                  <p>Risk: {report.probability}%</p>
                  <p>{report.recommendation || 'Continue surveillance'}</p>
                </div>
                <span className={`pill ${statusClass(report.status)}`}>{report.status}</span>
              </div>
            )) : <p className="muted">No reports.</p>}
          </div>
        </article>

        <article className="surface">
          <div className="section-title compact">
            <h3>Automation queue</h3>
            <strong>{fleetAnalytics.automationQueue.length}</strong>
          </div>
          <div className="stack-list">
            {fleetAnalytics.automationQueue.map((item) => (
              <div key={item.title} className="action-item">
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                </div>
                <span className={`pill ${item.level}`}>{item.level}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
