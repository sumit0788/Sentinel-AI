# Sentinel AI - Project Telemetry Dataset Documentation

This document explains the data used in **Sentinel AI** for training machine learning models, plotting analytical graphs, and evaluating system reliability.

---

## 📁 Dataset File Locations

1. **Main Project CSV Dataset (Ready for Excel / Graphing)**:
   * **File Path**: [`PROJECT_DATASET.csv`](file:///e:/aiml%20project/PROJECT_DATASET.csv) (1,000 telemetry records)
2. **Full Master Dataset**:
   * **File Path**: [`datasets/server_telemetry.csv`](file:///e:/aiml%20project/datasets/server_telemetry.csv) (100,000 telemetry records)

---

## 📊 Dataset Structure & Column Definitions

The dataset contains **12 numerical attributes** collected from server telemetry monitoring:

| Column Name | Metric Description | Unit | Range / Values | Example |
|---|---|---|---|---|
| `cpu` | CPU Utilization Percentage | `%` | `0.0 - 100.0` | `66.1` |
| `ram` | Memory Usage Percentage | `%` | `0.0 - 100.0` | `68.8` |
| `disk` | Disk Space Usage | `%` | `0.0 - 100.0` | `61.5` |
| `temperature` | CPU Core Temperature | `°C` | `30.0 - 120.0` | `67.7` |
| `latency` | Network Round-trip Delay | `ms` | `10.0 - 500.0` | `109.2` |
| `throughput` | Processed Requests per Second | `req/sec` | `50.0 - 500.0` | `196.3` |
| `error_rate` | Hardware/Software Error Frequency | `errors/sec` | `0.0 - 5.0` | `0.095` |
| `response_time` | Application Response Latency | `ms` | `40.0 - 600.0` | `201.1` |
| `active_processes` | Concurrent Running Tasks | `count` | `10 - 300` | `196` |
| `uptime_hours` | Continuous Uptime | `hours` | `10 - 2000` | `725` |
| `health_score` | Calculated Overall Health Index | `0 - 100` | `10 - 100` | `65` |
| **`failure`** | **Target Label (Failure Risk)** | **Binary** | **`0` (Healthy) / `1` (Failed)** | **`1`** |

---

## 📈 Recommended Graphs to Plot for Teacher / Examiner

You can open [`PROJECT_DATASET.csv`](file:///e:/aiml%20project/PROJECT_DATASET.csv) directly in **Microsoft Excel**, **Google Sheets**, or **Python (Matplotlib/Seaborn)** to create the following graphs:

### 1. Bar Chart: CPU & RAM Utilization vs Server Status (`failure`)
* **X-Axis**: Server Status (`0 = Healthy`, `1 = Failed`)
* **Y-Axis**: Average `cpu` and `ram` usage.
* **Insight**: Shows that servers with high CPU (>75%) and RAM (>70%) have a significantly higher risk of failure.

### 2. Scatter Plot: Temperature vs Error Rate
* **X-Axis**: `temperature` (°C)
* **Y-Axis**: `error_rate` (errors/sec)
* **Color / Legend**: `failure`
* **Insight**: Demonstrates thermal throttling—higher CPU temperatures lead to exponential error spikes.

### 3. Histogram / Distribution Plot: Health Score
* **X-Axis**: `health_score` (0 to 100)
* **Y-Axis**: Server Count
* **Insight**: Shows the distribution of healthy fleet metrics versus degraded assets.

### 4. Correlation Heatmap (Python Matplotlib / Seaborn)
* **Features**: All 11 numerical features mapped against `failure`.
* **Insight**: Highlights which features (CPU, RAM, Error Rate, Latency) contribute most to server failure prediction.
