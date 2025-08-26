import pandas as pd
import numpy as np
from collections import defaultdict, Counter
import ahocorasick  # pip install pyahocorasick

def analyze_protein_match(
    df: pd.DataFrame,
    iedb_csv: str = "IEDB_human_correct.csv",
    chunksize: int = 200_000
) -> pd.DataFrame:
    # ------- 預處理：從 df 萃取需要的欄位 -------
    df = df.copy()
    df['hit_human_protein_id'] = df['hit_human_protein_name'].str.split('|').str[1].astype('string')
    mme_hits = df['MME(hit)'].astype('string').to_numpy()
    starts = df['MME(hit)_start'].to_numpy()
    ends   = df['MME(hit)_end'].to_numpy()

    # ------- 建 Aho–Corasick 自動機：針對「所有獨特的 MME(hit)」 -------
    # 若 MME(hit) 很多，先降重，以免狀態機過大
    unique_mmes = pd.Series(mme_hits).dropna().unique().tolist()
    automaton = ahocorasick.Automaton()
    for idx, patt in enumerate(unique_mmes):
        automaton.add_word(patt, idx)  # value=unique_mmes 的索引
    automaton.make_automaton()

    # 建立：unique_mme_idx -> 原 df 索引們（多對多映射）
    # 方便後面把計數回填到 df 的每一列
    mme_to_unique_idx = {p: i for i, p in enumerate(unique_mmes)}
    unique_idx_to_df_rows = defaultdict(list)
    for row_idx, patt in enumerate(mme_hits):
        if isinstance(patt, str) and patt in mme_to_unique_idx:
            unique_idx_to_df_rows[mme_to_unique_idx[patt]].append(row_idx)

    # ------- 準備計數容器 -------
    # 1) 子字串匹配：要的是「有包含該 MME 的 IEDB Name 筆數」（每個 Name 對該 MME 只計一次）
    unique_mme_contains_count = np.zeros(len(unique_mmes), dtype=np.int64)

    # 2) UniProt_ID 出現次數（整體筆數）
    id_total_counter = Counter()

    # 3) 位置區間：只收集 df 用得到的 UniProt_ID
    target_ids = set(df['hit_human_protein_id'].dropna().unique().tolist())
    id_to_intervals = defaultdict(list)  # uid -> list of (start, end)

    # ------- 分塊讀 IEDB 並累積統計 -------
    dtype_map = {
        'UniProt_ID': 'string',
        'Name': 'string',
        'Starting Position': 'Int32',
        'Ending Position': 'Int32',
    }
    for chunk in pd.read_csv(iedb_csv, chunksize=chunksize, dtype=dtype_map, usecols=['UniProt_ID','Name','Starting Position','Ending Position']):
        # 2) 統計整體 UniProt_ID 筆數
        id_total_counter.update(chunk['UniProt_ID'].dropna().tolist())

        # 3) 只針對有用的 ID 收集區間
        if target_ids:
            mask = chunk['UniProt_ID'].isin(target_ids)
            if mask.any():
                sub = chunk.loc[mask, ['UniProt_ID', 'Starting Position', 'Ending Position']].dropna()
                for uid, s, e in sub.itertuples(index=False):
                    id_to_intervals[uid].append((int(s), int(e)))

        # 1) Aho–Corasick 子字串匹配計數（每個 Name 只對匹到的 unique_mme 計一次）
        #    注意：一個 Name 可能匹到多個不同 MME；同一 MME 多次匹到也只計一次
        for name in chunk['Name'].dropna():
            seen = set()
            for _, idx in automaton.iter(name):
                if idx not in seen:
                    unique_mme_contains_count[idx] += 1
                    seen.add(idx)

    # ------- 回填：IEDB_human_epitope_substring_count -------
    substring_cnts = np.zeros(len(df), dtype=np.int64)
    for uidx, rows in unique_idx_to_df_rows.items():
        cnt = unique_mme_contains_count[uidx]
        substring_cnts[rows] = cnt
    df['IEDB_human_epitope_substring_count'] = substring_cnts

    # ------- 回填：IEDB_human_protein_data_count（同 UniProt_ID 筆數） -------
    # 用 map + fillna 比較快
    id_total_series = pd.Series(id_total_counter, dtype='Int64')  # index=uid, value=count
    df['IEDB_human_protein_data_count'] = (
        df['hit_human_protein_id'].map(id_total_series).fillna(0).astype(np.int64)
    )

    # ------- 計算位置 fully/partial（針對每個 uid 向量化）
    counts_full = np.zeros(len(df), dtype=np.int64)
    counts_partial = np.zeros(len(df), dtype=np.int64)

    # 先把 id_to_intervals 轉成 numpy 陣列，並且只處理真的有 interval 的 uid
    for uid, intervals in id_to_intervals.items():
        iv = np.asarray(intervals, dtype=np.int64)  # shape (k, 2) -> [start, end]
        if iv.size == 0:
            continue
        iv_start = iv[:, 0]
        iv_end = iv[:, 1]

        # 找出 df 中這個 uid 的所有列
        mask = (df['hit_human_protein_id'] == uid).to_numpy()
        if not mask.any():
            continue

        s_arr = starts[mask]  # shape (n_uid,)
        e_arr = ends[mask]    # shape (n_uid,)

        # 向量化：針對每一列 (s,e) 計算有多少 IEDB 區間 fully 包含它
        # fully: i_start <= s <= e <= i_end
        # broadcasting: (n_uid, 1) 與 (1, k) 比較
        # 注意：用較小批量處理可節省峰值記憶體
        # 這裡一般 n_uid 和 k 都不會太誇張；若擔心可再切塊
        fully_mat = (s_arr[:, None] >= iv_start[None, :]) & (e_arr[:, None] <= iv_end[None, :])
        fully_cnt = fully_mat.sum(axis=1)

        # partial: 有重疊但不是 fully
        overlap_mat = (e_arr[:, None] >= iv_start[None, :]) & (s_arr[:, None] <= iv_end[None, :])
        partial_cnt = overlap_mat.sum(axis=1) - fully_cnt

        counts_full[mask] = fully_cnt
        counts_partial[mask] = partial_cnt

    df['IEDB_human_positional_fully_contained'] = counts_full
    df['IEDB_human_positional_partial_overlap'] = counts_partial

    return df


