# Wizan (وِزان)

**A study planner that fits your day to your mental energy.**

Students take a short morning check-in, get a cognitive score from 0 to 100, and Wizan uses that score to decide which tasks fit today, how to break them down, and what tone the AI should use. The interface works in English and Arabic, with full right-to-left support.

### [▶ Try the live demo](https://mariamasall.github.io/wizan/)

No account needed: open the link and select **Enter the demo**. The demo runs entirely in your browser with sample data. The scoring and task rules match the backend, and the AI replies are pre-written examples.

![Wizan landing page](docs/screenshots/landing.png)

## Screenshots

| Morning check-in | Cognitive score |
|---|---|
| ![Check-in question about sleep quality](docs/screenshots/quiz.png) | ![Score of 56 out of 100 with allowed task types](docs/screenshots/result.png) |
| **Today's plan, with task steps** | **Dashboard** |
| ![Allowed tasks, one broken into steps](docs/screenshots/plan.png) | ![Dashboard with progress and AI briefing](docs/screenshots/dashboard.png) |
| **Study chat with page references** | **Arabic, right to left** |
| ![Study chat answering a question about Round Robin](docs/screenshots/chat.png) | ![Dashboard in Arabic](docs/screenshots/dashboard-ar.png) |

Screenshots come from the demo build.

## The problem

Most productivity tools assume you have the same energy every day. Sleep, stress and workload say otherwise, so students overcommit on hard days and lose good ones. Wizan measures capacity first and plans second.

## Features

- **Cognitive score.** A six-question check-in is combined with a weighted seven-day history and usage consistency. The quiz counts for 80% at first and 50% once a week of data exists.
- **Task regulation.** Tasks are allowed or postponed by score, priority and deadline: up to 1, 3 or 5 tasks on high-, medium- and low-load days. Students can override a postponed task.
- **AI planning.** Agents write a daily briefing, explain the plan, and break a task into 3 to 7 steps in a gentle, calm or energetic tone.
- **Study chat (RAG).** Upload course PDFs and ask questions. Answers use only the retrieved passages and list their source file and approximate page.
- **Voice tasks.** Record a task in Arabic and Wizan extracts its name, priority and deadline.
- **Accounts and reminders.** JWT and Google sign-in, in-app notifications, and email for score summaries and password resets.

## Architecture

```mermaid
flowchart LR
    UI["React + Vite<br/>English / Arabic"] -->|REST + JWT| API["Django REST Framework"]
    API --> Guard["Rate limits and<br/>prompt-injection checks"]
    Guard --> Agents["AI agents<br/>briefing, regulation, planning,<br/>steps, study chat"]
    Agents --> Breaker["Circuit breaker"]
    Breaker --> LLM["LLM gateway<br/>primary + fallback model"]
    LLM --> PII["PII filter"]
    PII --> UI
    API --> DB[("PostgreSQL<br/>+ pgvector")]
    API --> Queue["Celery + Redis"]
    Queue -->|"chunk + embed PDFs"| DB
```

Design choices worth noting:

- **Rules decide, the model explains.** Task selection is plain Python, so it is predictable and testable. The LLM only writes the explanation.
- **Failure handling.** After three consecutive failures, a circuit breaker skips the primary model for 60 seconds and uses the fallback.
- **Safety on both sides.** Requests and uploaded PDFs are scanned for prompt injection, and AI output is filtered for personal data.

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, shadcn/ui, i18next |
| Backend | Python 3.12, Django 6, Django REST Framework, SimpleJWT |
| AI | LLM gateway (Claude Sonnet, with Claude Haiku as fallback, by default), Gemini embeddings and transcription, Groq Whisper as transcription fallback |
| Data | PostgreSQL, pgvector |
| Background jobs | Celery, Redis |
| Safety | django-ratelimit, Microsoft Presidio, custom injection detectors |
| Monitoring and tests | Sentry, pytest |
| Delivery | Docker Compose, GitHub Actions |

## Project structure

