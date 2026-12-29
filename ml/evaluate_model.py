"""Re-score the saved model on the held-out test rows and print a report.

The split is seeded, so these are the same 20% of rows training never saw.
"""
import joblib
import pandas as pd
from sklearn.metrics import classification_report, confusion_matrix, roc_auc_score

from features import FEATURES, TARGET
from train_model import DATA_PATH, MODEL_DIR, split


def evaluate():
    bundle = joblib.load(MODEL_DIR / 'model.pkl')
    _, _, test = split(pd.read_csv(DATA_PATH).dropna())
    p = bundle['model'].predict_proba(test[FEATURES])[:, 1]
    flagged = p >= bundle['threshold']
    print(f"{bundle['version']} on {len(test):,} unseen rows, alert threshold {bundle['threshold']}")
    print(f'ROC-AUC {roc_auc_score(test[TARGET], p):.4f}')
    print(classification_report(test[TARGET], flagged, digits=3, target_names=['stayed up', 'failed']))
    print('Confusion matrix [[TN FP] [FN TP]]')
    print(confusion_matrix(test[TARGET], flagged))


if __name__ == '__main__':
    evaluate()
