"""python -m unittest ml.test_ml"""
import json
import unittest

import pandas as pd

from ml import api
from ml.features import FEATURES, LEAKY_COLUMNS, MONOTONE

CALM = dict(cpu=30, ram=42, disk=40, temperature=52, latency=80, throughput=230,
            error_rate=0.1, response_time=150, active_processes=120, uptime_hours=900)


def predict(**changes):
    return api.predict(api.Telemetry(**{**CALM, **changes}))


class ModelTests(unittest.TestCase):
    def test_leaky_column_is_not_a_feature(self):
        self.assertFalse(set(LEAKY_COLUMNS) & set(api.FEATURES))

    def test_explanation_adds_up_to_the_prediction(self):
        r = predict(cpu=88, disk=93)
        total = r['baseLogOdds'] + sum(c['logOdds'] for c in r['contributions'])
        self.assertAlmostEqual(api.sigmoid(total), r['probability'], places=3)

    def test_explained_score_equals_predict_proba(self):
        r = predict(ram=90)
        direct = api.MODEL.predict_proba(pd.DataFrame([{**CALM, 'ram': 90}])[FEATURES])[0, 1]
        self.assertAlmostEqual(r['probability'], float(direct), places=3)

    def test_fast_scores_match_explained_scores(self):
        rows = [CALM, {**CALM, 'disk': 96}, {**CALM, 'cpu': 91, 'temperature': 80}]
        fast = api.predict_risk(api.Rows(rows=[[r[f] for f in FEATURES] for r in rows]))['risks']
        for row, risk in zip(rows, fast):
            self.assertAlmostEqual(risk, predict(**row)['probability'], places=3)

    def test_risk_never_moves_the_wrong_way(self):
        ranges = {'cpu': (0, 100), 'ram': (0, 100), 'disk': (0, 100), 'temperature': (20, 110),
                  'latency': (0, 400), 'error_rate': (0, 4), 'response_time': (0, 700), 'uptime_hours': (0, 1300)}
        for name, direction in zip(FEATURES, MONOTONE):
            if not direction:
                continue
            low, high = ranges[name]
            risks = [predict(**{name: low + (high - low) * i / 25})['probability'] for i in range(26)]
            steps = [(b - a) * direction for a, b in zip(risks, risks[1:])]
            self.assertGreaterEqual(min(steps), -1e-3, name)

    def test_levels_follow_the_published_thresholds(self):
        self.assertEqual(api.risk_level(api.THRESHOLD - 0.001), 'Healthy')
        self.assertEqual(api.risk_level(api.THRESHOLD), 'Warning')
        self.assertEqual(api.risk_level(api.CRITICAL), 'Critical')

    def test_served_model_is_calibrated_on_unseen_rows(self):
        for group in json.loads(api.METRICS_FILE.read_text())['calibration']:
            self.assertLess(abs(group['predicted'] - group['actual']), 0.05)


if __name__ == '__main__':
    unittest.main()
