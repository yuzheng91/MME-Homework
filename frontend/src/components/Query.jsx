// frontend/src/Query.jsx
import React, { useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import JobActionBar from "./JobActionBar";

import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";

export default function Query() {
  const [searchParams] = useSearchParams();
  const jobId = searchParams.get("job_id");

  // 只渲染一個 wrapper；table 由 jQuery 動態建立
  const wrapRef = useRef(null);
  const dtRef = useRef(null);
  const tableNodeRef = useRef(null); // 真正的 <table> DOM

  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");

  const preferredOrder = [
    "query_protein_name",
    "hit_human_protein_id_kind",
    "MME_hit_sequence_count",
  ];

  // 將資料餵進 DataTable（不重建）
  const hydrate = (rows) => {
    if (!dtRef.current) return;
    dtRef.current.clear().rows.add(rows).draw();
  };

  // 初次載入：打 /query/ 並初始化 DataTable（只做一次）
  useEffect(() => {
    if (!jobId || !wrapRef.current) return;
    setLoading(true);

    fetch(`http://localhost:8000/query/${jobId}/query/`) // 初次不走 DB（pandas groupby）
      .then((res) => res.json())
      .then((json) => {
        const initData = Array.isArray(json) ? json : [];

        // 動態建立 <table>（讓 React 不知道它的存在）
        const $wrap = $(wrapRef.current);
        $wrap.empty(); // 確保 wrapper 內乾淨
        const $table = $("<table />").css("width", "100%");
        $wrap.append($table);
        tableNodeRef.current = $table[0];

        // 欄位定義（用初次資料推得）
        const keys = Object.keys(initData[0] || {});
        const orderedKeys = [
          ...preferredOrder.filter((k) => keys.includes(k)),
          ...keys.filter((k) => !preferredOrder.includes(k)),
        ];
        const columns = orderedKeys.map((key) => ({ title: key, data: key }));

        // 初始化 DataTable（只這次）
        dtRef.current = $table.DataTable({
          data: initData,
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

    // 卸載時確實銷毀 DataTable 與 table DOM
    return () => {
      if (dtRef.current) {
        dtRef.current.destroy(true); // true: 同時清掉 DataTables 產生的 DOM
        dtRef.current = null;
      }
      if (
        tableNodeRef.current &&
        wrapRef.current?.contains(tableNodeRef.current)
      ) {
        wrapRef.current.removeChild(tableNodeRef.current);
        tableNodeRef.current = null;
      }
    };
  }, [jobId]);

  // 後續查詢：打 /db/（MySQL query_summary）
  const handleSearch = () => {
    const names = searchInput.trim(); // 只用逗號分隔，名稱裡的空白保留
    setLoading(true);

    const qs = names ? `?names=${encodeURIComponent(names)}` : "";
    fetch(`http://localhost:8000/query/${jobId}/db/${qs}`)
      .then((res) => res.json())
      .then((json) => {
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
    fetch(`http://localhost:8000/query/${jobId}/db/`)
      .then((res) => res.json())
      .then((json) => {
        hydrate(Array.isArray(json) ? json : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };
  return (
    <div style={{ padding: "2rem" }}>
      <div
        style={{
          display: "flex",
          gap: 12,
          alignItems: "center",
          marginBottom: 10,
        }}
      >
        <h2>Query Result</h2>
        <Link to="/">Home</Link>
      </div>

      <JobActionBar jobId={jobId} />

      <div style={{ display: "flex", gap: 8, margin: "10px 0" }}>
        <input
          type="text"
          placeholder="輸入多個蛋白名稱，用逗號隔開，例如: sp|P0DTC2|SPIKE_SARS2 Spike glycoprotein OS=Severe acute respiratory syndrome coronavirus 2 OX=2697049 GN=S PE=1 SV=1"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={onKeyDown}
          style={{ marginRight: 8 }}
        />
        <button 
          onClick={handleSearch} 
          disabled={loading}
          style={{ whiteSpace: "nowrap", flexShrink:0 }}
        >
          {loading ? "查詢中..." : "從資料庫篩選"}
        </button>
        <button 
          type="button" 
          onClick={onClear}
          style={{ whiteSpace: "nowrap", flexShrink:0 }}
        >
          清除/顯示全部
        </button>
      </div>

      {/* 只渲染一個 wrapper，裡面的 table 由 jQuery 動態建立並由 DataTables 接管 */}
      {loading && <p style={{ marginTop: 8 }}>Loading...</p>}
      <div ref={wrapRef} style={{ width: "100%", marginTop: 8 }} />
    </div>
  );
}
