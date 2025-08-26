from django.http import JsonResponse
from django.views.decorators.http import require_GET
from django.db import connection
from django.conf import settings
import pandas as pd
import os
import traceback
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
import json

# 在 settings.py 設定：IEDB_FILE_PATH = r"D:\path\to\IEDB_human_correct.csv"（或 .parquet）
IEDB_FILE_PATH = getattr(settings, "IEDB_FILE_PATH", None)

def _fetchone_dict(cur):
    row = cur.fetchone()
    if not row:
        return None
    cols = [c[0] for c in cur.description]
    return dict(zip(cols, row))

def _fetchall_dicts(cur):
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]

@require_GET
def protein_detail_qs(request):
    uniprot = request.GET.get("human_protein_id")
    debug = request.GET.get("debug") == "1"
    if not uniprot:
        return JsonResponse({"error": "human_protein_id is required."}, status=400)

    out = {"protein": None, "epitopes": []}

    # 1) protein_annotation（如果還要用 DB 的話）
    try:
        with connection.cursor() as cur:
            cur.execute("""
                SELECT uniprot_protein, gene_description, gene_hgnc, ensembl
                FROM protein_annotation
                WHERE uniprot_protein = %s
            """, [uniprot])
            out["protein"] = _fetchone_dict(cur)
    except Exception as e:
        if debug:
            return JsonResponse({
                "error": f"protein_annotation query failed: {e}",
                "trace": traceback.format_exc()
            }, status=500)
        return JsonResponse({"error": "protein_annotation query failed"}, status=500)

    # 2) IEDB（讀檔）
    # 2) IEDB（只讀檔案，不查 DB）
    try:
        # 2.1 取得檔案路徑
        # 與 views.py 同資料夾
        BASE_DIR = os.path.dirname(os.path.abspath(__file__))
        IEDB_FILE_PATH = os.path.join(BASE_DIR, "IEDB_human_correct.csv")

        if not os.path.exists(IEDB_FILE_PATH):
            # 不讓整個 view 掛掉；指出是第二段錯誤
            raise FileNotFoundError(f"IEDB file not found: {IEDB_FILE_PATH}")

        # 2.2 欄位對應：檔案 → 前端鍵名
        COLMAP = {
            "IEDB IRI": "iedb_iri",
            "Name": "iedb_epitope",
            "Starting Position": "iedb_start",
            "Ending Position": "iedb_end",
            "Molecule Parent": "molecule_parent",
            "Molecule Parent IRI": "molecule_parent_iri",
            "Source Organism": "source_organism",
            "UniProt_ID": "iedb_human_protein_id",
        }
        USECOLS = list(COLMAP.keys())
        OUT_KEYS = list(COLMAP.values())
        FILTER_COL = "UniProt_ID"

        # 2.3 讀檔（一次讀完整檔）
        try:
            df = pd.read_csv(
                IEDB_FILE_PATH,
                usecols=USECOLS,
                encoding="utf-8",   # 如遇解碼錯誤，改成 "utf-8-sig" 或系統編碼
                dtype=str,          # 先以字串讀，避免 NaN 型別地雷
            )
        except ValueError as ve:
            # 常見：usecols 裏有不存在的欄位
            # 幫你看實際表頭以便修正
            sample_header = list(pd.read_csv(IEDB_FILE_PATH, nrows=0, encoding="utf-8", dtype=str).columns)
            raise ValueError(f"usecols mismatch. current header = {sample_header}") from ve

        # 2.4 篩選（大小寫無關；如無此需求，可改回 ==）
        mask = df[FILTER_COL].str.upper() == uniprot.upper()
        sub = df[mask]

        # 2.5 重新命名 → 清理型別 → 排序 → 輸出
        if not sub.empty:
            sub = sub.rename(columns=COLMAP)

            # 將 start/end 轉成數值，便於排序與前端正確排序
            sub["iedb_start"] = pd.to_numeric(sub["iedb_start"], errors="coerce")
            sub["iedb_end"]   = pd.to_numeric(sub["iedb_end"], errors="coerce")

            sub = sub.sort_values("iedb_start", na_position="last")
            out["epitopes"] = sub[OUT_KEYS].to_dict(orient="records")
        else:
            out["epitopes"] = []

    except Exception as e:
        # 第二段出錯時，不要吞掉第一段資料；把錯誤描述回傳（debug=1 回 trace）
        payload = {"error": f"IEDB file query failed: {e}"}
        if debug:
            payload.update({
                "trace": traceback.format_exc(),
                "iedb_path": IEDB_FILE_PATH if 'IEDB_FILE_PATH' in locals() else None,
            })
        # 你可以選擇：直接回 200 並帶上 protein 與空 epitopes + error 給前端識別
        return JsonResponse({**out, **payload}, status=500 if not debug else 200, json_dumps_params={"ensure_ascii": False})


    # ✅ 最後一定要回傳
    return JsonResponse(out, safe=False, json_dumps_params={"ensure_ascii": False})


