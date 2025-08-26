from Bio import SeqIO
import pandas as pd
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

def _build_kmer_index(human_fasta: str, k: int):
    """回傳 (human_seq_dict, kmer_index)，只建一次"""
    human_seqs = {rec.description: str(rec.seq) for rec in SeqIO.parse(human_fasta, "fasta")}
    idx = defaultdict(list)  # seed -> list[(h_desc, h_pos)]
    for h_desc, h_seq in human_seqs.items():
        L = len(h_seq)
        if L < k: 
            continue
        # 線性滑窗切 seed
        for p in range(0, L - k + 1):
            idx[h_seq[p:p+k]].append((h_desc, p))
    return human_seqs, idx

# 如果 human FASTA 路徑 & k 相同，就快取索引（避免每次重建）
@lru_cache(maxsize=8)
def _cached_index(human_fasta: str, k: int):
    return _build_kmer_index(human_fasta, k)

def perfect_match(virus_fasta: str, human_fasta: str, min_len: int = 6) -> pd.DataFrame:
    human_seqs, kidx = _cached_index(human_fasta, min_len)

    virus_seqs = {rec.description: str(rec.seq) for rec in SeqIO.parse(virus_fasta, "fasta")}

    rows = []
    for v_desc, v_seq in virus_seqs.items():
        vL = len(v_seq)
        if vL < min_len: 
            continue
        # 對每個 seed 直接查索引
        for v_start in range(0, vL - min_len + 1):
            seed = v_seq[v_start:v_start+min_len]
            hits = kidx.get(seed)
            if not hits:
                continue
            # 對所有 (h_desc, h_pos) 做右擴張成最長片段
            for (h_desc, h_pos) in hits:
                h_seq = human_seqs[h_desc]
                hL = len(h_seq)
                m_len = min_len
                # 向右擴張
                while (v_start + m_len < vL and
                       h_pos + m_len < hL and
                       v_seq[v_start + m_len] == h_seq[h_pos + m_len]):
                    m_len += 1
                seg = v_seq[v_start:v_start+m_len]
                rows.append({
                    "MME(query)": seg,
                    "MME(hit)": seg,
                    "query_protein_name": v_desc,
                    "query_protein_length": vL,
                    "length_of_MME(query)": m_len,
                    "MME(query)_start": v_start + 1,
                    "MME(query)_end": v_start + m_len,
                    "hit_human_protein_name": h_desc,
                    "hit_human_protein_length": hL,
                    "length_of_MME(hit)": m_len,
                    "MME(hit)_start": h_pos + 1,
                    "MME(hit)_end": h_pos + m_len,
                })

    df = pd.DataFrame(rows)
    if df.empty:
        return df

    # ↓ 維持你原本兩段去重邏輯（key 最長優先 + human 端覆蓋消除）
    key = ["query_protein_name", "MME(query)_start", "hit_human_protein_name", "MME(hit)_start"]
    df = (
        df.sort_values(key + ["length_of_MME(query)"], ascending=[True, True, True, True, False])
          .drop_duplicates(subset=key, keep="first")
    )

    kept = []
    for _, grp in df.groupby("hit_human_protein_name", sort=False):
        grp = grp.sort_values(["MME(hit)_start", "length_of_MME(hit)"], ascending=[True, False])
        covered = []
        for _, r in grp.iterrows():
            s, e = r["MME(hit)_start"], r["MME(hit)_end"]
            if any(cs <= s and ce >= e for cs, ce in covered):
                continue
            kept.append(r)
            covered.append((s, e))
    out = pd.DataFrame(kept).sort_values(["MME(query)", "MME(hit)_start"]).reset_index(drop=True)
    return out