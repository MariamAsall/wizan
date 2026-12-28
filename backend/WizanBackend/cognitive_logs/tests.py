from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from quiz.models import QuizQuestion


class SubmitQuizTests(TestCase):
    def setUp(self):
        self.energy = self.question("How is your energy?")
        self.stress = self.question("How stressed do you feel?", is_reversed=True)

    def question(self, text, **kwargs):
        return QuizQuestion.objects.create(
            question_text_en=text, question_text_ar=text, question_type="scale_1_5", **kwargs
        )

    def score(self, username, energy, stress):
        user = get_user_model().objects.create_user(
            username=username, email=f"{username}@example.com", password="x"
        )
        client = APIClient()
        client.force_authenticate(user)
        response = client.post(
            "/api/submit-quiz/",
            {"answers": [
                {"question_id": str(self.energy.id), "answer": energy},
                {"question_id": str(self.stress.id), "answer": stress},
            ]},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        return response.data["score"]

    def test_high_stress_lowers_the_score(self):
        self.assertEqual(self.score("calm", energy=5, stress=1), 100)
        self.assertEqual(self.score("overwhelmed", energy=5, stress=5), 60)

    def test_first_time_user_can_skip_the_quiz(self):
        user = get_user_model().objects.create_user(
            username="new", email="new@example.com", password="x"
        )
        client = APIClient()
        client.force_authenticate(user)
        response = client.post("/api/skip/")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["final_score"], 50)
