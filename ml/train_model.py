"""Train, compare and export the failure-risk model.

    python ml/train_model.py

Split:  60% train   fit the candidates
        20% val     early stopping, model choice, alert threshold
        20% test    touched once, for the numbers we report

Writes:
    ml/models/model.pkl            the model FastAPI serves
    ml/models/fallback_model.json  a logistic regression Node can run itself
    ml/models/metrics.json         everything the Model page shows
"""
import json
import random
from datetime import date
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, brier_score_loss, confusion_matrix,
                             log_loss, precision_recall_curve, roc_auc_score, roc_curve)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import DMatrix, XGBClassifier

try:
    from ml.features import FEATURE_SPEC, FEATURES, LEAKY_COLUMNS, MONOTONE, TARGET
    from ml.generate_dataset import SERVER_TYPES, build_row
except ImportError:  # run as a script
    from features import FEATURE_SPEC, FEATURES, LEAKY_COLUMNS, MONOTONE, TARGET
    from generate_dataset import SERVER_TYPES, build_row

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / 'datasets' / 'server_telemetry.csv'
MODEL_DIR = ROOT / 'ml' / 'models'

SEED = 42
# A missed failure is assumed to cost five times as much as a false alarm.
# This is a business assumption, not something learned from data.
MISS_COST = 5
CRITICAL_PROBABILITY = 0.5


def split(df):
    rest, test = train_test_split(df, test_size=0.2, random_state=SEED, stratify=df[TARGET])
    train, val = train_test_split(rest, test_size=0.25, random_state=SEED, stratify=rest[TARGET])
    return train, val, test


def make_xgb(monotone=MONOTONE):
    return XGBClassifier(
        n_estimators=1500, learning_rate=0.05, max_depth=4, min_child_weight=20,
        subsample=0.8, colsample_bytree=0.8, monotone_constraints=monotone,
        eval_metric='logloss', early_stopping_rounds=50, random_state=SEED, n_jobs=-1)


def fit_candidates(train, val):
    # No class weights: re-weighting inflates the probabilities, and the
    # dashboard shows them to people. Imbalance is handled by the threshold.
    models = {
        'Logistic regression': make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
        'Random forest': RandomForestClassifier(n_estimators=300, max_depth=12, min_samples_leaf=20,
                                                random_state=SEED, n_jobs=-1),
        'XGBoost': make_xgb(),
    }
    for name, model in models.items():
        extra = {'eval_set': [(val[FEATURES], val[TARGET])], 'verbose': False} if name == 'XGBoost' else {}
        model.fit(train[FEATURES], train[TARGET], **extra)
    return models


def threshold_sweep(y, p):
    rows = []
    for t in np.round(np.arange(0.02, 0.91, 0.01), 2):
        tn, fp, fn, tp = confusion_matrix(y, p >= t).ravel()
        rows.append({'threshold': float(t), 'tp': int(tp), 'fp': int(fp), 'fn': int(fn), 'tn': int(tn)})
    return rows


def best_threshold(sweep, miss_cost=MISS_COST):
    return min(sweep, key=lambda r: r['fn'] * miss_cost + r['fp'])['threshold']


def score(y, p, threshold):
    tn, fp, fn, tp = confusion_matrix(y, p >= threshold).ravel()
    return {
        'rocAuc': roc_auc_score(y, p), 'prAuc': average_precision_score(y, p),
        'logLoss': log_loss(y, p), 'brier': brier_score_loss(y, p),
        'accuracyAtHalf': float(((p >= 0.5) == y).mean()),
        'precision': tp / (tp + fp), 'recall': tp / (tp + fn), 'threshold': threshold,
    }


def calibration(y, p, bins=10):
    """Ten equal-sized groups: predicted risk against how many really failed."""
    order = np.argsort(p)
    return [{'predicted': float(p[g].mean()), 'actual': float(y[g].mean()), 'count': len(g)}
            for g in np.array_split(order, bins)]


def thin(xs, ys, points=80):
    keep = np.unique(np.linspace(0, len(xs) - 1, points).astype(int))
    return [{'x': float(xs[i]), 'y': float(ys[i])} for i in keep]


def leakage_study(train, val, test):
    """What the first version of this project got wrong, measured.

    It trained on health_score, then at serving time - where no such reading
    exists - filled the column in with a different hand-written formula.
    """
    cols = FEATURES + LEAKY_COLUMNS
    model = make_xgb(MONOTONE + (0,))
    model.fit(train[cols], train[TARGET], eval_set=[(val[cols], val[TARGET])], verbose=False)
    served = test[cols].copy()
    served['health_score'] = (100 - (served.cpu * 0.55 + served.ram * 0.4 + served.error_rate * 20)).clip(lower=10)
    y = test[TARGET]
    offline = model.predict_proba(test[cols])[:, 1]
    online = model.predict_proba(served)[:, 1]
    return {
        'offlineAuc': roc_auc_score(y, offline), 'servedAuc': roc_auc_score(y, online),
        'offlineLogLoss': log_loss(y, offline), 'servedLogLoss': log_loss(y, online),
        'servedMeanRisk': float(online.mean()),
    }


