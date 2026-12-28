from django.db import migrations, models


def mark_stress_questions(apps, schema_editor):
    """Existing stress questions are answered from calm (1) to overwhelmed (5)."""
    QuizQuestion = apps.get_model("quiz", "QuizQuestion")
    QuizQuestion.objects.filter(
        question_type="scale_1_5", question_text_en__icontains="stress"
    ).update(is_reversed=True)


class Migration(migrations.Migration):

    dependencies = [
        ("quiz", "0002_rename_question_text_quizquestion_question_text_en_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="quizquestion",
            name="is_reversed",
            field=models.BooleanField(
                default=False,
                help_text="Turn on when a high answer means lower capacity, such as stress.",
            ),
        ),
        migrations.RunPython(mark_stress_questions, migrations.RunPython.noop),
    ]
