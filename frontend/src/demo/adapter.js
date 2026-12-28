// Axios adapter that answers API calls in the browser, so the demo can be
// hosted as static files with no server, database or API keys.
import { AxiosError } from "axios"
import { applyLimits, selectTasks, totalScore, zoneFor } from "./engine"
import { BRIEFINGS, BRIEFINGS_AR, CHAT, CHAT_FALLBACK, QUESTIONS, STEPS, isoDay, seed } from "./data"

const KEY = "wizan-demo-state"

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || seed()
  } catch {
    return seed()
  }
}

const parseBody = (data) => {
  if (data instanceof FormData) return Object.fromEntries(data.entries())
  if (typeof data === "string" && data) return JSON.parse(data)
  return data || {}
}

function notify(db, title, message, notification_type) {
  db.notifications.unshift({
    id: db.nextId++, title, message, notification_type, is_read: false,
    created_at: new Date().toISOString(),
  })
}

const latestScore = (db) => db.logs[0]?.final ?? 50

function planReply(zone, allowed, postponed) {
  const opening = {
    high_load: "It sounds like today is a heavy day, so let's keep it light.",
    medium_load: "You're in decent shape today, so let's work through this calmly.",
    low_load: "You're well rested today, so let's make the most of it!",
  }[zone]
  const start = allowed.length ? ` Start with "${allowed[0].name}", then take the rest in order.` : ""
  const later = postponed.length
    ? ` ${postponed.length === 1 ? "One task is" : `${postponed.length} tasks are`} waiting for tomorrow, so nothing is lost.`
    : ""
  return opening + start + later
}

function submitQuiz(db, { answers = [] }) {
  if (db.logs[0]?.date === isoDay()) return [400, { error: "You have already completed the quiz today." }]
  if (!answers.length) return [400, { error: "Answers are required." }]
  const points = answers.map(({ question_id, answer }) =>
    QUESTIONS.find((q) => q.id === question_id)?.reversed ? 6 - answer : answer
  )
  const score = Math.floor((points.reduce((a, b) => a + b, 0) / (points.length * 5)) * 100)
  db.logs.unshift({ date: isoDay(), score })
  db.logs[0].final = totalScore(score, db.logs.map((l) => l.score))
  return [201, { score, cognitive_log_id: db.logs.length }]
}

function allowedTypes(db) {
  const score = latestScore(db)
  const all = ["advanced_task", "intermediate_task", "basic_task"]
  if (score >= 60) return { score, cognitive_load: "LOW", allowed_tasks: all }
  if (score >= 30) return { score, cognitive_load: "MEDIUM", allowed_tasks: all.slice(1) }
  return { score, cognitive_load: "HIGH", allowed_tasks: all.slice(2) }
}

function regulate(db) {
  const score = latestScore(db)
  const { zone, maxTasks } = zoneFor(score)
  const open = db.tasks.filter((t) => ["pending", "allowed"].includes(t.status))
  const { allowed, postponed } = selectTasks(applyLimits(open, score), maxTasks)
  const setStatus = (list, status, extra) =>
    list.forEach(({ id }) => Object.assign(db.tasks.find((t) => t.id === id), { status, ...extra }))
  setStatus(allowed, "allowed")
  setStatus(postponed, "postponed", { postponed_to: isoDay(1) })
  notify(db, "Tasks Updated by AI 🧠", "Your task schedule was optimized based on your cognitive score", "ai")
  return { reply: planReply(zone, allowed, postponed), allowed_tasks: allowed, postponed_tasks: postponed }
}

function handleTasks(db, method, path, body) {
  if (path === "/tasks/" && method === "get") return [200, [...db.tasks]]
  if (path === "/tasks/" && method === "post") {
    const task = { id: db.nextId++, name: body.name, priority: body.priority || "medium", deadline: body.deadline || null, status: "pending" }
    db.tasks.unshift(task)
    notify(db, "New Task Created ✅", `Task '${task.name}' was created successfully`, "success")
    return [201, task]
  }
  if (path === "/tasks/regulate/") return [200, regulate(db)]
  if (path === "/tasks/override/") {
    if (latestScore(db) === 0) return [403, { error: "Override not allowed. Your cognitive load is at maximum. Please rest." }]
    const task = db.tasks.find((t) => t.id === body.task_id)
    if (task?.status !== "postponed") return [400, { error: "Only postponed tasks can be overridden." }]
    task.status = "overridden"
    notify(db, "Task Overridden ⚠️", `${task.name} status changed to overridden`, "warning")
    return [200, { task_id: task.id, new_status: "overridden" }]
  }

  const [, id, action] = path.match(/^\/tasks\/(\d+)\/(?:([\w-]+)\/)?$/) || []
  const task = db.tasks.find((t) => t.id === Number(id))
  if (!task) return [404, { error: "Task not found." }]
  if (action === "toggle-complete") {
    if (!["allowed", "completed"].includes(task.status)) return [400, { error: "Only allowed and completed tasks can be toggled." }]
    task.status = task.status === "completed" ? "allowed" : "completed"
    return [200, { task_id: task.id, status: task.status }]
  }
  if (action === "decompose") {
    const { tone } = zoneFor(latestScore(db))
    const limit = { gentle: 3, calm: 5, energetic: 7 }[tone]
    const steps = STEPS[task.id] || [`Start working on: ${task.name}`, "Take a short break", "Review what you completed"]
    return [200, { task_id: task.id, tone, steps: steps.slice(0, limit).map((description, i) => ({ order: i + 1, description })) }]
  }
  if (method === "patch") {
    Object.assign(task, body)
    return [200, task]
  }
  if (method === "delete") {
    db.tasks = db.tasks.filter((t) => t !== task)
    return [204, null]
  }
  return [405, { error: "Method not allowed." }]
}

