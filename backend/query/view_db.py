# backend/query/view_db.py
import re
from django.http import JsonResponse
from django.db import connection
from analysis.models import AnalysisJob

def _parse_names(s, cap=1000):
    return [t.strip() for t in (s or "").split(",") if t.strip()][:cap]

def query_from_db(request, job_id):
    # 1) 先把 UUID → AnalysisJob 的整數主鍵（避免用 UUID 直接比對）
    try:
        job = AnalysisJob.objects.get(job_id=job_id)
    except AnalysisJob.DoesNotExist:
        return JsonResponse({"error": "job not found"}, status=404)

    names = _parse_names(request.GET.get("names"))
    params = [job.id]  # 第一個參數永遠是 job_id（int）

    where = "WHERE job_id = %s"
    if names:
        # 避免 SQL injection：使用佔位符
        placeholders = ", ".join(["%s"] * len(names))
        where += f" AND query_protein_name IN ({placeholders})"
        params.extend(names)

    sql = f"""
        SELECT
          query_protein_name,
          hit_human_protein_id_kind,
          MME_hit_sequence_count
        FROM query_summary
        {where}
        ORDER BY query_protein_name
        LIMIT 100000
    """

    with connection.cursor() as cur:
        cur.execute(sql, params)
        cols = [c[0] for c in cur.description]
        rows = [dict(zip(cols, r)) for r in cur.fetchall()]

    # 型別與空值處理（保險起見）
    for r in rows:
        r["query_protein_name"] = (r.get("query_protein_name") or "")
        for k in ("hit_human_protein_id_kind", "MME_hit_sequence_count"):
            v = r.get(k)
            r[k] = int(v) if v is not None else 0

    return JsonResponse(rows, safe=False, json_dumps_params={"ensure_ascii": False})
