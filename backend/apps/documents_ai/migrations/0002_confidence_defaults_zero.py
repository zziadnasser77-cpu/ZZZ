from decimal import Decimal

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("documents_ai", "0001_initial"),
    ]

    operations = [
        migrations.AlterField(
            model_name="extractionjob",
            name="confidence_score",
            field=models.DecimalField(decimal_places=3, default=Decimal("0"), max_digits=4),
        ),
        migrations.AlterField(
            model_name="extractionfield",
            name="confidence",
            field=models.DecimalField(decimal_places=3, default=Decimal("0"), max_digits=4),
        ),
    ]
