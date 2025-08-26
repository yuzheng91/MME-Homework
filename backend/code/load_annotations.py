import os
import django
import pandas as pd

# 1) 設定 Django 環境
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "backend.settings")  # 你的 settings 路徑
django.setup()

# 2) 匯入 ORM model
from reference.models import ProteinAnnotation

def load_annotations(csv_path):
    df = pd.read_csv(csv_path, dtype=str)  # 全部當字串讀

    required = ["UniProt_protein", "Gene_description", "Gene_HGNC", "Ensembl"]
    for c in required:
        if c not in df.columns:
            raise ValueError(f"Missing column: {c}")

    ProteinAnnotation.objects.all().delete()  # 清空舊資料

    objs = []
    for _, r in df.iterrows():
        objs.append(ProteinAnnotation(
            uniprot_protein=(r.get("UniProt_protein") or "").strip(),
            gene_description=(r.get("Gene_description") or "").strip(),
            gene_hgnc=(r.get("Gene_HGNC") or "").strip(),
            ensembl=(r.get("Ensembl") or "").strip(),
        ))

    ProteinAnnotation.objects.bulk_create(objs, batch_size=1000)
    print(f"✅ Loaded {len(objs)} rows into protein_annotation")

if __name__ == "__main__":
    csv_path = r"D:\2025summer\hw1\backend\code\human_protein_detail.csv"
    load_annotations(csv_path)
