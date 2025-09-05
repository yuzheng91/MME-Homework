import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./ResultViewer.css";

// 先載入 jQuery
import $ from "jquery";

// 載入 DataTables 本體（v2）
import "datatables.net-dt"; // js/dataTables.dataTables.js
import "datatables.net-dt/css/dataTables.dataTables.css";

// 載入 Buttons（以及 CSV 匯出）
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";
import { Link } from "react-router-dom";
import JobActionBar from "./JobActionBar";

const ResultViewer = () => {
  const navigate = useNavigate();
  const [data, setData] = useState([]);
  const [pending, setPending] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const timerRef = useRef(null);
  const [fastaFile, setFastaFile] = useState(null);
  const [fastaText, setFastaText] = useState("");
  const [k, setK] = useState(6);
  const [source, setSource] = useState("fasta_file");
  const [availableFasta, setAvailableFasta] = useState([]);
  const [selectedFasta, setSelectedFasta] = useState("");
  const [jobId, setJobId] = useState(null); // 若後端回傳 job_id 就顯示

  const tableRef = useRef(null);
  const dtInstanceRef = useRef(null);

  const [email, setEmail] = useState("");

  useEffect(() => {
    fetch("http://localhost:8000/api/fasta-options/")
      .then((res) => res.json())
      .then((list) => {
        setAvailableFasta(list || []);
        if (list && list.length) setSelectedFasta(list[0]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (pending) {
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [pending]);

  const handleSubmit = async () => {
    setPending(true);

    const formData = new FormData();
    formData.append("k", k);
    formData.append("source", source);
    formData.append("reference_file", selectedFasta);
    formData.append("email", email);

    if (source === "fasta_file" && fastaFile) {
      formData.append("fasta_file", fastaFile);
    } else if (source === "fasta_text") {
      formData.append("fasta_text", fastaText);
    }

    try {
      const res = await fetch("http://localhost:8000/submit/", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();

      // 如果你的後端回 { job_id, data }，就這樣取；否則直接 setData(json)
      if (json?.job_id) {
        navigate(`/perfect_match?job_id=${json.job_id}`);
      }
    } catch (error) {
      alert("發生錯誤：" + error.message);
    } finally {
      setPending(false);
    }
  };

  // 初始化 / 重新初始化 DataTable（當 data 改變時）
  useEffect(() => {
    // 沒資料就不建表
    if (!data || !data.length || !tableRef.current) return;

    // 如果已經有實例，先銷毀避免重複初始化
    if (dtInstanceRef.current) {
      dtInstanceRef.current.destroy();
      dtInstanceRef.current = null;
      // 清空表頭以防疊加
      $(tableRef.current).empty();
    }

    const columns = Object.keys(data[0]).map((key) => ({
      title: key,
      data: key,
    }));

    dtInstanceRef.current = $(tableRef.current).DataTable({
      data,
      columns,
      searching: true,
      paging: true,
      info: true,
      scrollX: true,
      destroy: true,
      // 讓上方出現「Buttons + 篩選 + 表格工具」
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [
        {
          extend: "csvHtml5",
          text: "Download CSV",
          title: `result_${jobId || "analysis"}`,
          filename: `result_${jobId || "analysis"}`,
          exportOptions: { modifier: { page: "all" } }, // 匯出所有頁
        },
      ],
    });

    // 卸載時清理
    return () => {
      if (dtInstanceRef.current) {
        dtInstanceRef.current.destroy();
        dtInstanceRef.current = null;
      }
    };
  }, [data, jobId]);

  return (
    <>
      {/* 頂部 Banner（你原來的都保留） */}
      <div className="app-header">
        <div className="wrap">
          <div className="app-title">MME Web Tool</div>
          <div className="badge">
            <Link to="/jobsearch">Job ID Search</Link>
          </div>
        </div>
      </div>

      <div className="container">
        {/* Perfect Match Finder（保留你原本的輸入表單即可） */}
        <div className="card">
          <h1>Perfect Match Finder</h1>

          <div className="section">
            <span className="label">
              1. Paste your query FASTA sequence below:
            </span>
            <div className="inline" style={{ marginBottom: 8 }}>
              <label className="inline">
                <input
                  type="radio"
                  name="src"
                  value="fasta_file"
                  checked={source === "fasta_file"}
                  onChange={(e) => setSource(e.target.value)}
                />
                <span>Upload a FASTA file</span>
              </label>
              <label className="inline">
                <input
                  type="radio"
                  name="src"
                  value="fasta_text"
                  checked={source === "fasta_text"}
                  onChange={(e) => setSource(e.target.value)}
                />
                <span>Paste FASTA text</span>
              </label>
            </div>

            {source === "fasta_file" ? (
              <input
                className="control"
                type="file"
                accept=".fasta,.fa,.txt"
                onChange={(e) => setFastaFile(e.target.files?.[0] ?? null)}
              />
            ) : (
              <textarea
                placeholder=">SEQ_ID description..."
                value={fastaText}
                onChange={(e) => setFastaText(e.target.value)}
              />
            )}

            <span className="label" style={{ color: "red" }}>
              2. Select Reference Species for Comparison:
            </span>
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input
                type="radio"
                name="reference"
                value="human.fasta"
                checked={selectedFasta === "human.fasta"}
                onChange={(e) => setSelectedFasta(e.target.value)}
              />
              <span>Human (20,663 proteins from UniProt)</span>
              <a
                href={`http://localhost:8000/download/${selectedFasta}`}
                download
                style={{ marginLeft: 8 }}
              >
                [Download Source]
              </a>
            </label>

            <span className="label">3. Enter K-mer (minimum match length)</span>
            <input
              className="control"
              type="number"
              value={k}
              onChange={(e) => setK(e.target.value)}
            />

            <span className="label">(Option)4. Please enter your E-mail</span>
            <input
              type="email"
              placeholder="your.email@gamil.com"
              className="control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="section">
            <button className="btn" onClick={handleSubmit} disabled={pending}>
              {pending ? "Processing..." : "Submit"}
            </button>
          </div>
        </div>

        {/* 結果區（DataTables） */}
        {data.length > 0 && (
          <div className="card" style={{ marginTop: 16 }}>
            {jobId && (
              <>
                <div style={{ marginBottom: 8 }}>
                  <strong>Job ID:</strong> {jobId}
                </div>
                <JobActionBar jobId={jobId} />
              </>
            )}

            {/* 這個 table 交給 jQuery DataTables 管 */}
            <table ref={tableRef} style={{ width: "100%" }} />
          </div>
        )}
        {/* ▼ 新增：pending 時顯示遮罩 + 轉圈圈 + 秒數 */}
        {pending && (
          <div
            role="status"
            aria-live="polite"
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.35)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              backdropFilter: "blur(1px)",
            }}
          >
            <div style={{ textAlign: "center", color: "#fff" }}>
              <div
                style={{
                  border: "5px solid rgba(255,255,255,0.3)",
                  borderTop: "5px solid #fff",
                  borderRadius: "50%",
                  width: 56,
                  height: 56,
                  margin: "0 auto 12px",
                  animation: "rv-spin 1s linear infinite",
                }}
              />
              <div style={{ fontSize: 16 }}>Processing... {seconds}s</div>
              <style>
                {`@keyframes rv-spin { 
                    from { transform: rotate(0deg); } 
                    to { transform: rotate(360deg); } 
                  }`}
              </style>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default ResultViewer;
