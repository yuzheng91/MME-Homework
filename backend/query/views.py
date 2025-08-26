# backend/query/views.py
from django.http import JsonResponse
from analysis.models import AnalysisJob
import pandas as pd
import numpy as np

def query(request, job_id):
    try:
        job = AnalysisJob.objects.get(job_id=job_id)
    except AnalysisJob.DoesNotExist:
        return JsonResponse({"error": "job not found"}, status=404)
    df = pd.DataFrame(job.result)
    if df.empty:
        return JsonResponse({"error": "empty result"}, status=204)

    summary_df = (
        df.groupby("query_protein_name", dropna=False)
        .agg(
            hit_human_protein_id_kind=("hit_human_protein_id", "nunique"),
            MME_hit_sequence_count=("query_protein_name", "count"),
        )
        .reset_index()
        .rename(columns={"query_protein_name": "query_protein_name"})
    )
    return JsonResponse(summary_df.to_dict(orient="records"), safe=False)