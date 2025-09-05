# backend/reference/view_db.py
import re
import pandas as pd
from django.http import JsonResponse
from django.views.decorators.http import require_GET
from django.db import transaction, connection
from analysis.models import AnalysisJob
from reference.models import ReferenceSummary

def _compute_and_store_summary(job):
    """
    從 AnalysisJob.result (JSON list) 計算彙總，寫入 reference_summary。
    （沿用你原本的邏輯不變，只改查詢那段為 SQL）
    """
    df = pd.DataFrame(job.result or [])
    if df.empty:
        with transaction.atomic():
            ReferenceSummary.objects.filter(job=job).delete()
        return []

    # 衍生欄位
    df["has_fully_or_partial"] = (
        (df["IEDB_human_positional_fully_contained"] > 0) |
        (df["IEDB_human_positional_partial_overlap"] > 0)
    ).astype(int)

    # groupby 彙總 → rename 成前端需要的欄位
    summary_df = df.groupby("hit_human_protein_id").agg({
        "query_protein_name": "nunique",
        "MME(hit)": "count",
        "IEDB_human_protein_data_count": "first",
        "IEDB_human_positional_fully_contained": lambda x: (x > 0).sum(),
        "has_fully_or_partial": "sum",
    }).reset_index().rename(columns={
        "query_protein_name": "kind_count",
        "MME(hit)": "epitope_count",
        "IEDB_human_protein_data_count": "IEDB_human_data_count",
        "IEDB_human_positional_fully_contained": "fully_contained_count",
        "has_fully_or_partial": "fully_or_partial_count",
    })

    cols = [
        "hit_human_protein_id",
        "kind_count",
        "epitope_count",
        "IEDB_human_data_count",
        "fully_contained_count",
        "fully_or_partial_count",
    ]
    out_df = summary_df[cols].copy()
    num_cols = [
        "kind_count", "epitope_count", "IEDB_human_data_count",
        "fully_contained_count", "fully_or_partial_count",
    ]
    out_df[num_cols] = out_df[num_cols].fillna(0).astype(int)
    out_df["hit_human_protein_id"] = out_df["hit_human_protein_id"].astype(str)

    records = out_df.to_dict(orient="records")

    # 先刪舊再寫新
    with transaction.atomic():
        ReferenceSummary.objects.filter(job=job).delete()
        objs = [ReferenceSummary(job=job, **r) for r in records]
        ReferenceSummary.objects.bulk_create(objs, batch_size=1000)

    return records


@require_GET
def reference_from_db(request, job_id):
    """
    列表頁 API（SQL 取數）：
    - 先確認有沒有 summary；沒有就現場計算一次
    - 用 raw SQL 讀 reference_summary（支援 ?ids= 逗號/空白分隔）
    """
    # 1) UUID → 取得 Job（拿 internal id 用於 SQL）
    try:
        job = AnalysisJob.objects.get(job_id=job_id)
    except AnalysisJob.DoesNotExist:
        return JsonResponse({"error": "job not found"}, status=404)

    # 2) 懶載入：若無資料就先計算寫入
    if not ReferenceSummary.objects.filter(job=job).exists():
        _compute_and_store_summary(job)

    # 3) 解析 ?ids=（可逗號或空白分隔）
    ids_param = (request.GET.get("ids") or "").strip()
    id_list = [x for x in re.split(r"[\s,]+", ids_param) if x] if ids_param else []

    # 4) raw SQL 查詢
    sql = """
        SELECT
            hit_human_protein_id,
            kind_count,
            epitope_count,
            IEDB_human_data_count,
            fully_contained_count,
            fully_or_partial_count
        FROM reference_summary
        WHERE job_id = %s
    """
    params = [job.id]  # 注意：子表存的是 internal int 主鍵

    if id_list:
        placeholders = ",".join(["%s"] * len(id_list))
        sql += f" AND hit_human_protein_id IN ({placeholders})"
        params.extend(id_list)

    sql += " ORDER BY hit_human_protein_id"

    with connection.cursor() as cur:
        cur.execute(sql, params)
        cols = [c[0] for c in cur.description]
        rows = [dict(zip(cols, r)) for r in cur.fetchall()]

    return JsonResponse(rows, safe=False, json_dumps_params={"ensure_ascii": False})
