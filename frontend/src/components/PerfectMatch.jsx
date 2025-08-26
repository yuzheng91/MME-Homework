// frontend/src/PerfectMatch.jsx
import React, { useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import JobActionBar from "./JobActionBar";

// jQuery + DataTables
import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";
// Buttons（CSV 匯出）
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";

export default function PerfectMatch() {
  const [searchParams] = useSearchParams();
  const jobId = searchParams.get("job_id");

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  const tableRef = useRef(null);
  const dtRef = useRef(null);

  // 拉指定 job 的結果
  useEffect(() => {
    if (!jobId) return;
    setLoading(true);
    fetch(`http://localhost:8000/jobs/${jobId}/`)
      .then((res) => res.json())
      .then((json) => {
        setData(Array.isArray(json?.data) ? json.data : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [jobId]);

  // 初始化 / 重新初始化 DataTable
  useEffect(() => {
    if (!tableRef.current) return;

    if (!data.length) {
      if (dtRef.current) {
        dtRef.current.destroy();
        dtRef.current = null;
      }
      $(tableRef.current).empty();
      return;
    }

    if (dtRef.current) {
      dtRef.current.destroy();
      dtRef.current = null;
      $(tableRef.current).empty();
    }

    const baseColumns = Object.keys(data[0] || {}).map((k) => ({ title: k, data: k }));

    const columns = [
      ...baseColumns,
      {
        title: "Action",
        data: null,
        orderable: false,
        searchable: false,
        render: function (_v, _t, row) {
          const uni = encodeURIComponent(row.hit_human_protein_id || "");
          const jid = encodeURIComponent(jobId || "");
          // 這個路徑請對應你前端的 Detail route，如：/reference-detail
          return `<a class="btn-link" href="/reference-detail?job_id=${jid}&human_protein_id=${uni}">Detail</a>`;
        }
      }
    ];

    dtRef.current = $(tableRef.current).DataTable({
      data,
      columns,
      responsive: true,
      scrollX: true,
      autoWidth: false,
      searching: true,
      paging: true,
      info: true,
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [{
        extend: "csvHtml5",
        text: "Download CSV",
        title: `perfect_match_${jobId || "result"}`,
        filename: `perfect_match_${jobId || "result"}`,
        exportOptions: { modifier: { page: "all" } },
      }],
    });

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
        <h2 style={{ margin: 0 }}>Perfect Match Result</h2>
        <Link to="/">Home</Link>
      </div>

      {jobId && <JobActionBar jobId={jobId} />}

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