def simulator_reference(df, test):
    """ROC-AUC of the simulator's own hidden probability on the test rows.

    Replays the seeded generator, checks it reproduces the CSV exactly, and
    scores the probability each label was drawn from. Labels are coin flips
    weighted by it, so this is about as predictable as the data gets. It is a
    reference rather than a strict ceiling: 35% of failures also leave extra
    heat and errors behind, which a model can pick up and this score cannot.
    """
    random.seed(SEED)
    rows = pd.DataFrame(build_row(random.choice(SERVER_TYPES), include_truth=True) for _ in range(len(df)))
    if not np.array_equal(rows[TARGET].to_numpy(), df[TARGET].to_numpy()):
        return None  # the CSV was not produced by this generator
    return roc_auc_score(test[TARGET], rows.loc[test.index, 'true_probability'])


def main():
    df = pd.read_csv(DATA_PATH).dropna()
    train, val, test = split(df)
    y_val, y_test = val[TARGET].to_numpy(), test[TARGET].to_numpy()

    models = fit_candidates(train, val)
    val_loss = {n: log_loss(y_val, m.predict_proba(val[FEATURES])[:, 1]) for n, m in models.items()}
    # Log loss rewards honest probabilities, not only good ranking.
    winner = min(val_loss, key=val_loss.get)
    print('validation log loss', {k: round(v, 5) for k, v in val_loss.items()}, '->', winner)

    comparison, p_test = [], {}
    for name, model in models.items():
        t = best_threshold(threshold_sweep(y_val, model.predict_proba(val[FEATURES])[:, 1]))
        p_test[name] = model.predict_proba(test[FEATURES])[:, 1]
        comparison.append({'name': name, 'validationLogLoss': val_loss[name], **score(y_test, p_test[name], t)})
        print(name, {k: round(v, 4) for k, v in comparison[-1].items() if k != 'name'})

    # The served model must be one we can explain per prediction.
    served = 'XGBoost'
    model, p = models[served], p_test[served]
    threshold = next(c['threshold'] for c in comparison if c['name'] == served)

    shap = model.get_booster().predict(DMatrix(test[FEATURES]), pred_contribs=True)[:, :-1]
    importance = sorted(({'feature': f, 'label': FEATURE_SPEC[f][0], 'value': float(v)}
                         for f, v in zip(FEATURES, np.abs(shap).mean(axis=0))), key=lambda r: -r['value'])

    fpr, tpr, _ = roc_curve(y_test, p)
    prec, rec, _ = precision_recall_curve(y_test, p)
    base_rate = float(df[TARGET].mean())
    version = f'xgb-{date.today().isoformat()}'
    metrics = {
        'version': version, 'served': served, 'bestOnValidation': winner,
        'data': {'rows': len(df), 'train': len(train), 'val': len(val), 'test': len(test),
                 'baseRate': base_rate, 'synthetic': True},
        'missCost': MISS_COST, 'threshold': threshold, 'criticalThreshold': CRITICAL_PROBABILITY,
        'majorityAccuracy': 1 - float(y_test.mean()),
        'comparison': comparison,
        'simulatorReferenceAuc': simulator_reference(df, test),
        'leakage': leakage_study(train, val, test),
        'roc': thin(fpr, tpr), 'precisionRecall': thin(rec[::-1], prec[::-1]),
        'calibration': calibration(y_test, p), 'thresholds': threshold_sweep(y_test, p),
        'importance': importance, 'trees': int(model.best_iteration + 1),
    }
    print('reference AUC', metrics['simulatorReferenceAuc'], 'leakage', metrics['leakage'])
    print('calibration', [(round(c['predicted'], 3), round(c['actual'], 3)) for c in metrics['calibration']])

    scaler, logreg = models['Logistic regression'][0], models['Logistic regression'][1]
    fallback = {'version': f'logreg-{date.today().isoformat()}', 'features': FEATURES,
                'mean': scaler.mean_.tolist(), 'scale': scaler.scale_.tolist(),
                'coef': logreg.coef_[0].tolist(), 'intercept': float(logreg.intercept_[0]),
                'threshold': next(c['threshold'] for c in comparison if c['name'] == 'Logistic regression'),
                'criticalThreshold': CRITICAL_PROBABILITY}

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump({'model': model, 'features': FEATURES, 'model_name': 'xgboost', 'version': version,
                 'threshold': threshold, 'critical_threshold': CRITICAL_PROBABILITY}, MODEL_DIR / 'model.pkl')
    (MODEL_DIR / 'metrics.json').write_text(json.dumps(metrics, indent=1), encoding='utf-8')
    (MODEL_DIR / 'fallback_model.json').write_text(json.dumps(fallback, indent=1), encoding='utf-8')
    print('saved', version, 'alert threshold', threshold)


if __name__ == '__main__':
    main()
