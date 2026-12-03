"""python -m unittest test_model   (in ai-service/)"""
import unittest
from model import TriageModel, build_dataset

M = TriageModel()


class ModelTest(unittest.TestCase):
    def test_dataset_has_all_specialties(self):
        _, labels, _ = build_dataset()
        self.assertEqual(len(set(labels)), 8)

    def test_holdout_quality(self):
        # unseen symptom phrases only — a hard, honest test; the backend adds a keyword lexicon on top
        self.assertGreaterEqual(M.metrics["accuracy"], 0.6)

    def test_predictions(self):
        cases = {"тамағым ауырады, жұтынғанда ауырады": "ent", "кеудем қысып жүрегім қатты соғады": "cardiology",
                 "басым қатты ауырады, бас айналады": "neurology", "болит живот после еды, изжога": "gastro"}
        probs = M.predict(list(cases))
        for p, want in zip(probs, cases.values()):
            self.assertEqual(max(p, key=p.get), want)
            self.assertAlmostEqual(sum(p.values()), 1.0, places=2)


if __name__ == "__main__":
    unittest.main()
