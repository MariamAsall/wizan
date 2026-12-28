// In-browser port of the deterministic backend rules, used only by the static
// demo build. Keep in sync with:
//   ai/history_score.py, ai/behavioral_score.py, ai/total_score.py,
//   ai/task_regulator_limits.py, ai/agents/planning_agent.py

const DAY_WEIGHTS = [0.3, 0.25, 0.2, 0.1, 0.07, 0.05, 0.03]
const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 }

// scores: most recent first, today's quiz included (as in the backend, where
// the log is saved before the total is calculated).
export function historyScore(scores) {
  const last7 = scores.slice(0, 7)
  const weights = DAY_WEIGHTS.slice(0, last7.length)
  const total = weights.reduce((a, b) => a + b, 0)
  return last7.reduce((sum, s, i) => sum + (s * weights[i]) / total, 0)
}

export function behavioralScore(quizDaysThisWeek) {
  // 30 is the backend's neutral value when no Wizan-assigned tasks exist.
  return Math.min(100, 30 + (quizDaysThisWeek / 7) * 40)
}

export function totalScore(quizScore, scores) {
  const days = Math.min(scores.length, 7)
  const w =
    days < 3
      ? { quiz: 0.8, history: 0.15, behavioral: 0.05 }
      : days < 7
        ? { quiz: 0.6, history: 0.25, behavioral: 0.15 }
        : { quiz: 0.5, history: 0.3, behavioral: 0.2 }
  const final =
    quizScore * w.quiz +
    historyScore(scores) * w.history +
    behavioralScore(days) * w.behavioral
  return Math.round(Math.max(0, Math.min(100, final)))
}

export function zoneFor(score) {
  if (score <= 30) return { zone: "high_load", tone: "gentle", maxTasks: 1 }
  if (score <= 60) return { zone: "medium_load", tone: "calm", maxTasks: 3 }
  return { zone: "low_load", tone: "energetic", maxTasks: 5 }
}

export function applyLimits(tasks, score) {
  let hardBlock = []
  let softWarn = []
  let message = "Your cognitive load is low. All tasks are allowed today."
  if (score === 0) {
    hardBlock = ["high", "medium", "low"]
    message = "Your cognitive load is at maximum. No tasks are allowed today. Please rest."
  } else if (score <= 30) {
    hardBlock = ["high"]
    softWarn = ["medium"]
    message = "Your cognitive load is high. Only easy tasks are recommended today."
  } else if (score <= 60) {
    softWarn = ["high"]
    message = "Your cognitive load is moderate. High priority tasks may be challenging."
  }
  return tasks.map((task) => {
    if (hardBlock.includes(task.priority)) return { ...task, status: "blocked", reason: message }
    if (softWarn.includes(task.priority)) return { ...task, status: "warned", reason: message }
    return { ...task, status: "allowed", reason: "" }
  })
}

export function selectTasks(tagged, maxAllowed) {
  const blocked = tagged.filter((t) => t.status === "blocked")
  const candidates = tagged
    .filter((t) => t.status !== "blocked")
    .sort(
      (a, b) =>
        PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority] ||
        (a.deadline || "9999").localeCompare(b.deadline || "9999")
    )
  return {
    allowed: candidates.slice(0, maxAllowed),
    postponed: [...blocked, ...candidates.slice(maxAllowed)],
  }
}
