// Sample data for the static demo. Nothing here comes from real users, and the
// AI texts are pre-written examples, not live model output. The texts live in
// content.json, which the Streamlit demo reads too.
import content from "./content.json"

export const isoDay = (offset = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toISOString().split("T")[0]
}

export const DEMO_USER = {
  id: 1,
  username: "demo",
  email: "demo@example.com",
  first_name: "Demo",
  last_name: "Student",
  role: "STUDENT",
  language: "en",
  phone_number: "",
  date_of_birth: "",
  // Inline avatar, so the profile page needs no external service.
  profile_picture:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#2f5f9e"/><text x="32" y="42" font-family="sans-serif" font-size="28" fill="#fff" text-anchor="middle">D</text></svg>'
    ),
}

// Order matters: QuizPage pairs each question with its own UI by index.
export const QUESTIONS = content.questions
export const BRIEFINGS = content.briefings.en
export const BRIEFINGS_AR = content.briefings.ar
export const STEPS = content.steps
export const CHAT = content.chat.map((c) => ({ ...c, match: new RegExp(c.match, "i") }))
export const CHAT_FALLBACK = content.chat_fallback

export const seed = () => ({
  user: DEMO_USER,
  nextId: 100,
  // Most recent first; today's quiz is still open.
  logs: content.past_scores.map((score, i) => ({ date: isoDay(-(i + 1)), score, final: score })),
  tasks: content.tasks.map(({ due_in_days, ...task }) => ({
    ...task,
    deadline: due_in_days === null ? null : isoDay(due_in_days),
    status: "pending",
  })),
  documents: content.documents.map((filename, i) => ({ id: `d${i + 1}`, filename, status: "ready" })),
  notifications: [
    { id: 1, title: "Deadline Reminder ⏰", message: `"${content.tasks[0].name}" is due tomorrow`, notification_type: "warning", is_read: false, created_at: new Date().toISOString() },
  ],
})
