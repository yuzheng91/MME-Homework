from django.db import models
from analysis.models import AnalysisJob

class EpitopeSummary(models.Model):
    job = models.ForeignKey(AnalysisJob, on_delete=models.CASCADE, related_name="epitope_summaries")
    epitope = models.CharField(max_length=255, db_index=True)
    epitope_count = models.IntegerField(default=0)
    hit_human_protein_id_kind = models.IntegerField(default=0)
    query_protein_name_kind = models.IntegerField(default=0)
    epitope_length = models.IntegerField(default=0)
    IEDB_human_epitope_substring_count = models.IntegerField(default=0)

    class Meta: 
        db_table = "epitope_summary"
        unique_together = ("job", "epitope")
