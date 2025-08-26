import React, { useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import JobActionBar from "./JobActionBar";

import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";

const API = import.meta.env?.VITE_API_BASE || "http://localhost:8000";

export default function Reference() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataFetched, setDataFetched] = useState(false);
  const [idsInput, setIdsInput] = useState("");

  const [searchParams] = useSearchParams();
  const jobId = searchParams.get("job_id");

  const mountRef = useRef(null);
  const dtRef = useRef(null);
  const jobIdRef = useRef(jobId);
  useEffect(() => { jobIdRef.current = jobId; }, [jobId]);

  const columns = useRef([
    { title: "hit_human_protein_id", data: "hit_human_protein_id" },
    { title: "query_protein_name_kind", data: "kind_count" },
    { title: "epitope_count", data: "epitope_count" },
    { title: "IEDB_human_protein_data_count", data: "IEDB_human_data_count" },
    { title: "IEDB_human_positional_fully_contained", data: "fully_contained_count" },
    { title: "IEDB Fully or Partial Count", data: "fully_or_partial_count" },
    {
      title: "Detail",
      data: null,
      orderable: false,
      render: (row) => {
        const protein = encodeURIComponent(row.hit_human_protein_id);
        const jid = encodeURIComponent(jobIdRef.current || "");
        return `
          <a class="btn btn-sm" href="/reference/detail?human_protein_id=${protein}&job_id=${jid}">
            Show Detail
          </a>
        `;
      },
    },
  ]).current;

  // 直接用 from-db 作為資料來源
  const loadFromDb = (idsStr = "") => {
    if (!jobId) {
      setData([]); setLoading(false); setDataFetched(true);
      return;
    }
    const idsParam = idsStr.trim().replace(/[\s,]+/g, ",");
    const url = `${API}/reference/${jobId}/from-db/${idsParam ? `?ids=${encodeURIComponent(idsParam)}` : ""}`;
    setLoading(true);
    fetch(url)
      .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
      .then((json) => setData(Array.isArray(json) ? json : []))
      .catch((err) => { console.error("from-db error:", err); setData([]); })
      .finally(() => { setLoading(false); setDataFetched(true); });
  };

  // 初次/切換 jobId 就打 from-db（顯示此 job 全部）
  useEffect(() => {
    setData([]); setIdsInput(""); setDataFetched(false);
    loadFromDb(""); // 不帶 ids = 顯示全部
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  // 初始化 DataTable
  useEffect(() => {
    if (!dataFetched || dtRef.current || !mountRef.current) return;
    const tableEl = document.createElement("table");
    tableEl.style.width = "100%";
    mountRef.current.appendChild(tableEl);

    dtRef.current = $(tableEl).DataTable({
      data,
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
          title: () => `reference_${jobIdRef.current || "result"}`,
          filename: () => `reference_${jobIdRef.current || "result"}`,
          exportOptions: { modifier: { page: "all" } },
        },
      ],
    });
  }, [dataFetched, data, columns]);

  // 更新 rows
  useEffect(() => {
    if (!dtRef.current) return;
    const dt = dtRef.current;
    dt.clear(); if (Array.isArray(data) && data.length) dt.rows.add(data); dt.draw(false);
  }, [data]);

  useEffect(() => {
    return () => {
      if (dtRef.current) { dtRef.current.destroy(true); dtRef.current = null; }
      if (mountRef.current) mountRef.current.innerHTML = "";
    };
  }, []);

  const onFilterSubmit = (e) => { e.preventDefault(); loadFromDb(idsInput); };
  const onClear = () => { setIdsInput(""); loadFromDb(""); };

  return (
    <div style={{ padding: "2rem", position: "relative" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Reference Result</h2>
        <Link to="/">Home</Link>
      </div>

      <JobActionBar jobId={jobId} />

      <form onSubmit={onFilterSubmit} style={{ display: "flex", gap: 8, margin: "12px 0" }}>
        <input
          value={idsInput}
          onChange={(e) => setIdsInput(e.target.value)}
          placeholder="輸入 hit_human_protein_id（空白或逗號分隔），例如：A0A0C4DH27 Q9H0H5"
          style={{ flex: 1, padding: 8 }}
        />
        <button type="submit">從資料庫篩選</button>
        <button type="button" onClick={onClear}>清除/顯示全部</button>
      </form>

      {!jobId && <p style={{ color: "tomato", marginTop: 8 }}>
        請在網址加入 <code>?job_id=...</code> 才能載入資料
      </p>}

      <div style={{ position: "relative", minHeight: 240 }}>
        <div style={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(255,255,255,0.6)", backdropFilter: "blur(1px)", zIndex: 2,
          visibility: loading ? "visible" : "hidden",
        }}>
          <span>Loading…</span>
        </div>
        <div ref={mountRef} style={{ width: "100%" }} />
      </div>
    </div>
  );
}
