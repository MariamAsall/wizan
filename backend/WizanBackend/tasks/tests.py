from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Task

TEST_SETTINGS = {
    "CHANNEL_LAYERS": {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}},
    "RATELIMIT_ENABLE": False,
}


@override_settings(**TEST_SETTINGS)
class PlanMyDayTests(TestCase):
    """The LLM is replaced, so these cover our own rules only."""

    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="student", email="student@example.com", password="x"
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        for name in ("One", "Two", "Three", "Four"):
            Task.objects.create(user=self.user, name=name)

        for target in (
            "ai.task_regulator_agent.safe_llm_call",
            "ai.memory_manager.safe_llm_call",
            "ai.agents.planning_agent.safe_llm_call",
        ):
            patcher = patch(target, return_value="Here is your plan.")
            patcher.start()
            self.addCleanup(patcher.stop)

    def plan(self):
        return self.client.post("/api/tasks/regulate/")

    def test_new_user_can_plan_before_any_check_in(self):
        response = self.plan()
        self.assertEqual(response.status_code, 200)
        # No score yet means the neutral score of 50: three tasks allowed.
        self.assertEqual(len(response.data["allowed_tasks"]), 3)
        self.assertEqual(len(response.data["postponed_tasks"]), 1)

    def test_day_can_be_planned_twice_but_not_three_times(self):
        self.assertEqual(self.plan().data["reply"], "Here is your plan.")
        self.assertEqual(self.plan().data["reply"], "Here is your plan.")
        self.assertIn("already planned your day twice", self.plan().data["reply"])

    def test_failed_plan_does_not_use_up_the_limit(self):
        self.client.raise_request_exception = False
        with patch("tasks.views.run_planning_agent", side_effect=RuntimeError):
            for _ in range(2):
                self.assertEqual(self.plan().status_code, 500)
        self.assertEqual(self.plan().data["reply"], "Here is your plan.")
