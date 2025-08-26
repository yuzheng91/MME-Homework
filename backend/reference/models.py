# reference/models.py
from django.db import models
from analysis.models import AnalysisJob

class ReferenceSummary(models.Model):
    job = models.ForeignKey(AnalysisJob, on_delete=models.CASCADE, related_name="reference_summaries", db_index=True)
    hit_human_protein_id = models.CharField(max_length=50, db_index=True)
    kind_count = models.IntegerField()
    epitope_count = models.IntegerField()
    IEDB_human_data_count = models.IntegerField()
    fully_contained_count = models.IntegerField()
    fully_or_partial_count = models.IntegerField()
    class Meta:
        db_table = "reference_summary"
        unique_together = [("job", "hit_human_protein_id")]
        indexes = [models.Index(fields=["job", "hit_human_protein_id"])]

class ProteinAnnotation(models.Model):
    uniprot_protein = models.CharField(max_length=64, db_index=True)   # UniProt_protein
    gene_description = models.TextField(blank=True, default="")
    gene_hgnc = models.CharField(max_length=64, blank=True, default="")
    ensembl = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        db_table = "protein_annotation"

class IEDBCorrect(models.Model):
    iedb_iri = models.CharField(max_length=255,primary_key=True)  # 或 CharField，視你的型別
    iedb_human_protein_id = models.CharField(max_length=64, db_index=True)
    iedb_epitope = models.CharField(max_length=64)
    iedb_start = models.IntegerField()
    iedb_end = models.IntegerField()
    molecule_parent = models.CharField(max_length=255)
    molecule_parent_iri = models.CharField(max_length=255)
    source_organism = models.CharField(max_length=64)

    class Meta:
        db_table = "IEDB_correct"
        indexes = [
            models.Index(fields=['iedb_human_protein_id']),
            # models.Index(fields=['iedb_human_protein_id', 'iedb_start']),  # 選配
        ]