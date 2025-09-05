# query/view_db.py
from django.http import JsonResponse
from django.views.decorators.http import require_GET
from django.db import transaction, connection
from analysis.models import AnalysisJob
from query.models import QuerySummary  # 你現有的 model
import pandas as pd
import re

def _compute_and_store_query_summary(job):
    """
    從 AnalysisJob.result (JSON list) 計算 query_summary 並寫入 DB。
    回傳 list[dict]（欄位要和前端顯示一致）。
    """
    df = pd.DataFrame(job.result or [])
    if df.empty:
        with transaction.atomic():
            QuerySummary.objects.filter(job=job).delete()
        return []

    # 這裡依你的欄位命名調整
    # kind = 同一 human_id 的不同 query_protein_name 數量？（你若要另一種定義可改）
    grouped = (
        df.groupby("query_protein_name", dropna=False)
          .agg(
              hit_human_protein_id_kind=("hit_human_protein_id", "nunique"),
              MME_hit_sequence_count=("query_protein_name", "count"),
          )
          .reset_index()
    )

    records = grouped.to_dict(orient="records")

    with transaction.atomic():
        QuerySummary.objects.filter(job=job).delete()
        objs = [QuerySummary(job=job, **r) for r in records]
        QuerySummary.objects.bulk_create(objs, batch_size=1000)

    return records

@require_GET
def query_from_db(request, job_id):
    # 先用 ORM 找到 job（UUID → 物件），保持不變
    job = AnalysisJob.objects.get(job_id=job_id)

    # 懶載入：若無資料先計算並寫入（保留你現有邏輯）
    if not QuerySummary.objects.filter(job=job).exists():
        _compute_and_store_query_summary(job)

    names_param = (request.GET.get("names") or "").strip()
    names = [t.strip() for t in names_param.split(",") if t.strip()]

    base_sql = """
      SELECT query_protein_name, hit_human_protein_id_kind, MME_hit_sequence_count
      FROM query_summary
      WHERE job_id = %s
    """
    params = [job.id]

    if names:
        placeholders = ",".join(["%s"] * len(names))
        base_sql += f" AND query_protein_name IN ({placeholders})"
        params += names

    base_sql += " ORDER BY query_protein_name"

    with connection.cursor() as cur:
        cur.execute(base_sql, params)
        cols = [c[0] for c in cur.description]
        rows = [dict(zip(cols, r)) for r in cur.fetchall()]

    return JsonResponse(rows, safe=False, json_dumps_params={"ensure_ascii": False})