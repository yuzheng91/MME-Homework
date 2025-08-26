from django.shortcuts import render
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.core.mail import send_mail
from django.conf import settings
import os
import sys

sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'code'))

from django.http import FileResponse, HttpResponseNotFound, JsonResponse
from .models import AnalysisJob
from django.shortcuts import get_object_or_404
import pandas as pd
import numpy as np
import csv
from hw1 import perfect_match
from hw6 import analyze_protein_match

from pathlib import Path
from hw1 import perfect_match
from hw6 import analyze_protein_match
# Create your views here.

@csrf_exempt
def submit_analysis(request):
    if request.method == 'POST':
        fasta_file = request.FILES.get('fasta_file')
        fasta_text = request.POST.get('fasta_text')
        source = request.POST.get("source")
        reference_file = request.POST.get('reference_file')
        k = int(request.POST.get('k', 6))
        email = request.POST.get("email") or None

        ref_path = Path('backend/code/fasta_library') / reference_file
        if not ref_path.exists():
            return JsonResponse({'error': 'fasta file is not exist'}, status=400)
        Path('backend/code/human_20663.fasta').write_text(ref_path.read_text())
        
        input_path = Path('backend/code/input_seqs.fasta')
        if fasta_file:
            with open(input_path, 'wb') as f:
                for chunk in fasta_file.chunks():
                    f.write(chunk)
        elif fasta_text:
            input_path.write_text(fasta_text)
        else:
            return JsonResponse({'error': 'No FASTA input provided'}, status=400)

        # 呼叫分析函數
        df = perfect_match("backend/code/input_2.fasta", "backend/code/human_20663.fasta", min_len=k)
        df = analyze_protein_match(df, "backend/code/IEDB_human_correct.csv")
        df = df.replace({np.nan: None})
        rows = df.to_dict(orient="records")
        # 寫入 MySQL（JSONField）
        job = AnalysisJob.objects.create(
            user=request.user if request.user.is_authenticated else None,
            params={
                "k": k,
                "source": source,
                "reference_file": reference_file,
                "has_file": bool(fasta_file),
                "has_text": bool(fasta_text),
            },
            status="done",
            result=rows,   # 直接存 JSON
            email = email,
        )
        # ✅ 寄通知：帶 job_id 與查詢連結
        try:
            if email:
                    job_link = f"http://localhost:3000/jobsearch?job_id={job.job_id}"
                    send_mail(
                        subject="Your analysis is ready",
                        message=f"Your Job ID is: {job.job_id}\nCheck result: {job_link}",
                        from_email=settings.DEFAULT_FROM_EMAIL,
                        recipient_list=[email],
                        fail_silently=True,  # 不要讓寄信失敗卡住流程
                    )
        except Exception:
            pass  # 你也可以改成 logger 記錄

        return JsonResponse({"job_id": str(job.job_id), "data": rows})

    return JsonResponse({'error': 'Only POST allowed'}, status=405)

def fasta_options(request):
    fasta_dir = Path('backend/code/fasta_library')
    
    fasta_files = [f.name for f in fasta_dir.glob('*.fasta')]
    return JsonResponse(fasta_files, safe=False)

def download_fasta(request, filename):
    file_path = Path('backend/code/fasta_library') / filename
    if not file_path.exists():
        return HttpResponseNotFound("File not found")
    return FileResponse(open(file_path, 'rb'), as_attachment=True)
    
    
def get_job(request, job_id):
    job = get_object_or_404(AnalysisJob, job_id=job_id)
    return JsonResponse({
        "job_id": str(job.job_id),
        "status": job.status,
        "params": job.params,
        "data": job.result,
        "created_at": job.created_at.isoformat(),
    })

def download_job_csv(request, job_id):
    job = get_object_or_404(AnalysisJob, job_id=job_id)
    rows = job.result or []
    if not rows:
        return JsonResponse({"detail": "No data"}, status=204)

    headers = list(rows[0].keys())
    from django.http import HttpResponse
    resp = HttpResponse(content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="result_{job_id}.csv"'
    writer = csv.DictWriter(resp, fieldnames=headers)
    writer.writeheader()
    for r in rows:
        writer.writerow(r)
    return resp
