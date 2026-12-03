"""
AI Емхана — Python ML model (scikit-learn).

TF-IDF (character 3–5-grams + words) -> Logistic Regression, trained at startup on complaints
generated from the same medical phrase base as the Node.js model (backend/src/services/triage-data.json).
Evaluation uses GroupShuffleSplit by symptom phrase, so the same phrase never appears in both
train and test (no data leakage).
"""
import json, random, re
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import FeatureUnion, Pipeline

DATA = Path(__file__).resolve().parent.parent / "backend" / "src" / "services" / "triage-data.json"


def build_dataset(seed: int = 42):
    rnd = random.Random(seed)
    d = json.loads(DATA.read_text(encoding="utf-8"))
    sym, tpl = d["symptoms"], d["templates"]
    generic = sym["therapy"]["kk"][:4] + sym["therapy"]["ru"][:4]
    texts, labels, groups = [], [], []
    for code, langs in sym.items():
        for lang in ("kk", "ru"):
            other = "ru" if lang == "kk" else "kk"
            for s in langs[lang]:
                for t in tpl[lang]:
                    texts.append(t.replace("{s}", s).replace("{d}", str(rnd.randint(2, 7)))); labels.append(code); groups.append(s)
                if code != "therapy":
                    texts.append(f"{s}, {rnd.choice(generic)}"); labels.append(code); groups.append(s)
                    texts.append(f"{s} және {rnd.choice(langs[other])}"); labels.append(code); groups.append(s)
    return texts, labels, groups


def normalize(t: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", t.lower())).strip()


def make_pipeline():
    return Pipeline([
        ("features", FeatureUnion([
            ("chars", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, min_df=1)),
            ("words", TfidfVectorizer(analyzer="word", ngram_range=(1, 2), sublinear_tf=True)),
        ])),
        ("clf", LogisticRegression(C=8.0, max_iter=3000)),
    ])


class TriageModel:
    name = "TF-IDF + LogisticRegression (scikit-learn)"

    def __init__(self):
        texts, labels, groups = build_dataset()
        x = [normalize(t) for t in texts]
        # honest evaluation: unseen symptom phrases only
        tr, te = next(GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=7).split(x, labels, groups))
        m = make_pipeline().fit([x[i] for i in tr], [labels[i] for i in tr])
        pred = m.predict([x[i] for i in te])
        truth = [labels[i] for i in te]
        self.metrics = {"accuracy": round(accuracy_score(truth, pred), 3), "macro_f1": round(f1_score(truth, pred, average="macro"), 3),
                        "train_size": len(tr), "test_size": len(te)}
        self.pipe = make_pipeline().fit(x, labels)          # final model on all data
        self.classes = list(self.pipe.classes_)
        self.trained_on = len(x)

    def predict(self, texts):
        probs = self.pipe.predict_proba([normalize(t) for t in texts])
        return [{c: round(float(p), 4) for c, p in zip(self.classes, row)} for row in probs]
