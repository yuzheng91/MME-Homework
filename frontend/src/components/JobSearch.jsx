import React, { useState, useRef, useEffect } from "react";
import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";
import "./ResultViewer.css";
import { Link } from "react-router-dom";
import JobActionBar from "./JobActionBar";

const JobSearch = () => {
  const [inputId, setInputId] = useState("");
  const [jobId, setJobId] = useState("");
  const [data, setData] = useState([]);
  const tableRef = useRef(null);
  const dtInstanceRef = useRef(null);

  useEffect(() => {
    const u = new URL(window.location.href);
    const jid = u.searchParams.get("job_id");
    if (jid) {
      setInputId(jid);
      // 直接查
      fetch(`http://localhost:8000/jobs/${jid}/`)
        .then(res => res.json())
        .then(json => { setJobId(json.job_id); setData(json.data || []); })
        .catch(() => {});
    }
  }, []);

  // 初始化 DataTable
  useEffect(() => {
    if (!data.length || !tableRef.current) return;

    // 銷毀舊表
    if (dtInstanceRef.current) {
      dtInstanceRef.current.destroy();
      dtInstanceRef.current = null;
      $(tableRef.current).empty();
    }

    const columns = Object.keys(data[0]).map((key) => ({
      title: key,
      data: key,
    }));

    dtInstanceRef.current = $(tableRef.current).DataTable({
      data,
      columns,
      responsive: true,
      scrollX: true,
      autoWidth: false,
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [
        {
          extend: "csvHtml5",
          text: "Download CSV",
          title: `result_${jobId}`,
          filename: `result_${jobId}`,
          exportOptions: { modifier: { page: "all" } },
        },
      ],
    });
  }, [data, jobId]);

  const handleSearch = async () => {
    if (!inputId.trim()) {
      alert("請輸入 Job ID");
      return;
    }
    try {
      const res = await fetch(`http://localhost:8000/jobs/${inputId}/`);
      if (!res.ok) throw new Error("查無此 Job ID");
      const json = await res.json();
      setJobId(json.job_id);
      setData(json.data || []);
    } catch (err) {
      alert("查詢失敗：" + err.message);
    }
  };

  return (
    <>
      {/* Banner */}
      <div className="app-header">
        <div className="wrap">
          <div className="app-title">
            <Link to="/" >MME Web Tool</Link>
          </div>
          {/*<div className="badge">Beta</div>*/}
        </div>
      </div>

      {/* 中央輸入區 */}
      <div
        style={{
          maxWidth: "600px",
          margin: "40px auto",
          textAlign: "center",
        }}
      >
        <input
          type="text"
          placeholder="輸入 Job ID"
          value={inputId}
          onChange={(e) => setInputId(e.target.value)}
          style={{
            width: "100%",
            padding: "10px 14px",
            border: "1px solid #ccc",
            borderRadius: "8px",
            backgroundColor: "transparent",
            fontSize: "16px",
            outline: "none",
            color: "#333",
          }}
        />
        <button
          onClick={handleSearch}
          style={{
            marginTop: "12px",
            padding: "10px 20px",
            backgroundColor: "#3182CE",
            color: "#fff",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
          }}
        >
          查詢
        </button>
      </div>

      {/* 結果表格 */}
      {data.length > 0 && (
        <div className="container">
          <JobActionBar jobId={jobId} />
          <div className="card">
            <h3 style={{ marginBottom: "10px" }}>歷史查詢結果</h3>
            <table ref={tableRef} style={{ width: "100%" }} />
          </div>
        </div>
      )}
    </>
  );
};

export default JobSearch;
