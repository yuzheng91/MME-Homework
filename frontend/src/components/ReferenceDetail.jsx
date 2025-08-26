// frontend/src/components/ReferenceDetail.jsx
import React, { useEffect, useRef, useState, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";

const API = import.meta.env?.VITE_API_BASE || "http://localhost:8000";

export default function ReferenceDetail() {
  const [sp] = useSearchParams();
  const jobId = sp.get("job_id") || "";
  const humanProteinId = sp.get("human_protein_id") || "";

  // ① 基礎兩張表
  const [proteinRows, setProteinRows] = useState([]);
  const [epitopeRows, setEpitopeRows] = useState([]);

  // ② Perfect Match（從 /jobs/{job_id} 取 result）
  const [perfectRows, setPerfectRows] = useState([]);

  // 2.5 Perfect Match（依 UniProt 篩選）
  const [pmFilteredRows, setPmFilteredRows] = useState([]);

  // ③ 合併後第三張表（Overlap）
  const [overlapRows, setOverlapRows] = useState([]);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  // mount / dt refs：四張表
  const mountProteinRef = useRef(null);
  const dtProteinRef = useRef(null);

  const mountIedbRef = useRef(null);
  const dtIedbRef = useRef(null);

  const mountPmRef = useRef(null);
  const dtPmRef = useRef(null);

  const mountOverlapRef = useRef(null);
  const dtOverlapRef = useRef(null);

  const nameRef = useRef({ jobId, humanProteinId });
  useEffect(() => { nameRef.current = { jobId, humanProteinId }; }, [jobId, humanProteinId]);

  // ───────────────────────── 表頭設定 ─────────────────────────

  const proteinCols = useRef([
    { title: "Human Protein (UniProt)", data: "uniprot_protein", defaultContent: "" },
    { title: "Human Protein Name", data: "gene_description", defaultContent: "" },
    { title: "Human Gene (HGNC)", data: "gene_hgnc", defaultContent: "" },
    { title: "Ensembl ID", data: "ensembl", defaultContent: "" },
  ]).current;

  const iedbCols = useRef([
    {
      title: "IEDB IRI",
      data: "iedb_iri",
      defaultContent: "",
      render: function (v, type, row) {
        if (type !== "display") return v;
        const url = (typeof v === "string" && v.startsWith("http")) ? v : `http://www.iedb.org/epitope/${v}`;
        const label = row?.iedb_iri_num || v;
        return `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
      }
    },
    { title: "Epitope", data: "iedb_epitope", defaultContent: "" },
    { title: "Start", data: "iedb_start", defaultContent: "" },
    { title: "End", data: "iedb_end", defaultContent: "" },
    { title: "Molecule Parent", data: "molecule_parent", defaultContent: "" },
    {
      title: "Parent IRI", data: "molecule_parent_iri", defaultContent: "",
      render: (v, t) => (t === "display" && v) ? `<a href="${v}" target="_blank" rel="noopener">${v}</a>` : (v || "")
    },
    { title: "Source Organism", data: "source_organism", defaultContent: "" },
    { title: "UniProt (human)", data: "iedb_human_protein_id", defaultContent: "" },
  ]).current;

  // Perfect Match（filtered）欄位
  const pmCols = useRef([
    { title: "MME(query)", data: "MME(query)" },
    { title: "MME(hit)", data: "MME(hit)" },
    { title: "query_protein_name", data: "query_protein_name" },
    { title: "query_protein_length", data: "query_protein_length" },
    { title: "length_of_MME(query)", data: "length_of_MME(query)" },
    { title: "MME(query)_start", data: "MME(query)_start" },
    { title: "MME(query)_end", data: "MME(query)_end" },
    { title: "hit_human_protein_name", data: "hit_human_protein_name" },
    { title: "hit_human_protein_length", data: "hit_human_protein_length" },
    { title: "length_of_MME(hit)", data: "length_of_MME(hit)" },
    { title: "MME(hit)_start", data: "MME(hit)_start" },
    { title: "MME(hit)_end", data: "MME(hit)_end" },
    { title: "hit_human_protein_id", data: "hit_human_protein_id" },
  ]).current;

  const overlapCols = useRef([
    {
      title: "IEDB_IRI", data: "IEDB_IRI", defaultContent: "",
      render: (v, t) => {
        if (t !== "display") return v;
        const url = String(v).startsWith("http") ? v : `http://www.iedb.org/epitope/${v}`;
        const label = (v ?? "").toString().match(/(\d+)$/)?.[1] || v;
        return `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
      }
    },
    { title: "IEDB_human_protein_id", data: "IEDB_human_protein_id", defaultContent: "" },
    { title: "IEDB_epitope", data: "IEDB_epitope", defaultContent: "" },
    { title: "IEDB_start", data: "IEDB_start", defaultContent: "" },
    { title: "IEDB_end", data: "IEDB_end", defaultContent: "" },
    { title: "MME(hit)", data: "MME(hit)", defaultContent: "" },
    { title: "MME(hit)_start", data: "MME(hit)_start", defaultContent: "" },
    { title: "MME(hit)_end", data: "MME(hit)_end", defaultContent: "" },
    { title: "position_relationship", data: "position_relationship", defaultContent: "" },
  ]).current;

  // ───────────────────────── 載入資料 ─────────────────────────

  // A. 讀人類蛋白 & IEDB
  useEffect(() => {
    let cancelled = false;
    async function loadProteinAndIEDB() {
      setLoading(true); setErr("");
      try {
        const q = new URLSearchParams({ human_protein_id: humanProteinId });
        const r = await fetch(`${API}/api/reference/detail/?${q.toString()}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const json = await r.json();
        if (!cancelled) {
          setProteinRows(json?.protein ? [json.protein] : []);
          setEpitopeRows(Array.isArray(json?.epitopes) ? json.epitopes : []);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) { setErr("載入資料時發生問題"); setProteinRows([]); setEpitopeRows([]); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (humanProteinId) loadProteinAndIEDB();
    return () => { cancelled = true; };
  }, [API, humanProteinId, jobId]);

  // B. 用 job_id 讀 Perfect Match（存在 AnalysisJob.result）
  useEffect(() => {
    let cancelled = false;
    async function loadPerfect() {
      if (!jobId) { setPerfectRows([]); return; }
      try {
        const r = await fetch(`${API}/jobs/${encodeURIComponent(jobId)}/`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const json = await r.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (!cancelled) setPerfectRows(rows);
      } catch (e) {
        console.error(e);
        if (!cancelled) setPerfectRows([]);
      }
    }
    loadPerfect();
    return () => { cancelled = true; };
  }, [API, jobId]);

  // 2.5 將 Perfect Match 依 humanProteinId 過濾
  useEffect(() => {
    const hp = (humanProteinId || "").toUpperCase();
    const filtered = Array.isArray(perfectRows)
      ? perfectRows.filter(r => String(r?.hit_human_protein_id || "").toUpperCase() === hp)
      : [];
    setPmFilteredRows(filtered);
  }, [perfectRows, humanProteinId]);

  // C. 後端合併（不重讀檔）：POST /api/reference/merge_overlap/
  useEffect(() => {
    let cancelled = false;
    async function merge() {
      if (!humanProteinId) { setOverlapRows([]); return; }
      if (!Array.isArray(perfectRows) || !Array.isArray(epitopeRows)) { setOverlapRows([]); return; }
      try {
        const r = await fetch(`${API}/api/reference/merge_overlap/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            human_protein_id: humanProteinId,
            perfect_rows: perfectRows,
            iedb_rows: epitopeRows,
            include_no_overlap: false,
          }),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const json = await r.json();
        if (!cancelled) setOverlapRows(Array.isArray(json) ? json : []);
      } catch (e) {
        console.error(e);
        if (!cancelled) setOverlapRows([]);
      }
    }
    merge();
    return () => { cancelled = true; };
  }, [API, humanProteinId, perfectRows, epitopeRows]);

  // ───────────────────────── 視覺化（紅在線上、黑在線下） ─────────────────────────
  // 取蛋白長度（優先 Perfect Match 的 hit_human_protein_length）
  const proteinLength = useMemo(() => {
    const lenFromPM = Number(pmFilteredRows?.[0]?.hit_human_protein_length);
    if (Number.isFinite(lenFromPM) && lenFromPM > 0) return lenFromPM;
    const maxIEDB = Math.max(
      0,
      ...epitopeRows
        .map(r => Number(r?.iedb_end))
        .filter(v => Number.isFinite(v))
    );
    const maxPM = Math.max(
      0,
      ...pmFilteredRows
        .map(r => Number(r?.["MME(hit)_end"]))
        .filter(v => Number.isFinite(v))
    );
    return Math.max(maxIEDB, maxPM) || 1;
  }, [pmFilteredRows, epitopeRows]);

  // 整理區段（起訖皆為 1-based, inclusive）
  const iedbSegments = useMemo(() => {
    return epitopeRows
      .map((r, idx) => {
        const s = Number(r?.iedb_start);
        const e = Number(r?.iedb_end);
        if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
        return { id: `iedb-${idx}`, start: Math.max(1, s), end: Math.max(s, e), label: r?.iedb_epitope || "" };
      })
      .filter(Boolean)
      .sort((a, b) => (a.start - b.start) || (a.end - b.end));
  }, [epitopeRows]);

  const pmSegments = useMemo(() => {
    return pmFilteredRows
      .map((r, idx) => {
        const s = Number(r?.["MME(hit)_start"]);
        const e = Number(r?.["MME(hit)_end"]);
        if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
        return { id: `pm-${idx}`, start: Math.max(1, s), end: Math.max(s, e), label: r?.["MME(hit)"] || "" };
      })
      .filter(Boolean)
      .sort((a, b) => (a.start - b.start) || (a.end - b.end));
  }, [pmFilteredRows]);

  // 將區段分配到不重疊的 lane：越早開始的，越靠近 baseline（y 值較小 / 靠下）
  function layoutLanes(segments) {
    const lanes = []; // 每個 lane 記錄最後一個片段的 end
    const placed = [];
    for (const seg of segments) {
      let laneIdx = 0;
      while (laneIdx < lanes.length && seg.start <= lanes[laneIdx]) laneIdx += 1;
      // 若 seg.start <= lane 的 lastEnd 視為重疊，往上一層 lane
      if (laneIdx === lanes.length) lanes.push(seg.end);
      else lanes[laneIdx] = seg.end;
      placed.push({ ...seg, lane: laneIdx });
    }
    return { placed, laneCount: lanes.length };
  }

  const iedbLayout = useMemo(() => layoutLanes(iedbSegments), [iedbSegments]);
  const pmLayout = useMemo(() => layoutLanes(pmSegments), [pmSegments]);

  // 畫布尺寸 & 轉換
  const vizWrapRef = useRef(null);
  const [vizWidth, setVizWidth] = useState(800);
  useEffect(() => {
    if (!vizWrapRef.current) return;
    const ro = new ResizeObserver(entries => {
      const w = entries[0].contentRect.width;
      if (w > 0) setVizWidth(w);
    });
    ro.observe(vizWrapRef.current);
    return () => ro.disconnect();
  }, []);

  const margin = { top: 24, right: 16, bottom: 28, left: 48 };
  const laneH = 10;
  const laneGap = 4;

  const topH = iedbLayout.laneCount * (laneH + laneGap);
  const bottomH = Math.max(1, pmLayout.laneCount) * (laneH + laneGap);
  const axisY = margin.top + topH + 6; // 刻度線 y
  const height = axisY + 6 + bottomH + margin.bottom;

  const innerW = Math.max(1, vizWidth - margin.left - margin.right);
  const xScale = (pos) => margin.left + Math.max(0, Math.min(1, (pos - 1) / Math.max(1, proteinLength - 1))) * innerW;

  // 刻度：0%, 25%, 50%, 75%, 100%（顯示座標）
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => {
    const p = Math.round(1 + t * (proteinLength - 1));
    return { p, x: xScale(p) };
  });

  // ───────────────────────── DataTables 初始化 ─────────────────────────

  // Protein
  useEffect(() => {
    if (dtProteinRef.current || !mountProteinRef.current || loading) return;
    const el = document.createElement("table"); el.style.width = "100%";
    mountProteinRef.current.appendChild(el);
    dtProteinRef.current = $(el).DataTable({
      data: proteinRows, columns: proteinCols,
      responsive: true, scrollX: true, autoWidth: false,
      searching: false, paging: false, info: false,
      dom: '<"dt-top"<"dt-left"B>>rtip',
      buttons: [{
        extend: "csvHtml5", text: "Download CSV (Protein)",
        title: () => `protein_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
        filename: () => `protein_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
        exportOptions: { modifier: { page: "all" } },
      }],
    });
  }, [loading, proteinRows, proteinCols]);

  // IEDB
  useEffect(() => {
    if (dtIedbRef.current || !mountIedbRef.current || loading) return;
    const el = document.createElement("table"); el.style.width = "100%";
    mountIedbRef.current.appendChild(el);
    dtIedbRef.current = $(el).DataTable({
      data: epitopeRows, columns: iedbCols,
      responsive: true, scrollX: true, autoWidth: false,
      searching: true, paging: true, pageLength: 10, info: true,
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [{
        extend: "csvHtml5", text: "Download CSV (IEDB)",
        title: () => `iedb_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
        filename: () => `iedb_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
        exportOptions: { modifier: { page: "all" } },
      }],
    });
  }, [loading, epitopeRows, iedbCols]);

  // Perfect Match (filtered)
  useEffect(() => {
    if (dtPmRef.current || !mountPmRef.current || loading) return;
    const el = document.createElement("table"); el.style.width = "100%";
    mountPmRef.current.appendChild(el);
    dtPmRef.current = $(el).DataTable({
      data: pmFilteredRows, columns: pmCols,
      responsive: true, scrollX: true, autoWidth: false,
      searching: true, paging: true, pageLength: 10, info: true,
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [{
        extend: "csvHtml5", text: "Download CSV (PerfectMatch - filtered)",
        title: () => `perfect_match_filtered_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
        filename: () => `perfect_match_filtered_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
        exportOptions: { modifier: { page: "all" } },
      }],
    });
  }, [loading, pmFilteredRows, pmCols]);

  // Overlap
  useEffect(() => {
    if (dtOverlapRef.current || !mountOverlapRef.current || loading) return;
    const el = document.createElement("table"); el.style.width = "100%";
    mountOverlapRef.current.appendChild(el);
    dtOverlapRef.current = $(el).DataTable({
      data: overlapRows, columns: overlapCols,
      responsive: true, scrollX: true, autoWidth: false,
      searching: true, paging: true, pageLength: 10, info: true,
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [{
        extend: "csvHtml5", text: "Download CSV (Overlap)",
        title: () => `overlap_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
        filename: () => `overlap_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
        exportOptions: { modifier: { page: "all" } },
      }],
    });
  }, [loading, overlapRows, overlapCols]);

  // ───────────────────────── DataTables 更新 ─────────────────────────

  useEffect(() => {
    if (dtProteinRef.current) { const dt = dtProteinRef.current; dt.clear(); if (proteinRows.length) dt.rows.add(proteinRows); dt.draw(false); }
  }, [proteinRows]);

  useEffect(() => {
    if (dtIedbRef.current) { const dt = dtIedbRef.current; dt.clear(); if (epitopeRows.length) dt.rows.add(epitopeRows); dt.draw(false); }
  }, [epitopeRows]);

  useEffect(() => {
    if (dtPmRef.current) { const dt = dtPmRef.current; dt.clear(); if (pmFilteredRows.length) dt.rows.add(pmFilteredRows); dt.draw(false); }
  }, [pmFilteredRows]);

  useEffect(() => {
    if (dtOverlapRef.current) { const dt = dtOverlapRef.current; dt.clear(); if (overlapRows.length) dt.rows.add(overlapRows); dt.draw(false); }
  }, [overlapRows]);

  // ───────────────────────── unmount 時銷毀 ─────────────────────────
  useEffect(() => {
    return () => {
      if (dtProteinRef.current) { dtProteinRef.current.destroy(true); dtProteinRef.current = null; }
      if (dtIedbRef.current) { dtIedbRef.current.destroy(true); dtIedbRef.current = null; }
      if (dtPmRef.current) { dtPmRef.current.destroy(true); dtPmRef.current = null; }
      if (dtOverlapRef.current) { dtOverlapRef.current.destroy(true); dtOverlapRef.current = null; }
      if (mountProteinRef.current) mountProteinRef.current.innerHTML = "";
      if (mountIedbRef.current) mountIedbRef.current.innerHTML = "";
      if (mountPmRef.current) mountPmRef.current.innerHTML = "";
      if (mountOverlapRef.current) mountOverlapRef.current.innerHTML = "";
    };
  }, []);

  // ───────────────────────── Render ─────────────────────────
  return (
    <div style={{ padding: "2rem", position: "relative" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Human Protein Detail</h2>
        <Link to={`/reference?job_id=${encodeURIComponent(jobId)}`}>← Back to Reference</Link>
      </div>

      <p style={{ marginTop: 0, color: "#666" }}>
        Job: <code>{jobId || "(none)"}</code> &nbsp;|&nbsp; UniProt: <code>{humanProteinId || "(none)"}</code>
      </p>

      <div style={{ position: "relative", minHeight: 160 }}>
        <div style={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(255,255,255,0.6)", backdropFilter: "blur(1px)", zIndex: 2,
          visibility: loading ? "visible" : "hidden",
        }}>
          <span>Loading…</span>
        </div>

        {err && <div style={{ color: "tomato", marginBottom: 8 }}>{err}</div>}

        {/* 表一 */}
        <h3 style={{ marginTop: 0 }}>Human Protein Detail</h3>
        <div ref={mountProteinRef} />

        {/* 表二 */}
        <h3 style={{ marginTop: 24 }}>IEDB proofed Epitope in Human Protein</h3>
        <div ref={mountIedbRef} />

        {/* 視覺化：上紅下黑 */}
        <h3 style={{ marginTop: 24 }}>Epitope / Perfect Match Timeline</h3>
        <div ref={vizWrapRef} style={{ width: "100%", overflowX: "hidden", border: "1px solid #eee", borderRadius: 8, padding: 8 }}>
          <svg width="100%" height={height}>
            {/* 刻度線 */}
            <line x1={margin.left} x2={vizWidth - margin.right} y1={axisY} y2={axisY} stroke="#888" strokeWidth="1" />
            {/* 刻度與標籤 */}
            {ticks.map(t => (
              <g key={`tick-${t.p}`} transform={`translate(${t.x}, ${axisY})`}>
                <line y1={-4} y2={4} stroke="#888" strokeWidth="1" />
                <text y={18} textAnchor="middle" fontSize="10" fill="#555">{t.p}</text>
              </g>
            ))}
            {/* IEDB 紅色段（上方），lane 0 最靠近刻度線 */}
            {iedbLayout.placed.map(seg => {
              const x1 = xScale(seg.start);
              const x2 = xScale(seg.end);
              const y = axisY - 8 - seg.lane * (laneH + laneGap);
              return (
                <g key={seg.id} title={`${seg.label} [${seg.start}-${seg.end}]`}>
                  <rect x={x1} y={y - laneH} width={Math.max(1, x2 - x1)} height={laneH} fill="#d33" opacity="0.9" rx="2" />
                </g>
              );
            })}
            {/* Perfect Match 黑色段（下方） */}
            {pmLayout.placed.map(seg => {
              const x1 = xScale(seg.start);
              const x2 = xScale(seg.end);
              const y = axisY + 8 + seg.lane * (laneH + laneGap);
              return (
                <g key={seg.id} title={`${seg.label} [${seg.start}-${seg.end}]`}>
                  <rect x={x1} y={y} width={Math.max(1, x2 - x1)} height={laneH} fill="#000" opacity="0.85" rx="2" />
                </g>
              );
            })}
            {/* 圖例 */}
            <g transform={`translate(${margin.left}, ${margin.top - 8})`}>
              <rect x={0} y={-8} width={12} height={8} fill="#d33" />
              <text x={16} y={-2} fontSize="11" fill="#333">IEDB epitopes (top)</text>
              <rect x={150} y={-8} width={12} height={8} fill="#000" />
              <text x={166} y={-2} fontSize="11" fill="#333">Perfect match (bottom)</text>
              <text x={320} y={-2} fontSize="11" fill="#666">Length = {proteinLength}</text>
            </g>
          </svg>
        </div>

        {/* 表 2.5 */}
        <h3 style={{ marginTop: 24 }}>Perfect Match (filtered by UniProt)</h3>
        <div ref={mountPmRef} />

        {/* 表三 */}
        <h3 style={{ marginTop: 24 }}>IEDB overlapped perfect match Epitope</h3>
        <div ref={mountOverlapRef} />
      </div>
    </div>
  );
}
