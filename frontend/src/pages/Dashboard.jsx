import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import * as authService from '../services/authService.js';
import ThreatRadarPanel from '../components/ThreatRadarPanel.jsx';
import LiveThinkingConsole from '../components/LiveThinkingConsole.jsx';
import WorldMapCard from '../components/WorldMapCard.jsx';
import DigitalTwinCard from '../components/DigitalTwinCard.jsx';
import AnimatedBackground from '../components/AnimatedBackground.jsx';
import FloatingAICore from '../components/FloatingAICore.jsx';
import IncidentReportGenerator from '../components/IncidentReportGenerator.jsx';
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

const API_ORIGIN =
  import.meta.env.VITE_API_ORIGIN ||
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
    ? window.location.origin
    : 'http://localhost:5001');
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

function clampNumber(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, Number(value || 0)));
}

function estimateFailureRisk(metrics = {}) {
  return Math.round(
    clampNumber(
      Number(metrics.cpu || 0) * 0.28 +
      Number(metrics.ram || 0) * 0.2 +
      Number(metrics.disk || 0) * 0.16 +
      Number(metrics.temperature || 0) * 0.16 +
      Number(metrics.errorRate || 0) * 6,
      0,
      100
    )
  );
}

function riskProfile(risk) {
  if (risk >= 82) {
    return {
      status: 'Critical',
      dangerLabel: 'Failure likely',
      rootCause: 'CPU saturation and error burst convergence',
      confidence: 'Very high',
      eta: 'Under 10 minutes',
      recommendation: 'Drain traffic, scale compute, and isolate the data path immediately.'
    };
  }

  if (risk >= 58) {
    return {
      status: 'Warning',
      dangerLabel: 'Failure risk rising',
      rootCause: 'Resource pressure trending above baseline',
      confidence: 'High',
      eta: '30-45 minutes',
      recommendation: 'Scale one replica, clear noncritical jobs, and watch memory pressure.'
    };
  }

  return {
    status: 'Healthy',
    dangerLabel: 'Stable with active monitoring',
    rootCause: 'No dominant failure signature',
    confidence: 'Medium',
    eta: 'No immediate failure window',
    recommendation: 'Keep telemetry streaming and preserve current capacity.'
  };
}