def _interval_relation(a1, a2, b1, b2):
    """
    位置視為 1-based 且 inclusive（含頭含尾）
    回傳：exact match / IEDB covers MME / MME covers IEDB / partial overlap / no overlap / unknown
    """
    try:
        a1 = int(a1) if a1 is not None else None
        a2 = int(a2) if a2 is not None else None
        b1 = int(b1) if b1 is not None else None
        b2 = int(b2) if b2 is not None else None
    except Exception:
        return "unknown"

    if None in (a1, a2, b1, b2):
        return "unknown"

    overlap = max(0, min(a2, b2) - max(a1, b1) + 1)
    if overlap == 0:
        return "no overlap"
    if a1 == b1 and a2 == b2:
        return "exact match"
    if a1 <= b1 and a2 >= b2:
        return "IEDB covers MME"
    if b1 <= a1 and b2 >= a2:
        return "MME covers IEDB"
    return "partial overlap"

@csrf_exempt
@require_http_methods(["POST"])
def merge_epitope_overlap(request):
    """
    POST /api/reference/merge_overlap/
    body(JSON):
    {
      "perfect_rows": [...],   # Perfect Match 的結果（陣列）
      "iedb_rows": [...],      # 第二張 IEDB 表的結果（陣列）
      "human_protein_id": "A0A0C4DH27",   # 可選，用來過濾
      "include_no_overlap": false         # 可選，是否也輸出不重疊的 pair
    }
    回傳：第三張表的列陣列
    """
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except Exception:
        return JsonResponse({"error": "Invalid JSON body"}, status=400)

    perfect_rows = payload.get("perfect_rows") or []
    iedb_rows = payload.get("iedb_rows") or []
    human_protein_id = (payload.get("human_protein_id") or "").strip()
    include_no_overlap = bool(payload.get("include_no_overlap", False))

    # 欄位擷取器（容忍你不同表頭）
    def get_pm(r):
        return {
            "mme": r.get("MME(hit)"),
            "s": r.get("MME(hit)_start"),
            "e": r.get("MME(hit)_end"),
            "uniprot": (r.get("hit_human_protein_id") or "").upper(),
        }

    def get_iedb(r):
        # IEDB 第二張表：參考你現有的 ReferenceDetail.jsx 欄位命名（iedb_iri/epitope/start/end…） :contentReference[oaicite:1]{index=1}
        return {
            "iri": r.get("iedb_iri") or r.get("IEDB IRI") or r.get("IEDB_IRI"),
            "epitope": r.get("iedb_epitope") or r.get("Epitope") or r.get("IEDB_epitope"),
            "start": r.get("iedb_start") or r.get("Start") or r.get("IEDB_start"),
            "end": r.get("iedb_end") or r.get("End") or r.get("IEDB_end"),
            "uniprot": (r.get("iedb_human_protein_id") or r.get("UniProt (human)") or "").upper(),
        }

    # 可選：先依 human_protein_id 過濾 Perfect Match（和你前端做法一致） :contentReference[oaicite:2]{index=2}
    if human_protein_id:
        hp = human_protein_id.upper()
        perfect_rows = [r for r in perfect_rows if (r.get("hit_human_protein_id") or "").upper() == hp]

    out = []
    for pm_raw in perfect_rows:
        pm = get_pm(pm_raw)
        for i_raw in iedb_rows:
            i = get_iedb(i_raw)
            if pm["uniprot"] and i["uniprot"] and pm["uniprot"] != i["uniprot"]:
                continue
            rel = _interval_relation(i["start"], i["end"], pm["s"], pm["e"])
            if not include_no_overlap and rel == "no overlap":
                continue
            out.append({
                "IEDB_IRI": i["iri"],
                "IEDB_human_protein_id": i["uniprot"],
                "IEDB_epitope": i["epitope"],
                "IEDB_start": int(i["start"]) if str(i["start"]).isdigit() else i["start"],
                "IEDB_end": int(i["end"]) if str(i["end"]).isdigit() else i["end"],
                "MME(hit)": pm["mme"],
                "MME(hit)_start": int(pm["s"]) if str(pm["s"]).isdigit() else pm["s"],
                "MME(hit)_end": int(pm["e"]) if str(pm["e"]).isdigit() else pm["e"],
                "position_relationship": rel,
            })

    return JsonResponse(out, safe=False, json_dumps_params={"ensure_ascii": False})
