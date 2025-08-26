# reference/view_db.py
from django.http import JsonResponse
from django.views.decorators.http import require_GET
from django.db import transaction
from analysis.models import AnalysisJob
from reference.models import ReferenceSummary
import pandas as pd
import re

def _compute_and_store_summary(job):
    """
    從 AnalysisJob.result (JSON list) 計算彙總，寫入 ReferenceSummary。
    回傳 list[dict]（同前端需要的欄位命名）。
    """
    df = pd.DataFrame(job.result or [])
    if df.empty:
        # 沒東西就確保把舊資料清掉
        with transaction.atomic():
            ReferenceSummary.objects.filter(job=job).delete()
        return []

    # 衍生欄位
    df["has_fully_or_partial"] = (
        (df["IEDB_human_positional_fully_contained"] > 0) |
        (df["IEDB_human_positional_partial_overlap"] > 0)
    ).astype(int)

    # groupby 彙總
    summary_df = df.groupby("hit_human_protein_id").agg({
        "query_protein_name": "nunique",
        "MME(hit)": "count",
        "IEDB_human_protein_data_count": "first",
        "IEDB_human_positional_fully_contained": lambda x: (x > 0).sum(),
        "has_fully_or_partial": "sum"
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
        "fully_contained_count", "fully_or_partial_count"
    ]
    out_df[num_cols] = out_df[num_cols].fillna(0).astype(int)
    out_df["hit_human_protein_id"] = out_df["hit_human_protein_id"].astype(str)

    records = out_df.to_dict(orient="records")

    # 先刪舊再寫新，確保一致
    with transaction.atomic():
        ReferenceSummary.objects.filter(job=job).delete()
        objs = [ReferenceSummary(job=job, **r) for r in records]
        ReferenceSummary.objects.bulk_create(objs, batch_size=1000)

    return records


@require_GET
def reference_from_db(request, job_id):
    """
    給 Reference 列表頁用：
    - 先查 DB，有資料就直接回
    - 沒資料則「懶載入」：從 AnalysisJob.result 即時計算並寫入，再回
    - 支援 ?ids=A,B,C 以逗號/空白分隔過濾多個 hit_human_protein_id
    """
    # 1) 取得 Job
    try:
        job = AnalysisJob.objects.get(job_id=job_id)
    except AnalysisJob.DoesNotExist:
        return JsonResponse({"error": "job not found"}, status=404)

    # 2) 確保有彙總資料：若無就現場計算一次
    if not ReferenceSummary.objects.filter(job=job).exists():
        _compute_and_store_summary(job)

    # 3) 查詢 + 過濾 ids（可傳「空白或逗號分隔」）
    ids_param = (request.GET.get("ids") or "").strip()
    id_list = []
    if ids_param:
        id_list = [x for x in re.split(r"[\s,]+", ids_param) if x]

    qs = ReferenceSummary.objects.filter(job=job)
    if id_list:
        qs = qs.filter(hit_human_protein_id__in=id_list)

    rows = list(qs.values(
        "hit_human_protein_id",
        "kind_count",
        "epitope_count",
        "IEDB_human_data_count",
        "fully_contained_count",
        "fully_or_partial_count",
    ).order_by("hit_human_protein_id"))

    return JsonResponse(rows, safe=False, json_dumps_params={"ensure_ascii": False})
