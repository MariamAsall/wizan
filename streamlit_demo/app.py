"""Wizan demo for Streamlit Community Cloud: sample data, no server or API keys."""
import json
import re
from datetime import date, timedelta

import streamlit as st

from rules import ROOT, plan_day, quiz_score, total_score, zone_for

CONTENT = json.loads((ROOT / "frontend/src/demo/content.json").read_text(encoding="utf-8"))
QUESTIONS = CONTENT["questions"]
OPTIONS = [
    ["Under 4 h", "4-5 h", "5-6 h", "6-7 h", "8 h or more"],
    ["😩 Terrible", "😕 Poor", "😐 Average", "😊 Good", "✨ Excellent"],
    ["🧘 Calm", "😌 Slight", "😤 Moderate", "😰 Very stressed", "🔥 Overwhelmed"],
    ["🪫 Exhausted", "😓 Low", "🙂 Moderate", "💪 Good", "⚡ Energized"],
    ["🌀 Scattered", "Hard", "Some effort", "Focused", "🎯 Laser"],
    ["😞 Very low", "😕 Not great", "😐 Neutral", "😊 Pretty good", "🌈 Excellent"],
]
LOAD = {
    "high_load": ("High cognitive load", "Take it easy today. Only the lightest work is planned."),
    "medium_load": ("Medium cognitive load", "You're in solid shape. Up to three tasks fit today."),
    "low_load": ("Low cognitive load", "You're energized. Up to five tasks fit today."),
}
PRIORITY_COLOR = {"high": "red", "medium": "blue", "low": "green"}

st.set_page_config(page_title="Wizan demo", page_icon="🧠")
state = st.session_state


def start():
    state.score = None
    state.today_score = None
    state.overridden = set()
    state.chat = []
    state.tasks = [
        {
            "id": t["id"],
            "name": t["name"],
            "priority": t["priority"],
            "deadline": None
            if t["due_in_days"] is None
            else (date.today() + timedelta(days=t["due_in_days"])).isoformat(),
        }
        for t in CONTENT["tasks"]
    ]


def reset():
    state.clear()
    start()


def override(task_id):
    state.overridden.add(task_id)


if "tasks" not in state:
    start()


def show_task(task, postponed=False):
    with st.container(border=True):
        left, right = st.columns([4, 1], vertical_alignment="center")
        left.markdown(f"**{task['name']}** :{PRIORITY_COLOR[task['priority']]}-badge[{task['priority']}]")
        if task["deadline"]:
            left.caption(f"📅 Due {task['deadline']}")
        if postponed:
            right.button("Do it anyway", key=f"o{task['id']}", on_click=override, args=(task["id"],))
            return
        if task["reason"]:
            left.caption(f"💡 {task['reason']}")
        with st.expander("Break it down"):
            steps = CONTENT["steps"].get(str(task["id"])) or [
                f"Start working on: {task['name']}",
                "Take a short break",
                "Review what you completed",
            ]
            for i, step in enumerate(steps[: zone_for(state.score)[2]]):
                st.checkbox(step, key=f"s{task['id']}-{i}")


st.title("🧠 Wizan")
st.markdown("**A study planner that fits your day to your mental energy.**")
note, button = st.columns([4, 1], vertical_alignment="center")
note.caption("Demo: sample data, with pre-written AI replies. The scoring and task rules match the Wizan backend.")
button.button("Reset demo", on_click=reset)

quiz_tab, plan_tab, chat_tab = st.tabs(["1. Morning check-in", "2. Today's plan", "3. Study chat"])

with quiz_tab:
    with st.form("quiz"):
        answers = [
            st.select_slider(q["question_text_en"], options=[1, 2, 3, 4, 5], value=3,
                             format_func=lambda v, labels=labels: labels[v - 1], key=q["id"])
            for q, labels in zip(QUESTIONS, OPTIONS)
        ]
        if st.form_submit_button("See my score", type="primary"):
            state.today_score = quiz_score(answers, QUESTIONS)
            state.score = total_score([state.today_score, *CONTENT["past_scores"]])
            state.overridden = set()

    if state.score is not None:
        zone, _, _ = zone_for(state.score)
        title, text = LOAD[zone]
        st.metric("Cognitive score", f"{state.score}/100")
        st.markdown(f"**{title}.** {text}")
        st.caption(
            f"Today's check-in scored {state.today_score}. The final score also counts the last four days "
            "of sample history and how regularly the student checks in."
        )
        st.info("Open **2. Today's plan** to see which tasks fit.")

with plan_tab:
    if state.score is None:
        st.info("Complete the morning check-in first.")
    else:
        st.info(CONTENT["briefings"]["en"][zone_for(state.score)[0]], icon="🧠")
        with st.form("add", clear_on_submit=True):
            name_col, priority_col, due_col, add_col = st.columns([4, 2, 2, 1], vertical_alignment="bottom")
            name = name_col.text_input("Add a task")
            priority = priority_col.selectbox("Priority", ["high", "medium", "low"], index=1)
            due = due_col.date_input("Due", value=None, min_value="today")
            if add_col.form_submit_button("Add") and name.strip():
                state.tasks.append({
                    "id": max((t["id"] for t in state.tasks), default=0) + 1,
                    "name": name.strip(),
                    "priority": priority,
                    "deadline": due.isoformat() if due else None,
                })
        allowed, postponed = plan_day(state.tasks, state.score)
        allowed += [t for t in postponed if t["id"] in state.overridden]
        postponed = [t for t in postponed if t["id"] not in state.overridden]
        st.subheader("✅ You can do today")
        for task in allowed:
            show_task(task)
        if postponed:
            st.subheader("⏳ Postponed to tomorrow")
            for task in postponed:
                show_task(task, postponed=True)

with chat_tab:
    st.caption("Sample course files: " + ", ".join(CONTENT["documents"]))
    prompts = ["What is Round Robin scheduling?", "What causes a deadlock?", "What is 3NF?"]
    pressed = [p for p, col in zip(prompts, st.columns(3)) if col.button(p)]  # draws all three
    question = st.chat_input("Ask about the course material") or next(iter(pressed), None)
    if question:
        hit = next((c for c in CONTENT["chat"] if re.search(c["match"], question, re.I)), None)
        state.chat.append(("user", question, []))
        state.chat.append(("assistant", hit["answer"], hit["sources"]) if hit else
                          ("assistant", CONTENT["chat_fallback"], []))
    for role, text, sources in state.chat:
        with st.chat_message(role):
            st.markdown(text)
            if sources:
                st.caption("Sources: " + ", ".join(f"{s['source']}, p. {s['page']}" for s in sources))
