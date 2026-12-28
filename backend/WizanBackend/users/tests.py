from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient


class PasswordResetTests(TestCase):
    @override_settings(FRONTEND_URL="https://wizan.example.com")
    def test_reset_link_points_to_the_configured_frontend(self):
        get_user_model().objects.create_user(
            username="student", email="student@example.com", password="x"
        )
        mail.outbox.clear()  # drop the welcome email
        response = APIClient().post(
            "/api/auth/password/reset/", {"email": "student@example.com"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("https://wizan.example.com/reset-password?token=", mail.outbox[0].body)
