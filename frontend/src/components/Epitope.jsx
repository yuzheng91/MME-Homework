// frontend/src/Epitope.jsx
import React, { useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import JobActionBar from "./JobActionBar";

import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";

export default function Epitope() {
  const [searchParams] = useSearchParams();
  const jobId = searchParams.get("job_id");

  // 讓 DataTables 接管的 table：動態建立，不讓 React 管理
  const wrapRef = useRef(null);
  const dtRef = useRef(null);
  const tableNodeRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");

  // 想優先顯示的欄位順序（其餘自動補上）
  const preferredOrder = [
    "epitope",
    "epitope_count",
    "hit_human_protein_id_kind",
    "query_protein_name_kind",
    "epitope_length",
    "IEDB_human_epitope_substring_count",
  ];

  // 將資料餵進 DataTable（不重建）
  const hydrate = (rows) => {
    if (!dtRef.current) return;
    dtRef.current.clear().rows.add(rows).draw();
  };

  // 初次載入：打 /epitope/ 初始化 DataTable（只做一次）
  useEffect(() => {
    if (!jobId || !wrapRef.current) return;
    setLoading(true);

    // 首次走 pandas 聚合的 endpoint（你原本就有）
    fetch(`http://localhost:8000/epitope/${jobId}/epitope/`)
      .then((res) => res.json())
      .then((json) => {
        const initData = Array.isArray(json) ? json : [];

        // 後端若回傳 "Epitope" 欄名，轉成小寫 epitope 以統一
        const normalized = initData.map((r) =>
          "Epitope" in r ? { ...r, epitope: r.Epitope } : r
        );

        // 動態建立 <table>
        const $wrap = $(wrapRef.current);
        $wrap.empty();
        const $table = $("<table />").css("width", "100%");
        $wrap.append($table);
        tableNodeRef.current = $table[0];

        // 欄位定義（用首次資料推得並依 preferredOrder 排序）
        const keys = Object.keys(normalized[0] || {});
        const orderedKeys = [
          ...preferredOrder.filter((k) => keys.includes(k)),
          ...keys.filter((k) => !preferredOrder.includes(k)),
        ];
        const columns = orderedKeys.map((key) => ({ title: key, data: key }));

        // 初始化 DataTable（只這次）
        dtRef.current = $table.DataTable({
          data: normalized,
          columns,
          responsive: true,
          scrollX: true,
          autoWidth: false,
          searching: true,
          paging: true,
          info: true,
          dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
          buttons: [
            {
              extend: "csvHtml5",
              text: "Download CSV",
              title: `epitope_${jobId || "result"}`,
              filename: `epitope_${jobId || "result"}`,
              exportOptions: { modifier: { page: "all" } },
            },
          ],
        });

        setLoading(false);
      })
      .catch(() => setLoading(false));

    // 卸載：銷毀 DataTable 與 table DOM
    return () => {
      if (dtRef.current) {
        dtRef.current.destroy(true);
        dtRef.current = null;
      }
      if (tableNodeRef.current && wrapRef.current?.contains(tableNodeRef.current)) {
        wrapRef.current.removeChild(tableNodeRef.current);
        tableNodeRef.current = null;
      }
    };
  }, [jobId]);

  // 後續查詢：打 /db/（MySQL epitope_summary 懶載入 + 篩選）
  const handleSearch = () => {
    const epitopes = searchInput.trim(); // 多個用逗號分隔
    setLoading(true);

    const qs = epitopes ? `?epitopes=${encodeURIComponent(epitopes)}` : "";
    fetch(`http://localhost:8000/epitope/${jobId}/db/${qs}`)
      .then((res) => res.json())
      .then((json) => {
        // 後端回 epitope 欄位名；若不一致可在這裡再做一次正規化
        hydrate(Array.isArray(json) ? json : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter") handleSearch();
  };

  const onClear = () => {
    setSearchInput("");
    setLoading(true);
    fetch(`http://localhost:8000/epitope/${jobId}/db/`)
      .then((res) => res.json())
      .then((json) => {
        hydrate(Array.isArray(json) ? json : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  return (
    <div style={{ padding: "2rem" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
        <h2>Epitope Result</h2>
        <Link to="/">Home</Link>
      </div>

      <JobActionBar jobId={jobId} />

      <div style={{ display: "flex", gap: 8, margin: "10px 0" }}>
        <input
          type="text"
          placeholder="輸入多個 Epitope，用逗號隔開，例如: GQY... , NVT..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={onKeyDown}
          style={{ marginRight: 8 }}
        />
        <button
          onClick={handleSearch}
          disabled={loading}
          style={{ whiteSpace: "nowrap", flexShrink: 0 }}
        >
          {loading ? "查詢中..." : "從資料庫篩選"}
        </button>
        <button
          type="button"
          onClick={onClear}
          style={{ whiteSpace: "nowrap", flexShrink: 0 }}
        >
          清除/顯示全部
        </button>
      </div>

      {loading && <p style={{ marginTop: 8 }}>Loading...</p>}
      <div ref={wrapRef} style={{ width: "100%", marginTop: 8 }} />
    </div>
  );
}
