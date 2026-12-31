from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0006_userprofile_preferred_language"),
    ]

    operations = [
        migrations.AddField(
            model_name="userprofile",
            name="password_version",
            field=models.PositiveBigIntegerField(default=0),
        ),
    ]
