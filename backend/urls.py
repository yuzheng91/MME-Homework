"""
Project URLConf
"""
from django.contrib import admin
from django.urls import path

from analysis.views import submit_analysis, get_job, download_job_csv
from analysis.views import fasta_options, download_fasta
from reference.view_db import reference_from_db
from reference.views import protein_detail_qs, merge_epitope_overlap
from epitope.views import epitope
from epitope.view_db import epitope_from_db
from query.views import query
from query.view_db import query_from_db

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
    path("epitope/<uuid:job_id>/db/", epitope_from_db),
    path("query/<uuid:job_id>/query/", query),
    path("query/<uuid:job_id>/db/", query_from_db)
]