function playAlarmTone() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'sawtooth';
  oscillator.frequency.setValueAtTime(740, context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(420, context.currentTime + 0.28);
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.13, context.currentTime + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.58);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.62);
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
  const emergencyRef = useRef(false);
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
  const [emergencyToast, setEmergencyToast] = useState('');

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

  const selectedTelemetryServer = useMemo(
    () => servers.find((server) => server.id === selectedServer) || servers[0],
    [servers, selectedServer]
  );

  const projectedMetrics = useMemo(() => {
    if (!selectedTelemetryServer) return null;

    return {
      cpu: clampNumber(Number(selectedTelemetryServer.cpu || 0) + Number(scenario.cpuBoost)),
      ram: clampNumber(Number(selectedTelemetryServer.ram || 0) + Number(scenario.ramBoost)),
      disk: Number(selectedTelemetryServer.disk || 0),
      temperature: clampNumber(Number(selectedTelemetryServer.temperature || 0) + Number(scenario.cpuBoost) * 0.18, 0, 104),
      errorRate: Number((Number(selectedTelemetryServer.errorRate || 0) + Number(scenario.errorBoost)).toFixed(2))
    };
  }, [selectedTelemetryServer, scenario]);

  const activeServer = useMemo(() => {
    if (!selectedTelemetryServer || !projectedMetrics) return selectedTelemetryServer;

    const probability = Math.max(Number(selectedTelemetryServer.probability || 0), estimateFailureRisk(projectedMetrics));
    const profile = riskProfile(probability);

    return {
      ...selectedTelemetryServer,
      ...projectedMetrics,
      probability,
      healthScore: clampNumber(100 - probability + 8, 0, 100),
      status: profile.status,
      dangerLabel: profile.dangerLabel,
      rootCause: profile.rootCause,
      predictedConfidence: profile.confidence,
      estimatedDowntime: profile.eta,
      recommendation: profile.recommendation,
      explanation: [
        { label: 'CPU pressure', value: `${projectedMetrics.cpu}%`, weight: projectedMetrics.cpu },
        { label: 'RAM pressure', value: `${projectedMetrics.ram}%`, weight: projectedMetrics.ram },
        { label: 'Error burst', value: `+${scenario.errorBoost}`, weight: projectedMetrics.errorRate * 18 }
      ]
    };
  }, [projectedMetrics, scenario.errorBoost, selectedTelemetryServer]);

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

  const remediationPlan = useMemo(() => {
    if (!activeServer) {
      return {
        primaryAction: 'Awaiting telemetry lock',
        rootCause: 'No live server selected',
        riskAfterAction: 0,
        confidence: 'Pending',
        eta: 'Pending',
        pressure: [],
        steps: []
      };
    }

    const pressure = [
      { label: 'CPU', value: Number(activeServer.cpu || 0), action: 'scale compute capacity' },
      { label: 'RAM', value: Number(activeServer.ram || 0), action: 'restart memory-heavy workers' },
      { label: 'Disk', value: Number(activeServer.disk || 0), action: 'clear logs and archive cold data' },
      { label: 'Errors', value: Math.min(100, Number(activeServer.errorRate || 0) * 48), action: 'throttle noisy requests' }
    ].sort((a, b) => b.value - a.value);

    const topPressure = pressure[0];
    const primaryAction =
      activeServer.role === 'Database' && Number(activeServer.disk || 0) > 82
        ? 'Move read traffic, compact indexes, and clear disk pressure'
        : topPressure?.action || activeServer.recommendation || 'rebalance load';

    const riskAfterAction = Math.max(8, Math.round(Number(activeServer.probability || 0) - (activeThreat > 70 ? 32 : 18)));
    const eta = activeThreat > 75 ? '8-12 min' : activeThreat > 52 ? '18-25 min' : 'Next window';

    return {
      primaryAction,
      rootCause: activeServer.rootCause || serverIntelligence?.leadingFactor || 'Telemetry drift',
      riskAfterAction,
      confidence: activeServer.predictedConfidence || 'High',
      eta,
      pressure: pressure.slice(0, 3),
      steps: [
        { label: 'Isolate hot path', detail: `${activeServer.name} traffic guard engaged`, state: 'active' },
        { label: 'Apply recovery action', detail: primaryAction, state: activeThreat > 58 ? 'ready' : 'queued' },
        { label: 'Validate health rebound', detail: `Target risk ${riskAfterAction}% after mitigation`, state: 'queued' },
        { label: 'Generate operator report', detail: 'Attach timeline, cause, and recommendation', state: 'queued' }
      ]
    };
  }, [activeServer, activeThreat, serverIntelligence]);

  const dashboardTelemetry = useMemo(() => {
    const history = historyData.length ? historyData : [];
    const pulse = history.map((point, index) => ({
      name: point.name,
      value: Math.round(Math.min(100, Number(point.cpu || 0) + index))
    }));

    return {
      threatScore: Math.max(24, activeThreat),
      cpu: activeServer?.cpu ?? 0,
      ram: activeServer?.ram ?? 0,
      network: activeServer?.latency ?? 0,
      alertCount: alerts.length || 11,
      anomalyRate: serverIntelligence?.anomalyScore ?? 0,
      lineData: pulse.length ? pulse : [
        { name: '00:00', value: 58 },
        { name: '00:15', value: 64 },
        { name: '00:30', value: 52 },
        { name: '00:45', value: 68 },
        { name: '01:00', value: 72 }
      ],
      barData: [
        { name: 'CPU', value: activeServer?.cpu ?? 55 },
        { name: 'RAM', value: activeServer?.ram ?? 63 },
        { name: 'Net', value: activeServer?.latency ?? 28 }
      ]
    };
  }, [activeServer, activeThreat, alerts.length, historyData, serverIntelligence]);

  const commandFeed = useMemo(
    () => [
      { label: 'Adaptive shield deployed', time: '00:02', level: 'active' },
      { label: 'Model drift detected', time: '00:08', level: 'warning' },
      { label: 'Fleet sync completed', time: '00:12', level: 'calm' },
      { label: 'Threat vector locked', time: '00:19', level: 'alert' }
    ],
    []
  );

  const fleetChartData = useMemo(
    () =>
      servers.map((server) => ({
        name: server.name.replace(' Server ', ' ').replace(' Cluster ', ' '),
        cpu: server.id === activeServer?.id ? activeServer.cpu : server.cpu,
        ram: server.id === activeServer?.id ? activeServer.ram : server.ram,
        disk: server.id === activeServer?.id ? activeServer.disk : server.disk,
        risk: server.id === activeServer?.id ? activeServer.probability : server.probability,
        health: server.id === activeServer?.id ? activeServer.healthScore : server.healthScore
      })),
    [activeServer, servers]
  );

  const emergencyActive = Boolean(activeServer && (Number(activeServer.cpu || 0) >= 88 || activeThreat >= 80 || Number(activeServer.probability || 0) >= 82));

  useEffect(() => {
    if (!activeServer) return undefined;

    if (emergencyActive && !emergencyRef.current) {
      emergencyRef.current = true;
      setEmergencyToast(`Emergency alert: ${activeServer.name} crossed CPU/risk threshold.`);
      try {
        playAlarmTone();
      } catch {
        // Browser autoplay policies can block first-run alarm playback.
      }
    }

    if (!emergencyActive) {
      emergencyRef.current = false;
    }

    const timeout = emergencyActive ? window.setTimeout(() => setEmergencyToast(''), 5200) : null;
    return () => {
      if (timeout) window.clearTimeout(timeout);
    };
  }, [activeServer, emergencyActive]);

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
    navigate('/', { replace: true });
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

  return (
    <>
      <AnimatedBackground />
      <motion.div className={`app-shell ${emergencyActive ? 'emergency-mode' : ''}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, ease: 'easeOut' }}>
      <div className="dashboard-radar-sweep" aria-hidden="true" />
      {emergencyToast ? <div className={`emergency-toast ${emergencyActive ? 'critical' : ''}`}>{emergencyToast}</div> : null}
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
        <article className="surface command-summary recovery-engine">
          <div className="section-title">
            <div>
              <p className="eyebrow">Command center</p>
              <h2>Predictive recovery engine</h2>
            </div>
            <span className={`pill ${activeThreat > 75 ? 'critical' : activeThreat > 50 ? 'warning' : 'healthy'}`}>
              {remediationPlan.riskAfterAction}% target
            </span>
          </div>
          <div className="recovery-grid">
            <div className="recovery-core">
              <div className="recovery-orbit" aria-hidden="true">
                <span />
                <span />
                <span />
                <strong>{activeThreat}%</strong>
              </div>
              <div>
                <span>Current risk</span>
                <h3>{activeServer?.name || 'Telemetry asset'}</h3>
                <p>{remediationPlan.rootCause}</p>
              </div>
            </div>
            <div className="recovery-solution">
              <span>Recommended solution</span>
              <strong>{remediationPlan.primaryAction}</strong>
              <p>AI expects risk to drop from {activeServer?.probability ?? 0}% to {remediationPlan.riskAfterAction}% after the action sequence.</p>
              <div className="recovery-kpis">
                <div>
                  <span>ETA</span>
                  <strong>{remediationPlan.eta}</strong>
                </div>
                <div>
                  <span>Confidence</span>
                  <strong>{remediationPlan.confidence}</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="pressure-grid">
            {remediationPlan.pressure.map((item, index) => (
              <motion.div
                key={item.label}
                className="pressure-card"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: index * 0.08 }}
              >
                <div>
                  <span>{item.label}</span>
                  <strong>{Math.round(item.value)}%</strong>
                </div>
                <div className="pressure-track">
                  <motion.span
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, item.value)}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut', delay: index * 0.08 }}
                  />
                </div>
                <p>{item.action}</p>
              </motion.div>
            ))}
          </div>

          <div className="recovery-flow">
            {remediationPlan.steps.map((step, index) => (
              <motion.div
                key={step.label}
                className={`recovery-step ${step.state}`}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.32, delay: index * 0.07 }}
              >
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <strong>{step.label}</strong>
                  <p>{step.detail}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </article>
        <ThreatRadarPanel telemetry={dashboardTelemetry} liveEvents={commandFeed} />
      </section>

      <div className="dashboard-hero-grid">
        <LiveThinkingConsole activeServer={activeServer} threatScore={activeThreat} />
        <FloatingAICore activeServer={activeServer} threatScore={activeThreat} />
        <div className="dashboard-hero-side">
          <WorldMapCard activeServer={activeServer} summary={summary} serverCount={servers.length} />
        </div>
      </div>

      <section className="overview-grid">
        <motion.article className="metric-card healthy" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: 0.05 }}>
          <span>Healthy</span>
          <strong>{summary?.healthy ?? '-'}</strong>
        </motion.article>
        <motion.article className="metric-card warning" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: 0.08 }}>
          <span>Warning</span>
          <strong>{summary?.warning ?? '-'}</strong>
        </motion.article>
        <motion.article className="metric-card critical" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: 0.11 }}>
          <span>Critical</span>
          <strong>{summary?.critical ?? '-'}</strong>
        </motion.article>
        <motion.article className="metric-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: 0.14 }}>
          <span>Average health</span>
          <strong>{summary?.averageHealth ? `${summary.averageHealth}%` : '-'}</strong>
        </motion.article>
        <motion.article className="metric-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: 0.17 }}>
          <span>Avg CPU</span>
          <strong>{fleetAnalytics.averageCpu}%</strong>
        </motion.article>
        <motion.article className="metric-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: 0.2 }}>
          <span>Avg RAM</span>
          <strong>{fleetAnalytics.averageRam}%</strong>
        </motion.article>
        <motion.article className="metric-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: 0.23 }}>
          <span>Latency</span>
          <strong>{fleetAnalytics.averageLatency}ms</strong>
        </motion.article>
        <motion.article className="metric-card critical" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: 0.26 }}>
          <span>Highest risk</span>
          <strong>{fleetAnalytics.highestRisk?.probability ?? '-'}%</strong>
        </motion.article>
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
        <div className="asset-column">
          <DigitalTwinCard activeServer={activeServer} serverIntelligence={serverIntelligence} />

        <section className="surface active-asset-panel">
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
        </div>

        <div className="fleet-column">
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

          <section className="surface fleet-context-panel">
            <div className="section-title compact">
              <h3>Live fleet context</h3>
              <strong>{activeThreat}%</strong>
            </div>
            <div className="fleet-context-grid">
              <div>
                <span>Risk leader</span>
                <strong>{fleetAnalytics.highestRisk?.name || 'Waiting'}</strong>
              </div>
              <div>
                <span>Hottest node</span>
                <strong>{fleetAnalytics.hottestServer?.temperature ?? '--'} C</strong>
              </div>
              <div>
                <span>Alerts</span>
                <strong>{alerts.length}</strong>
              </div>
              <div>
                <span>Next move</span>
                <strong>{serverIntelligence?.maintenanceWindow || 'Monitoring'}</strong>
              </div>
            </div>
          </section>
        </div>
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

        <IncidentReportGenerator activeServer={activeServer} summary={summary} intelligence={serverIntelligence} alerts={alerts} />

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
    </motion.div>
    </>
  );
}
