"""FastAPI service that scores telemetry and explains every score."""
import hmac
import json
import os
import time
import zlib
from pathlib import Path
from typing import List

import joblib
import numpy as np
import pandas as pd
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from starlette.middleware.gzip import GZipMiddleware
from starlette.responses import JSONResponse
from xgboost import DMatrix

try:
    from ml.features import FEATURE_SPEC
except ImportError:  # run from inside ml/
    from features import FEATURE_SPEC

MODEL_DIR = Path(__file__).resolve().parent / 'models'
BUNDLE = joblib.load(MODEL_DIR / 'model.pkl')
MODEL = BUNDLE['model']
FEATURES = BUNDLE['features']
THRESHOLD = BUNDLE['threshold']
CRITICAL = BUNDLE['critical_threshold']
METRICS_FILE = MODEL_DIR / 'metrics.json'

app = FastAPI(title='Sentinel AI ML Service')

MAX_BODY = 4 * 1024 * 1024  # unpacked; 8192 rows of ten numbers are far below this


class GunzipRequests:
    """Unpacks compressed request bodies, up to MAX_BODY."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        headers = dict(scope.get('headers') or [])
        if scope['type'] != 'http' or headers.get(b'content-encoding') != b'gzip':
            return await self.app(scope, receive, send)
        unpack, body, more = zlib.decompressobj(wbits=31), b'', True
        try:
            while more:
                message = await receive()
                if message['type'] == 'http.disconnect':
                    return
                more = message.get('more_body', False)
                body += unpack.decompress(message.get('body', b''), MAX_BODY + 1 - len(body))
                if len(body) > MAX_BODY:
                    return await JSONResponse({'detail': 'Body too large.'}, 413)(scope, receive, send)
            if not unpack.eof:
                raise zlib.error('incomplete')
        except zlib.error:
            return await JSONResponse({'detail': 'Body is not valid gzip.'}, 400)(scope, receive, send)
        kept = [(k, v) for k, v in scope['headers'] if k not in (b'content-encoding', b'content-length')]
        scope = {**scope, 'headers': [*kept, (b'content-length', str(len(body)).encode())]}
        sent = False

        async def unpacked():
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {'type': 'http.request', 'body': body, 'more_body': False}

        return await self.app(scope, unpacked, send)


app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(GunzipRequests)


def require_key(x_ml_key: str = Header(default='')):
    """Only the Node API may ask for scores. Without ML_API_KEY, as on a developer's computer, anyone may."""
    key = os.environ.get('ML_API_KEY', '')
    if key and not hmac.compare_digest(x_ml_key.encode(), key.encode()):
        raise HTTPException(401, 'Unknown caller')


class Telemetry(BaseModel):
    cpu: float = Field(..., ge=0, le=100)
    ram: float = Field(..., ge=0, le=100)
    disk: float = Field(..., ge=0, le=100)
    temperature: float = Field(..., ge=0, le=120)
    latency: float = Field(..., ge=0)
    throughput: float = Field(..., ge=0)
    error_rate: float = Field(..., ge=0)
    response_time: float = Field(..., ge=0)
    active_processes: int = Field(..., ge=0)
    uptime_hours: float = Field(..., ge=0)


class Batch(BaseModel):
    items: List[Telemetry] = Field(..., min_length=1, max_length=1024)


class Rows(BaseModel):
    # Bare numbers in the order of FEATURES. Used for forecasts and charts, which need many scores and no reasons.
    rows: List[List[float]] = Field(..., min_length=1, max_length=8192)


def sigmoid(x):
    return float(1 / (1 + np.exp(-x)))


def risk_level(probability):
    if probability >= CRITICAL:
        return 'Critical'
    return 'Warning' if probability >= THRESHOLD else 'Healthy'


def predict_many(items):
    frame = pd.DataFrame([item.model_dump() for item in items])[FEATURES]
    # TreeSHAP: one contribution per feature plus a baseline, in log-odds.
    # Baseline + contributions = the model's raw output, exactly.
    booster = MODEL.get_booster()
    shap = booster.predict(DMatrix(frame), pred_contribs=True,
                           iteration_range=(0, MODEL.best_iteration + 1))
    results = []
    for row, contributions in zip(frame.to_dict('records'), shap):
        base, parts = float(contributions[-1]), contributions[:-1]
        probability = sigmoid(contributions.sum())
        results.append({
            'probability': round(probability, 4),
            'riskLevel': risk_level(probability),
            'baseProbability': round(sigmoid(base), 4),
            'baseLogOdds': round(base, 4),
            'contributions': sorted((
                {'feature': name, 'label': FEATURE_SPEC[name][0], 'unit': FEATURE_SPEC[name][1],
                 'value': row[name], 'logOdds': round(float(part), 4)}
                for name, part in zip(FEATURES, parts)
            ), key=lambda c: -abs(c['logOdds'])),
        })
    return results


@app.get('/')
def root():
    return {'service': 'Sentinel AI ML Service', 'docs': '/docs', 'health': '/health'}


@app.get('/health')
def health():
    return {'status': 'ok', 'model': BUNDLE['model_name'], 'version': BUNDLE['version'],
            'features': FEATURES, 'threshold': THRESHOLD, 'criticalThreshold': CRITICAL}


@app.get('/metrics')
def metrics():
    if not METRICS_FILE.exists():
        raise HTTPException(404, 'metrics.json is missing. Run: python ml/train_model.py')
    return json.loads(METRICS_FILE.read_text(encoding='utf-8'))


@app.post('/predict', dependencies=[Depends(require_key)])
def predict(payload: Telemetry):
    return predict_many([payload])[0]


@app.post('/predict/risk', dependencies=[Depends(require_key)])
def predict_risk(payload: Rows):
    if any(len(row) != len(FEATURES) for row in payload.rows):
        raise HTTPException(422, f'Every row needs {len(FEATURES)} numbers.')
    values = np.asarray(payload.rows, dtype=float)
    if not np.isfinite(values).all():
        raise HTTPException(422, 'Every value must be a finite number.')
    risks = MODEL.get_booster().predict(DMatrix(values, feature_names=FEATURES),
                                        iteration_range=(0, MODEL.best_iteration + 1))
    return {'version': BUNDLE['version'], 'risks': [round(float(r), 4) for r in risks]}


@app.post('/predict/batch', dependencies=[Depends(require_key)])
def predict_batch(payload: Batch):
    started = time.perf_counter()
    results = predict_many(payload.items)
    return {'version': BUNDLE['version'], 'results': results,
            'inferenceMs': round((time.perf_counter() - started) * 1000, 2)}
