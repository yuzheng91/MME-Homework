"""
Project URLConf
"""
from django.contrib import admin
from django.urls import path

from analysis.views import submit_analysis, get_job, download_job_csv
from analysis.views import fasta_options, download_fasta
from reference.view_db import reference_from_db
from reference.views import protein_detail_qs  # ✅ 只匯入這支
from reference.views import protein_detail_qs, merge_epitope_overlap
from epitope.views import epitope
from query.views import query

urlpatterns = [
    path("admin/", admin.site.urls),

    # Analysis
    path("submit/", submit_analysis),
    path("api/fasta-options/", fasta_options),
    path("download/<str:filename>/", download_fasta),
    path("jobs/<uuid:job_id>/", get_job),
    path("jobs/<uuid:job_id>/download/", download_job_csv),

    # Reference（列表頁：直接從 DB 取）
    path("reference/<uuid:job_id>/from-db/", reference_from_db),

    # Reference Detail（一次回 protein + epitopes）
    path("api/reference/detail/", protein_detail_qs, name="protein-detail-qs"),
    path("api/reference/merge_overlap/", merge_epitope_overlap, name="merge-epitope-overlap"),

    # 其他
    path("epitope/<uuid:job_id>/epitope/", epitope),
    path("query/<uuid:job_id>/query/", query),
]
