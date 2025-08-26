// frontend/src/Epitope.jsx
import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import JobActionBar from "./JobActionBar";

// jQuery + DataTables
import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";

// Buttons（CSV 匯出）
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";
import { Link } from "react-router-dom";

export default function Epitope() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams(); // 取得 URL 上的 ?job_id=
  const jobId = searchParams.get("job_id");

  const tableRef = useRef(null);
  const dtRef = useRef(null);

  // 拉資料
  useEffect(() => {
    if (!jobId) return;
    setLoading(true);
    fetch(`http://localhost:8000/epitope/${jobId}/epitope/`)
      .then((res) => res.json())
      .then((json) => {
        setData(Array.isArray(json) ? json : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [jobId]);

  // 初始化 / 重新初始化 DataTable
  useEffect(() => {
    if (!tableRef.current) return;

    // 無資料：清表 + 銷毀舊實例
    if (!data.length) {
      if (dtRef.current) {
        dtRef.current.destroy();
        dtRef.current = null;
      }
      $(tableRef.current).empty();
      return;
    }

    // 重新初始化前先銷毀
    if (dtRef.current) {
      dtRef.current.destroy();
      dtRef.current = null;
      $(tableRef.current).empty();
    }

    // 你要顯示的主要欄位（照你的 columns 順序）
    const baseColumns = [
      { title: "Epitope", data: "Epitope" },
      { title: "epitope_count", data: "epitope_count" },
      { title: "hit_human_protein_id_kind", data: "hit_human_protein_id_kind" },
      { title: "query_protein_name_kind", data: "query_protein_name_kind" },
      { title: "epitope_length", data: "epitope_length" },
      { title: "IEDB_human_epitope_substring_count", data: "IEDB_human_epitope_substring_count" },
    ];

    // 若後端多回其它欄位，自動附加在後面
    const keys = Object.keys(data[0] || {});
    const known = new Set(baseColumns.map((c) => c.data));
    const extraColumns = keys
      .filter((k) => !known.has(k))
      .map((k) => ({ title: k, data: k }));

    dtRef.current = $(tableRef.current).DataTable({
      data,
      columns: [...baseColumns, ...extraColumns],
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
          exportOptions: { modifier: { page: "all" } }, // 匯出全部頁
        },
      ],
    });

    // 卸載清理
    return () => {
      if (dtRef.current) {
        dtRef.current.destroy();
        dtRef.current = null;
      }
    };
  }, [data, jobId]);

  return (
    <div style={{ padding: "2rem" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
        <h2>Epitope Result</h2>
        <Link to="/">Home</Link>
      </div>
      <JobActionBar jobId={jobId} />

      {loading ? (
        <p>Loading...</p>
      ) : data.length === 0 ? (
        <p>沒有資料</p>
      ) : (
        <table ref={tableRef} style={{ width: "100%" }} />
      )}
    </div>
  );
}
