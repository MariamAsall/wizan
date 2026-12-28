"""Wizan's deterministic rules, without Django.

Task limits are imported from the backend. The score formula and task selection
are ported, because their modules need Django or an LLM key at import time. Keep them in
sync with ai/history_score.py, ai/behavioral_score.py, ai/total_score.py and
ai/agents/planning_agent.py.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.append(str(ROOT / "backend" / "WizanBackend"))

from ai.task_regulator_limits import apply_limits  # noqa: E402

DAY_WEIGHTS = [0.30, 0.25, 0.20, 0.10, 0.07, 0.05, 0.03]
PRIORITY_WEIGHT = {"high": 3, "medium": 2, "low": 1}


def quiz_score(answers, questions):
    """Answers are 1-5. Reversed questions (stress) count the other way round."""
    points = [6 - a if q.get("reversed") else a for a, q in zip(answers, questions)]
    return int(sum(points) / (len(points) * 5) * 100)


def total_score(scores):
    """scores: quiz scores, most recent first, today's included."""
    last_7 = scores[:7]
    days = len(last_7)
    weights = DAY_WEIGHTS[:days]
    history = round(sum(s * w for s, w in zip(last_7, weights)) / sum(weights), 2)
    behavioral = round(min(100, 30 + days / 7 * 40), 2)
    if days < 3:
        quiz_w, history_w, behavioral_w = 0.80, 0.15, 0.05
    elif days < 7:
        quiz_w, history_w, behavioral_w = 0.60, 0.25, 0.15
    else:
        quiz_w, history_w, behavioral_w = 0.50, 0.30, 0.20
    final = last_7[0] * quiz_w + history * history_w + behavioral * behavioral_w
    return round(max(0, min(100, final)))


def zone_for(score):
    """Returns (zone, most tasks allowed, most steps per task)."""
    if score <= 30:
        return "high_load", 1, 3
    if score <= 60:
        return "medium_load", 3, 5
    return "low_load", 5, 7


def plan_day(tasks, score):
    """Returns (allowed, postponed). Deadlines are ISO dates or None."""
    tagged, _ = apply_limits(tasks, score)
    blocked = [t for t in tagged if t["status"] == "blocked"]
    candidates = sorted(
        (t for t in tagged if t["status"] != "blocked"),
        key=lambda t: (-PRIORITY_WEIGHT[t["priority"]], t["deadline"] or "9999"),
    )
    limit = zone_for(score)[1]
    return candidates[:limit], blocked + candidates[limit:]
