# Sentinel AI Improvements

## Main Page Needs Now

The main page should feel like an actual infrastructure operations console, not only a few metric cards. Keep these pieces visible after Google or GitHub login:

- Live fleet health summary: healthy, warning, critical, average health, CPU, RAM, latency, and highest risk.
- Server fleet list: searchable later, clickable now, with CPU/RAM/health badges.
- Active server panel: owner, environment, CPU, RAM, disk, temperature, error rate, health score.
- Prediction lab: run prediction with adjustable CPU/RAM/error stress so the user can test failure scenarios.
- Explainable prediction output: risk, confidence, root cause, ETA, recommendation, and factor breakdown.
- Graphs and analytics: resource history, network/errors, fleet risk comparison, and capacity profile.
- Incident timeline: recent events for the selected server.
- Alert center: urgent alerts with recommended next actions.
- Report center: generated emergency report items.
- Automation queue: suggested actions like scaling compute, clearing disk pressure, or thermal inspection.
- Authentication entry: only Google and GitHub login options.

## Features Added In This Pass

- Two-provider login page with Google and GitHub buttons.
- Login page preview cards for telemetry, prediction lab, and action center.
- More dashboard KPI cards.
- Fleet intelligence summary cards.
- Prediction lab with scenario sliders.
- Fleet comparison chart.
- Capacity profile chart.
- Incident timeline panel.
- Automation queue panel.
- Responsive CSS for mobile and desktop.

## Next Improvements

- Add a real search/filter for servers by name, role, environment, and status.
- Add saved prediction reports with timestamps.
- Add alert acknowledgement and resolution status.
- Add export report button for PDF/CSV.
- Add real telemetry ingestion from backend/database instead of in-memory demo data.
- Add user profile menu showing whether login came from Google or GitHub.
- Add dashboard tabs for Overview, Predictions, Alerts, Reports, and Settings.
- Add notification toasts when new critical alerts arrive.
- Add dark mode after the core layout is stable.
