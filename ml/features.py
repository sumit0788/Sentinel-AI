"""The feature contract shared by training, serving and the tests.

Keeping it in one file is what prevents training/serving skew: the API cannot
feed the model a different set, order or meaning of columns than it was
trained on.
"""

# name -> (label, unit, direction)
# direction is the monotonic constraint given to XGBoost:
#   +1  risk may only rise as this value rises
#   -1  risk may only fall as this value rises
#    0  unconstrained
FEATURE_SPEC = {
    'cpu': ('CPU', '%', 1),
    'ram': ('Memory', '%', 1),
    'disk': ('Disk', '%', 1),
    'temperature': ('Temperature', '°C', 1),
    'latency': ('Network latency', 'ms', 1),
    'throughput': ('Throughput', 'req/s', 0),
    'error_rate': ('Error rate', '%', 1),
    'response_time': ('Response time', 'ms', 1),
    'active_processes': ('Processes', '', 0),
    'uptime_hours': ('Uptime', 'h', -1),
}

FEATURES = list(FEATURE_SPEC)
MONOTONE = tuple(spec[2] for spec in FEATURE_SPEC.values())

# health_score is in the CSV but is deliberately not a feature. The generator
# derives it from the same hidden failure score that decides the label, so
# training on it leaks the answer, and no real server reports it.
LEAKY_COLUMNS = ['health_score']
TARGET = 'failure'
