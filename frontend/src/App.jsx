import { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';

const API_URL = 'http://localhost:5001/api';
const SOCKET_URL = 'http://localhost:5001';

function App() {
  const [servers, setServers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [selectedServer, setSelectedServer] = useState('srv-01');
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);

  useEffect(() => {
    const socket = io(SOCKET_URL);

    socket.on('connect', () => {
      setSocketConnected(true);
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('telemetryUpdate', (data) => {
      setServers(data.servers);
      setSummary(data.summary);
      setAlerts(data.alerts);
      if (!selectedServer && data.servers.length) {
        setSelectedServer(data.servers[0].id);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [selectedServer]);

  const activeServer = useMemo(() => servers.find((server) => server.id === selectedServer) || servers[0], [servers, selectedServer]);

  const historyData = useMemo(() => {
    if (!activeServer?.history) return [];
    return activeServer.history.cpu.map((cpuValue, index) => ({
      name: `${index + 1}`,
      cpu: cpuValue,
      ram: activeServer.history.ram[index],
      disk: activeServer.history.disk[index],
      temperature: activeServer.history.temperature[index],
      errorRate: activeServer.history.errorRate[index],
      network: activeServer.history.network[index]
    }));
  }, [activeServer]);

  const handlePredict = async () => {
    if (!activeServer) return;
    setPrediction({ loading: true });
    const response = await fetch(`${API_URL}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cpu: activeServer.cpu,
        ram: activeServer.ram,
        disk: activeServer.disk,
        temperature: activeServer.temperature,
        errorRate: activeServer.errorRate
      })
    });
    const data = await response.json();
    setTimeout(() => setPrediction(data), 500);
  };

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">Sentinel AI</p>
          <h1>Infrastructure health operations</h1>
          <p className="hero-copy">Track server telemetry, prioritize incidents, and get explainable maintenance recommendations.</p>
        </div>
        <div className="panel card health-summary">
          <h3>Health scorecard</h3>
          {summary ? (
            <>
              <div className="health-row"><span>Healthy</span><strong>{summary.healthy}</strong></div>
              <div className="health-row"><span>Warning</span><strong>{summary.warning}</strong></div>
              <div className="health-row"><span>Critical</span><strong>{summary.critical}</strong></div>
              <div className="health-row"><span>Average health</span><strong>{summary.averageHealth}%</strong></div>
              <div className="health-row"><span>Overall status</span><strong>{summary.overallStatus}</strong></div>
            </>
          ) : (<p>Loading summary...</p>)}
        </div>
      </header>

      <section className="grid">
        <div className="panel card server-grid">
          <h3>Server fleet</h3>
          {loading ? <p>Loading telemetry...</p> : (
            <div className="server-card-grid">
              {servers.map((server) => (
                <div key={server.id} className={`server-card ${selectedServer === server.id ? 'active' : ''}`} onClick={() => setSelectedServer(server.id)}>
                  <div className="card-head">
                    <strong>{server.name}</strong>
                    <span className={`pill ${server.status.toLowerCase().replace(' ', '-')}`}>{server.status}</span>
                  </div>
                  <div className="card-body">
                    <div>CPU {server.cpu}%</div>
                    <div>RAM {server.ram}%</div>
                    <div>Health {server.healthScore}%</div>
                  </div>
                  <div className="card-foot">
                    <span>View details</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel card server-details">
          <h3>Server details</h3>
          {activeServer ? (
            <>
              <div className="detail-row"><span>Role</span><strong>{activeServer.role}</strong></div>
              <div className="detail-row"><span>IP</span><strong>10.20.0.{activeServer.id.slice(-1)}</strong></div>
              <div className="detail-row"><span>CPU</span><strong>{activeServer.cpu}%</strong></div>
              <div className="detail-row"><span>RAM</span><strong>{activeServer.ram}%</strong></div>
              <div className="detail-row"><span>Disk</span><strong>{activeServer.disk}%</strong></div>
              <div className="detail-row"><span>Temperature</span><strong>{activeServer.temperature}°C</strong></div>
              <div className="detail-row"><span>Health</span><strong>{activeServer.healthScore}%</strong></div>
              <div className="detail-row"><span>Status</span><strong>{activeServer.status}</strong></div>
              <div className="detail-row"><span>Prediction</span><strong>{activeServer.dangerLabel}</strong></div>
              <div className="detail-row"><span>Last updated</span><strong>{new Date(activeServer.lastUpdated).toLocaleTimeString('en-US', { hour12: false })}</strong></div>
              <button onClick={handlePredict}>{prediction?.loading ? 'AI analyzing...' : 'Run prediction'}</button>
              {prediction ? (
                <div className="prediction-box">
                  <p className="danger-label">{prediction.dangerLabel}</p>
                  <div className="detail-row"><span>Risk</span><strong>{prediction.probability}%</strong></div>
                  <div className="detail-row"><span>Root cause</span><strong>{prediction.rootCause}</strong></div>
                  <div className="detail-row"><span>Recommendation</span><strong>{prediction.recommendation}</strong></div>
                  <div className="detail-row"><span>ETA before failure</span><strong>{prediction.estimatedDowntime}</strong></div>
                  <div className="detail-row"><span>Confidence</span><strong>{prediction.predictedConfidence}</strong></div>
                  <div className="explain-grid">
                    {prediction.explanation?.map((item) => (
                      <div key={item.label} className="explain-pill">
                        <span>{item.label}</span>
                        <strong>{item.value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              {activeServer?.timeline ? (
                <div className="timeline-panel">
                  <h4>Incident timeline</h4>
                  <div className="timeline-list">
                    {activeServer.timeline.map((event) => (
                      <div key={`${event.time}-${event.message}`} className="timeline-event">
                        <span className="timeline-time">{event.time}</span>
                        <span className="timeline-message">{event.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              {historyData.length ? (
                <>
                  <h4>Telemetry history</h4>
                  <div className="chart-block">
                    <ResponsiveContainer width="100%" height={240}>
                      <LineChart data={historyData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                        <XAxis dataKey="name" tick={{ fill: '#a8c8ff' }} />
                        <YAxis tick={{ fill: '#a8c8ff' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#0b1626', borderColor: '#2d4a7e' }} />
                        <Legend wrapperStyle={{ color: '#d4e1ff' }} />
                        <Line type="monotone" dataKey="cpu" stroke="#4facfe" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="ram" stroke="#43e97b" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="temperature" stroke="#f9d423" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="chart-block">
                    <ResponsiveContainer width="100%" height={200}>
                      <LineChart data={historyData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                        <XAxis dataKey="name" tick={{ fill: '#a8c8ff' }} />
                        <YAxis tick={{ fill: '#a8c8ff' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#0b1626', borderColor: '#2d4a7e' }} />
                        <Legend wrapperStyle={{ color: '#d4e1ff' }} />
                        <Line type="monotone" dataKey="errorRate" stroke="#ff6b6b" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="network" stroke="#7b61ff" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </>
              ) : null}
            </>
          ) : <p>Select a server to view details.</p>}
        </div>
      </section>

      <section className="grid">
        <div className="panel card neon-alerts">
          <h3>Urgent alerts</h3>
          {alerts.length ? alerts.map((alert) => (
            <div key={alert.id} className="alert-item">
              <div className="alert-title">{alert.server}</div>
              <div className="alert-copy">{alert.message}</div>
              <div className="alert-detail">{alert.detail || 'Immediate investigation required'}</div>
              <span className={`pill ${alert.level}`}>{alert.level}</span>
            </div>
          )) : <p>No active alerts.</p>}
        </div>

        <div className="panel card neon-reports">
          <h3>Emergency report</h3>
          {reports.length ? reports.map((report) => (
            <div key={report.id} className="report-item">
              <strong>{report.server}</strong>
              <p>Risk: {report.probability}</p>
              <p>Status: {report.status}</p>
              <p className="report-action">{report.recommendation || 'Continue surveillance'}</p>
            </div>
          )) : <p>No reports.</p>}
        </div>
      </section>
    </div>
  );
}

export default App;
