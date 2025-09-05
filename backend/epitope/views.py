# backend/epitope/views.py
from django.http import JsonResponse
from analysis.models import AnalysisJob
import pandas as pd
import numpy as np

def epitope(request, job_id):
    try:
        job = AnalysisJob.objects.get(job_id=job_id)
    except AnalysisJob.DoesNotExist:
        return JsonResponse({"error": "job not found"}, status=404)
    df = pd.DataFrame(job.result)
    if df.empty:
        return JsonResponse({"error": "empty result"}, status=204)

    df["has_fully_or_partial"] = (
        (df["IEDB_human_positional_fully_contained"] > 0) |
        (df["IEDB_human_positional_partial_overlap"] > 0)
    ).astype(int)

    summary_df = (
        df.groupby("MME(query)", dropna=False)
        .agg(
            epitope_count=("MME(query)", "size"), 
            hit_human_protein_id_kind=("hit_human_protein_id", "nunique"),
            query_protein_name_kind=("query_protein_name", "nunique"),
            epitope_length=("MME(query)", lambda x: len(str(x.iloc[0])) if pd.notna(x.iloc[0]) else 0),
            IEDB_human_epitope_substring_count=("IEDB_human_epitope_substring_count", "first"),
        )
        .reset_index()
        .rename(columns={"MME(query)": "epitope"})
    )
    return JsonResponse(summary_df.to_dict(orient="records"), safe=False)

