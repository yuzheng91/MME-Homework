# backend/query/models.py
from django.db import models
from analysis.models import AnalysisJob

class QuerySummary(models.Model):
    job = models.ForeignKey(AnalysisJob, on_delete=models.CASCADE, related_name="query_summaries")
    query_protein_name = models.CharField(max_length=255, db_index=True)
    hit_human_protein_id_kind = models.IntegerField(default=0)
    MME_hit_sequence_count = models.IntegerField(default=0)

    class Meta:
        db_table = "query_summary"
        unique_together = ("job", "query_protein_name")
