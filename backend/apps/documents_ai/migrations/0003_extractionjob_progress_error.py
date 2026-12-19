from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("documents_ai", "0002_confidence_defaults_zero")]

    operations = [
        migrations.AddField(
            model_name="extractionjob",
            name="progress_percent",
            field=models.PositiveSmallIntegerField(default=0),
        ),
        migrations.AddField(
            model_name="extractionjob",
            name="error_message",
            field=models.TextField(blank=True),
        ),
    ]
