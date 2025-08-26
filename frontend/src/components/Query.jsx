// frontend/src/Query.jsx
import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import JobActionBar from "./JobActionBar";

// jQuery + DataTables（v2）
import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";

// DataTables Buttons（CSV 匯出）
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";
import { Link } from "react-router-dom";

export default function Epitope() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  const jobId = searchParams.get("job_id");

  const tableRef = useRef(null);
  const dtRef = useRef(null);

  // 撈資料
  useEffect(() => {
    if (!jobId) return;
    setLoading(true);
    fetch(`http://localhost:8000/query/${jobId}/query/`)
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

    // 若沒有資料，銷毀舊表並清空 table
    if (!data.length) {
      if (dtRef.current) {
        dtRef.current.destroy();
        dtRef.current = null;
      }
      $(tableRef.current).empty();
      return;
    }

    // 銷毀舊的實例，避免重複初始化
    if (dtRef.current) {
      dtRef.current.destroy();
      dtRef.current = null;
      $(tableRef.current).empty();
    }

    // 想要的欄位優先順序
    const preferredOrder = [
      "query_protein_name",
      "hit_human_protein_id_kind",
      "MME_hit_sequence_count",
    ];

    // 依偏好順序建立欄位，沒在偏好中的再補上
    const keys = Object.keys(data[0] || {});
    const orderedKeys = [
      ...preferredOrder.filter((k) => keys.includes(k)),
      ...keys.filter((k) => !preferredOrder.includes(k)),
    ];
    const columns = orderedKeys.map((key) => ({ title: key, data: key }));

    // 建立 DataTable
    dtRef.current = $(tableRef.current).DataTable({
      data,
      columns,
      responsive: true,
      scrollX: true,
      autoWidth: false,
      searching: true,
      paging: true,
      info: true,
      // 上方：Buttons + filter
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
        <h2>Query Result</h2>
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