```
wizan/
├── backend/WizanBackend/
│   ├── ai/               # agents, scoring, LLM client, guardrails, tests
│   ├── cognitive_logs/   # check-in submission, scores, briefing
│   ├── documents/        # PDF ingestion, retrieval, study chat
│   ├── tasks/            # tasks, regulation, steps, voice tasks
│   ├── voice_logs/       # transcription and voice plans
│   ├── quiz/  users/  notifications/  emails/  feedback/  audit_logs/
│   └── WizanBackend/     # settings, URLs, Celery
├── streamlit_demo/       # Streamlit page that shows the demo
├── frontend/src/
│   ├── pages/  components/  layouts/  locales/  api/
│   └── demo/             # in-browser backend for the demo build
└── docker-compose.yml    # backend, Redis, Celery worker and beat
```

## Run it locally

### Demo only (no keys or database)

Needs Node.js 22.

```bash
git clone https://github.com/MariamAsall/wizan.git
cd wizan/frontend
npm ci
npm run dev:demo
```

### Streamlit demo

A small Streamlit page that shows the GitHub Pages demo, for hosting it on Streamlit.

```bash
pip install -r streamlit_demo/requirements.txt
streamlit run streamlit_demo/app.py
```

To host it on Streamlit Community Cloud, create an app at [share.streamlit.io](https://share.streamlit.io) from this repository, with `main` as the branch and `streamlit_demo/app.py` as the main file. Apps sleep after 12 hours without visitors. To have GitHub Actions visit the app every 8 hours, add a repository variable named `STREAMLIT_URL` with the app's address.

### Full stack

Needs Docker, Node.js 22, a PostgreSQL database with the `vector` extension enabled (Supabase works), and the API keys below.

1. Create `backend/.env` with the variables from the next section.
2. Start the backend, Redis and Celery from the project root, then create the tables and an admin user:

   ```bash
   docker compose up --build -d
   docker compose exec backend python -m spacy download en_core_web_sm
   docker compose exec backend python manage.py migrate
   docker compose exec backend python manage.py createsuperuser
   ```

3. Open `http://localhost:8000/admin/` and add the six check-in questions of type "Scale 1-5", in this order: hours of sleep, sleep quality, stress, energy, focus, mood. For the stress question, also turn on **Is reversed**, so that high stress lowers the score. The repository does not include them.
4. Start the frontend and open `http://localhost:5173`:

   ```bash
   cd frontend
   cp .env.example .env
   npm ci
   npm run dev
   ```

API documentation is at `http://localhost:8000/api/schema/` (OpenAPI).

### Tests

```bash
cd backend/WizanBackend
pip install -r requirements.txt pytest
python -m pytest ai/tests
python manage.py test    # needs the database settings
```

## Environment variables

| Variable | Used for |
|---|---|
| `DJANGO_SECRET_KEY` | Signs logins. Use a long random value and keep it private |
| `DJANGO_DEBUG` | Set to `true` only on your own computer |
| `DJANGO_ALLOWED_HOSTS`, `FRONTEND_URL` | When hosted: the backend host names and the frontend address |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | PostgreSQL connection |
| `SBG_API_KEY`, `SBG_BASE_URL` | LLM gateway (required at startup) |
| `SBG_PRIMARY_MODEL_ID`, `SBG_FALLBACK_MODEL_ID` | Optional model overrides |
| `GEMINI_API_KEY` | Embeddings and transcription |
| `GROQ_API_KEY` | Transcription fallback |
| `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND` | Optional, default to the Compose Redis |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | Gmail account that sends email |
| `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID` | Frontend: API address and Google sign-in (`frontend/.env`) |

## Team

| Member | Role | Ownership Area |
|---|---|---|
| **Mariam Asal** | Project Lead - Full Stack Developer | Contributed across frontend, backend, database, and AI features |
| **Mohamed Khaled** | Full Stack Developer | Contributed across frontend, backend, database, and AI features |
| **Nada Ayman** | Full Stack Developer | Contributed across frontend, backend, database, and AI features |
| **Mariam** | Full Stack Developer | Contributed across frontend, backend, database, and AI features |
| **Aml Osama** | Full Stack Developer | Contributed across frontend, backend, database, and AI features |
| **Ahmed Samy** | Full Stack Developer | Contributed across frontend, backend, database, and AI features |

## License

Built as a capstone project at the Information Technology Institute (ITI). The team has not chosen a license yet.
