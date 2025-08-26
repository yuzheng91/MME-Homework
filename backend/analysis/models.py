# analysis/models.py
import uuid
from django.conf import settings
from django.db import models

class AnalysisJob(models.Model):
    job_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, db_index=True)
    user   = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    params = models.JSONField()            # k、source、reference_file…等
    status = models.CharField(max_length=20, default="done")  # running/done/failed
    result = models.JSONField()            # 分析結果(list[dict])；或之後換 FileField
    email = models.EmailField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return str(self.job_id)
