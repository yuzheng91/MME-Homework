# backend/epitope/view_db.py
from django.http import JsonResponse
from django.views.decorators.http import require_GET
from django.db import transaction, connection
from analysis.models import AnalysisJob
from epitope.models import EpitopeSummary
import pandas as pd

def _compute_and_store_epitope_summary(job):
    """
    從 AnalysisJob.result (JSON list) 計算 epitope_summary 並寫入 DB。
    回傳 list[dict]（欄位與 EpitopeSummary 對齊）。
    """
    df = pd.DataFrame(job.result or [])
    if df.empty:
        with transaction.atomic():
            EpitopeSummary.objects.filter(job=job).delete()
        return []

    # 先把 MME(query) 攤平成我們要的欄位名 epitope（避免之後 rename 出現大小寫不一致）
    if "MME(query)" in df.columns:
        df = df.rename(columns={"MME(query)": "epitope"})
    else:
        # 若你的 result 本來就叫 epitope，這段自然略過
        pass

    # 你的 views 裡也有這個衍生欄位，保留（雖然本段聚合沒有直接用到）
    # 可以視前端需求決定要不要後續存進 summary 表
    if "IEDB_human_positional_fully_contained" in df.columns and "IEDB_human_positional_partial_overlap" in df.columns:
        df["has_fully_or_partial"] = (
            (df["IEDB_human_positional_fully_contained"] > 0) |
            (df["IEDB_human_positional_partial_overlap"] > 0)
        ).astype(int)

    # 聚合：欄位命名對齊 EpitopeSummary model
    summary_df = (
        df.groupby("epitope", dropna=False)
          .agg(
              epitope_count=("epitope", "size"),
              hit_human_protein_id_kind=("hit_human_protein_id", "nunique"),
              query_protein_name_kind=("query_protein_name", "nunique"),
              epitope_length=("epitope", lambda x: len(str(x.iloc[0])) if pd.notna(x.iloc[0]) else 0),
              IEDB_human_epitope_substring_count=("IEDB_human_epitope_substring_count", "first"),
          )
          .reset_index()
    )

    # 型別/NaN 清理
    summary_df["epitope"] = summary_df["epitope"].fillna("").astype(str)
    for c in [
        "epitope_count",
        "hit_human_protein_id_kind",
        "query_protein_name_kind",
        "epitope_length",
        "IEDB_human_epitope_substring_count",
    ]:
        summary_df[c] = pd.to_numeric(summary_df[c], errors="coerce").fillna(0).astype(int)

    records = summary_df.to_dict(orient="records")

    # 同一個 job 先清再寫，與 query 邏輯一致
    with transaction.atomic():
        EpitopeSummary.objects.filter(job=job).delete()
        EpitopeSummary.objects.bulk_create(
            [EpitopeSummary(job=job, **row) for row in records],
            batch_size=1000
        )
    return records


@require_GET
def epitope_from_db(request, job_id):
    """
    懶載入：DB 沒有就計算並寫；支援用 ?epitopes=A,B,C 過濾；回傳 JSON。
    """
    job = AnalysisJob.objects.get(job_id=job_id)

    # 懶載入（跟 query 的作法一致）
    if not EpitopeSummary.objects.filter(job=job).exists():
        _compute_and_store_epitope_summary(job)

    # 解析查詢參數（用逗號分隔）
    names_param = (request.GET.get("epitopes") or "").strip()
    names = [t.strip() for t in names_param.split(",") if t.strip()]

    base_sql = """
      SELECT epitope, epitope_count, hit_human_protein_id_kind,
             query_protein_name_kind, epitope_length, IEDB_human_epitope_substring_count
      FROM epitope_summary
      WHERE job_id = %s
    """
    params = [job.id]

    if names:
        placeholders = ",".join(["%s"] * len(names))
        base_sql += f" AND epitope IN ({placeholders})"
        params += names

    base_sql += " ORDER BY epitope"

    with connection.cursor() as cur:
        cur.execute(base_sql, params)
        cols = [c[0] for c in cur.description]
        rows = [dict(zip(cols, r)) for r in cur.fetchall()]

    return JsonResponse(rows, safe=False, json_dumps_params={"ensure_ascii": False})