function handleDocuments(db, method, path, body) {
  if (path === "/documents/" && method === "get") return [200, [...db.documents]]
  if (path === "/documents/" && method === "post") {
    const doc = { id: `d${db.nextId++}`, filename: body.file.name, status: "ready" }
    db.documents.push(doc)
    return [201, { id: doc.id, status: doc.status }]
  }
  const id = path.split("/")[2]
  if (method === "delete") {
    db.documents = db.documents.filter((d) => d.id !== id)
    return [204, null]
  }
  return [200, { id, status: "ready" }]
}

function handleNotifications(db, method, path) {
  if (path === "/notifications/") return [200, [...db.notifications]]
  if (path === "/notifications/count/") return [200, { unread_count: db.notifications.filter((n) => !n.is_read).length }]
  if (path === "/notifications/read-all/") {
    db.notifications.forEach((n) => { n.is_read = true })
    return [200, { success: true }]
  }
  const id = Number(path.match(/\d+/)?.[0])
  if (method === "delete") db.notifications = db.notifications.filter((n) => n.id !== id)
  else db.notifications.filter((n) => n.id === id).forEach((n) => { n.is_read = true })
  return [200, { success: true }]
}

function handleAuth(db, method, path, body) {
  if (path === "/auth/login/") return [200, { tokens: { access: "demo", refresh: "demo" }, user: db.user }]
  if (path === "/auth/profile/") {
    if (method === "patch") {
      const { profile_picture: _ignored, ...fields } = body
      Object.assign(db.user, fields)
    }
    return [200, db.user]
  }
  return [200, { message: "ok" }]
}

function route(db, method, path, body) {
  if (path.startsWith("/auth/")) return handleAuth(db, method, path, body)
  if (path.startsWith("/tasks/")) return handleTasks(db, method, path, body)
  if (path.startsWith("/documents/")) return handleDocuments(db, method, path, body)
  if (path.startsWith("/notifications/")) return handleNotifications(db, method, path)
  switch (path) {
    case "/quiz/questions/": return [200, { questions: QUESTIONS, can_skip: db.logs.length > 0 }]
    case "/submit-quiz/": return submitQuiz(db, body)
    case "/allowed-tasks/": return [200, allowedTypes(db)]
    case "/briefing/": {
      const texts = localStorage.getItem("wizan-lang") === "ar" ? BRIEFINGS_AR : BRIEFINGS
      return [200, { message: texts[zoneFor(latestScore(db)).zone] }]
    }
    case "/chat/study/": {
      const hit = CHAT.find((c) => c.match.test(body.query))
      return [200, { answer: hit?.answer ?? CHAT_FALLBACK, sources: hit?.sources ?? [] }]
    }
    case "/chat/feedback/": return [201, { message: "ok" }]
    case "/add-task-by-voice/": {
      const [, task] = handleTasks(db, "post", "/tasks/", {
        name: "Sample voice task (recordings are not processed in the demo)",
        priority: body.priority, deadline: body.deadline,
      })
      return [201, { success: true, task }]
    }
    default: return [404, { error: "Not available in the demo." }]
  }
}

export function resetDemo() {
  localStorage.removeItem(KEY)
  sessionStorage.removeItem("chat_messages")
}

export default async function demoAdapter(config) {
  const db = load()
  const [status, data] = route(db, config.method, config.url, parseBody(config.data))
  localStorage.setItem(KEY, JSON.stringify(db))
  await new Promise((resolve) => setTimeout(resolve, 250))

  const response = {
    data: data === null ? null : structuredClone(data),
    status, statusText: String(status), headers: {}, config, request: null,
  }
  if (status >= 400) {
    throw new AxiosError(`Request failed with status code ${status}`, AxiosError.ERR_BAD_REQUEST, config, null, response)
  }
  return response
}
