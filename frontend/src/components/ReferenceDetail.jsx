// frontend/src/components/ReferenceDetail.jsx
import React, { useEffect, useRef, useState, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import $ from "jquery";
import "datatables.net-dt";
import "datatables.net-dt/css/dataTables.dataTables.css";
import "datatables.net-buttons/js/dataTables.buttons.js";
import "datatables.net-buttons/js/buttons.html5.js";
import "datatables.net-buttons-dt/css/buttons.dataTables.css";
import KmerFilter from "./KmerFilter";
import BindingStrength from "./BindingStrength";

const API = import.meta.env?.VITE_API_BASE || "http://localhost:8000";

// 小元件：Filter Button
function FilterButton({ active, onClick, children, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      style={{
        padding: "6px 12px",
        borderRadius: 12,
        border: "1px solid #ddd",
        background: active ? "#333" : "#f6f6f6",
        color: active ? "#fff" : "#333",
        cursor: "pointer",
        boxShadow: active
          ? "0 2px 0 rgba(0,0,0,0.2)"
          : "0 1px 0 rgba(0,0,0,0.08)",
      }}
    >
      {children}
    </button>
  );
}

export default function ReferenceDetail() {
  const [sp] = useSearchParams();
  const jobId = sp.get("job_id") || "";
  const humanProteinId = sp.get("human_protein_id") || "";

  // ─────────── 資料狀態 ───────────
  const [proteinRows, setProteinRows] = useState([]);
  const [epitopeRows, setEpitopeRows] = useState([]);
  const [perfectRows, setPerfectRows] = useState([]);
  const [pmFilteredRows, setPmFilteredRows] = useState([]); // 依 UniProt 過濾
  const [overlapRows, setOverlapRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  // DataTables mount & refs
  const mountProteinRef = useRef(null);
  const dtProteinRef = useRef(null);
  const mountIedbRef = useRef(null);
  const dtIedbRef = useRef(null);
  const mountPmRef = useRef(null);
  const dtPmRef = useRef(null);
  const mountOverlapRef = useRef(null);
  const dtOverlapRef = useRef(null);

  const nameRef = useRef({ jobId, humanProteinId });
  useEffect(() => {
    nameRef.current = { jobId, humanProteinId };
  }, [jobId, humanProteinId]);

  // ─────────── 欄位設定 ───────────
  const proteinCols = useRef([
    {
      title: "Human Protein (UniProt)",
      data: "uniprot_protein",
      defaultContent: "",
    },
    {
      title: "Human Protein Name",
      data: "gene_description",
      defaultContent: "",
    },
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
        const url =
          typeof v === "string" && v.startsWith("http")
            ? v
            : `http://www.iedb.org/epitope/${v}`;
        const label = row?.iedb_iri_num || v;
        return `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
      },
    },
    { title: "Epitope", data: "iedb_epitope", defaultContent: "" },
    { title: "Start", data: "iedb_start", defaultContent: "" },
    { title: "End", data: "iedb_end", defaultContent: "" },
    { title: "Molecule Parent", data: "molecule_parent", defaultContent: "" },
    {
      title: "Parent IRI",
      data: "molecule_parent_iri",
      defaultContent: "",
      render: (v, t) =>
        t === "display" && v
          ? `<a href="${v}" target="_blank" rel="noopener">${v}</a>`
          : v || "",
    },
    { title: "Source Organism", data: "source_organism", defaultContent: "" },
    {
      title: "UniProt (human)",
      data: "iedb_human_protein_id",
      defaultContent: "",
    },
  ]).current;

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
      title: "IEDB_IRI",
      data: "IEDB_IRI",
      defaultContent: "",
      render: (v, t) => {
        if (t !== "display") return v;
        const url = String(v).startsWith("http")
          ? v
          : `http://www.iedb.org/epitope/${v}`;
        const label = (v ?? "").toString().match(/(\d+)$/)?.[1] || v;
        return `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
      },
    },
    {
      title: "IEDB_human_protein_id",
      data: "IEDB_human_protein_id",
      defaultContent: "",
    },
    { title: "IEDB_epitope", data: "IEDB_epitope", defaultContent: "" },
    { title: "IEDB_start", data: "IEDB_start", defaultContent: "" },
    { title: "IEDB_end", data: "IEDB_end", defaultContent: "" },
    { title: "MME(hit)", data: "MME(hit)", defaultContent: "" },
    { title: "MME(hit)_start", data: "MME(hit)_start", defaultContent: "" },
    { title: "MME(hit)_end", data: "MME(hit)_end", defaultContent: "" },
    {
      title: "position_relationship",
      data: "position_relationship",
      defaultContent: "",
    },
  ]).current;

  // ─────────── 二次篩選：K-mer 長度控制 ───────────
  const [kmerFilterOn, setKmerFilterOn] = useState(false);
  const [kmerSel, setKmerSel] = useState({
    6: true,
    7: true,
    8: true,
    9: true,
    ge10: true,
  });
  const [BindingStrengthOn, setBindingStrengthOn] = useState(false);
  const [BindingSel, setBindingSel] = useState({
    strong: true,
    weak: true,
  });

  const getMmeLen = (row) => Number(row?.["length_of_MME(query)"]);

  // 通過長度者的 query_protein_name 清單
  const allowedByLength = useMemo(() => {
    if (!kmerFilterOn) return null; // 表示不限制
    const ok = new Set();
    for (const r of pmFilteredRows || []) {
      const L = getMmeLen(r);
      const pass =
        (L === 6 && kmerSel[6]) ||
        (L === 7 && kmerSel[7]) ||
        (L === 8 && kmerSel[8]) ||
        (L === 9 && kmerSel[9]) ||
        (L >= 10 && kmerSel.ge10);
      if (pass) ok.add(r?.query_protein_name);
    }
    return ok;
  }, [kmerFilterOn, kmerSel, pmFilteredRows]);

  // 依「MME(hit) 名稱」建索引： name -> Set{'partial','full'}
  const mmeRelationByStart = useMemo(() => {
    const mp = new Map();
    for (const r of overlapRows || []) {
      const s = Number(r?.["MME(hit)_start"]);
      if (!Number.isFinite(s)) continue;

      const rel = String(r?.position_relationship ?? "").toLowerCase();
      const set = mp.get(s) || new Set();

      if (rel.includes("partial")) set.add("partial");
      if (
        rel.includes("cover") ||
        rel.includes("covers") ||
        rel.includes("equal") ||
        rel.includes("full")
      ) {
        set.add("full");
      }
      mp.set(s, set);
    }
    return mp;
  }, [overlapRows]);

  // 只控制 MME(黑條) 的顯示；IEDB(紅條) 不吃這個
  // 只控制 MME(黑條) 的顯示；IEDB(紅條) 不受影響
  const shouldShowMME = (seg) => {
    // 開關關著 → 全部顯示
    if (!BindingStrengthOn) return true;

    const strongOn = !!BindingSel?.strong;
    const weakOn = !!BindingSel?.weak;

    // 兩顆都沒勾 → 全部顯示
    if (!strongOn && !weakOn) return true;

    // 有勾任一顆 → 依 overlap 類型過濾（用 start 當 key）
    const kinds = mmeRelationByStart.get(Number(seg.start)); // Set{'partial','full'} | undefined
    if (!kinds) return false; // 有勾時，沒任何 overlap 的段要隱藏

    // 規則：
    // Strong only → full
    if (strongOn && !weakOn) return kinds.has("full");
    // Weak only   → partial
    if (weakOn && !strongOn) return kinds.has("partial");
    // Strong + Weak → partial 或 full 都可
    return kinds.has("partial") || kinds.has("full");
  };

  // ─────────── 載入資料 ───────────
  useEffect(() => {
    let cancelled = false;
    async function loadProteinAndIEDB() {
      setLoading(true);
      setErr("");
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
        if (!cancelled) {
          setErr("載入資料時發生問題");
          setProteinRows([]);
          setEpitopeRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (humanProteinId) loadProteinAndIEDB();
    return () => {
      cancelled = true;
    };
  }, [API, humanProteinId, jobId]);

  useEffect(() => {
    let cancelled = false;
    async function loadPerfect() {
      if (!jobId) {
        setPerfectRows([]);
        return;
      }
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
    return () => {
      cancelled = true;
    };
  }, [API, jobId]);

  // 依 UniProt 過濾 Perfect Match
  useEffect(() => {
    const hp = (humanProteinId || "").toUpperCase();
    const filtered = Array.isArray(perfectRows)
      ? perfectRows.filter(
          (r) => String(r?.hit_human_protein_id || "").toUpperCase() === hp
        )
      : [];
    setPmFilteredRows(filtered);
  }, [perfectRows, humanProteinId]);

  // 交給後端合併 overlap
  useEffect(() => {
    let cancelled = false;
    async function merge() {
      if (!humanProteinId) {
        setOverlapRows([]);
        return;
      }
      if (!Array.isArray(perfectRows) || !Array.isArray(epitopeRows)) {
        setOverlapRows([]);
        return;
      }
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
    return () => {
      cancelled = true;
    };
  }, [API, humanProteinId, perfectRows, epitopeRows]);

  // ─────────── IEDB/PM 視覺化資料 ───────────
  // 依長度過濾後的 PM rows（若未開啟過濾則直通）
  const pmRowsAfterLength = useMemo(() => {
    if (!allowedByLength) return pmFilteredRows;
    const ok = allowedByLength;
    return pmFilteredRows.filter((r) => ok.has(r.query_protein_name));
  }, [pmFilteredRows, allowedByLength]);

  const iedbSegments = useMemo(() => {
    return epitopeRows
      .map((r, idx) => {
        const s = Number(r?.iedb_start);
        const e = Number(r?.iedb_end);
        if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
        return {
          id: `iedb-${idx}`,
          start: Math.max(1, s),
          end: Math.max(s, e),
          label: r?.iedb_epitope || "",
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.start - b.start || a.end - b.end);
  }, [epitopeRows]);

  const pmSegments = useMemo(() => {
    return pmRowsAfterLength
      .map((r, idx) => {
        const s = Number(r?.["MME(hit)_start"]);
        const e = Number(r?.["MME(hit)_end"]);
        if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
        const mmeQuery = (r?.["MME(query)"] ?? "").toString().trim();
        const mmeHit = (r?.["MME(hit)"] ?? "").toString().trim();
        const mmeName = mmeHit || mmeQuery || "(MME)";
        return {
          id: `pm-${idx}`,
          start: Math.max(1, s),
          end: Math.max(s, e),
          name: mmeName,
          queryName: r?.query_protein_name || "",
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.start - b.start || a.end - b.end);
  }, [pmRowsAfterLength]);

  function layoutLanes(segments) {
    const lanes = [];
    const placed = [];
    for (const seg of segments) {
      let laneIdx = 0;
      while (laneIdx < lanes.length && seg.start <= lanes[laneIdx])
        laneIdx += 1;
      if (laneIdx === lanes.length) lanes.push(seg.end);
      else lanes[laneIdx] = seg.end;
      placed.push({ ...seg, lane: laneIdx });
    }
    return { placed, laneCount: lanes.length };
  }

  const iedbLayout = useMemo(() => layoutLanes(iedbSegments), [iedbSegments]);
  const pmLayout = useMemo(() => layoutLanes(pmSegments), [pmSegments]);

  // 畫布 & 座標轉換
  const vizWrapRef = useRef(null);
  const [vizWidth, setVizWidth] = useState(800);
  useEffect(() => {
    if (!vizWrapRef.current) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0].contentRect.width;
      if (w > 0) setVizWidth(w);
    });
    ro.observe(vizWrapRef.current);
    return () => ro.disconnect();
  }, []);

  const proteinLength = useMemo(() => {
    const lenFromPM = Number(pmRowsAfterLength?.[0]?.hit_human_protein_length);
    if (Number.isFinite(lenFromPM) && lenFromPM > 0) return lenFromPM;
    const maxIEDB = Math.max(
      0,
      ...epitopeRows.map((r) => Number(r?.iedb_end)).filter(Number.isFinite)
    );
    const maxPM = Math.max(
      0,
      ...pmRowsAfterLength
        .map((r) => Number(r?.["MME(hit)_end"]))
        .filter(Number.isFinite)
    );
    return Math.max(maxIEDB, maxPM) || 1;
  }, [pmRowsAfterLength, epitopeRows]);

  const margin = { top: 24, right: 16, bottom: 28, left: 48 };
  const laneH = 10;
  const laneGap = 4;

  const topH = iedbLayout.laneCount * (laneH + laneGap);
  const bottomH = Math.max(1, pmLayout.laneCount) * (laneH + laneGap);
  const axisY = margin.top + topH + 6;
  const height = axisY + 6 + bottomH + margin.bottom;

  const innerW = Math.max(1, vizWidth - margin.left - margin.right);
  const xScale = (pos) =>
    margin.left +
    Math.max(0, Math.min(1, (pos - 1) / Math.max(1, proteinLength - 1))) *
      innerW;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const p = Math.round(1 + t * (proteinLength - 1));
    return { p, x: xScale(p) };
  });

  // ─────────── IEDB 類別過濾（All / Full / Partial）───────────
  const [iedbFilter, setIedbFilter] = useState("all"); // 'all' | 'mme'

  // 從 overlapRows 蒐集每個 IEDB 片段的類別（以 start-end 做 key）
  const iedbRelationBySpan = useMemo(() => {
    const mp = new Map(); // key: "start-end" -> Set<'partial'|'full'>
    for (const r of overlapRows || []) {
      const s = Number(r?.IEDB_start);
      const e = Number(r?.IEDB_end);
      if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
      const key = `${Math.max(1, s)}-${Math.max(s, e)}`;
      const rel = String(r?.position_relationship || "").toLowerCase();
      const set = mp.get(key) || new Set();
      if (rel.includes("partial")) set.add("partial");
      if (
        rel.includes("cover") ||
        rel.includes("equal") ||
        rel.includes("full")
      )
        set.add("full");
      mp.set(key, set);
    }
    return mp;
  }, [overlapRows]);

  const shouldShowIEDB = (seg) => {
    if (iedbFilter === "all") return true;
    const key = `${seg.start}-${seg.end}`;
    const set = iedbRelationBySpan.get(key);
    return !!set && (set.has("partial") || set.has("full"));
  };

  // ─────────── 二次查詢（勾選 & Submit） ───────────
  const [selectedProteins, setSelectedProteins] = useState([]);
  const [appliedProteins, setAppliedProteins] = useState([]); // Submit 後套用
  const mountResultRef = useRef(null);
  const dtResultRef = useRef(null);

  const pmRowsForTable = useMemo(() => {
    // ① 先吃「k-mer 長度」再吃「使用者勾選的 query_protein」
    const base = (pmRowsAfterLength || []).filter((r) =>
      appliedProteins.includes(r?.query_protein_name)
    );

    // ② Binding 開關關掉或兩顆都沒勾 → 不再進一步過濾
    if (!BindingStrengthOn || (!BindingSel?.strong && !BindingSel?.weak)) {
      return base;
    }

    // ③ 有勾 Strong/Weak → 用 MME(hit)_start 判斷 full/partial
    const strongOn = !!BindingSel?.strong;
    const weakOn = !!BindingSel?.weak;

    return base.filter((r) => {
      const s = Number(r?.["MME(hit)_start"]);
      if (!Number.isFinite(s)) return false; // 沒起點 → 隱藏
      const kinds = mmeRelationByStart.get(s); // Set | undefined
      if (!kinds) return false; // 有勾時，沒 overlap → 隱藏
      if (strongOn && !weakOn) return kinds.has("full"); // 只 Strong
      if (weakOn && !strongOn) return kinds.has("partial"); // 只 Weak
      return kinds.has("partial") || kinds.has("full"); // 兩者皆勾
    });
  }, [
    pmRowsAfterLength,
    appliedProteins,
    BindingStrengthOn,
    BindingSel,
    mmeRelationByStart,
  ]);

  // 依長度過濾後的「可選 query 名單」
  const selectableNames = useMemo(() => {
    const names = Array.from(
      new Set((pmRowsAfterLength ?? []).map((r) => r.query_protein_name))
    ).filter(Boolean);
    return names;
  }, [pmRowsAfterLength]);

  // 預設全選（當資料或長度選項變化時）
  useEffect(() => {
    setSelectedProteins(selectableNames);
    setAppliedProteins(selectableNames);
  }, [selectableNames]);

  // 結果表 DataTable
  useEffect(() => {
    if (!mountResultRef.current) return;

    const tableData = selectableNames.map((name) => ({
      query_protein_name: name,
      epitope_count: 1,
      checked: appliedProteins.includes(name),
    }));

    if (dtResultRef.current) {
      dtResultRef.current.destroy(true);
      dtResultRef.current = null;
    }
    mountResultRef.current.innerHTML = "";

    const el = document.createElement("table");
    el.style.width = "100%";
    mountResultRef.current.appendChild(el);

    const dt = $(el).DataTable({
      data: tableData,
      columns: [
        {
          title: "<input type='checkbox' id='selectAll' /> Select All",
          data: null,
          orderable: false,
          render: (data, type, row) =>
            `<input type="checkbox" class="row-select" data-id="${
              row.query_protein_name
            }" ${row.checked ? "checked" : ""}>`,
        },
        { title: "query_protein_name", data: "query_protein_name" },
        { title: "epitope_count", data: "epitope_count" },
      ],
      paging: false,
      searching: false,
      info: false,
      scrollX: true,
    });
    dtResultRef.current = dt;

    $(el).off("change", ".row-select");
    $(el).on("change", ".row-select", function () {
      const id = $(this).data("id");
      const isChecked = $(this).is(":checked");
      setSelectedProteins((prev) =>
        isChecked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id)
      );
    });

    $(el).off("change", "#selectAll");
    $(el).on("change", "#selectAll", function () {
      const checked = this.checked;
      $(".row-select", el).prop("checked", checked).trigger("change");
    });
  }, [selectableNames, appliedProteins]);

  // ─────────── DataTables 初始化與更新 ───────────
  useEffect(() => {
    if (dtProteinRef.current || !mountProteinRef.current || loading) return;
    const el = document.createElement("table");
    el.style.width = "100%";
    mountProteinRef.current.appendChild(el);
    dtProteinRef.current = $(el).DataTable({
      data: proteinRows,
      columns: proteinCols,
      responsive: true,
      scrollX: true,
      autoWidth: false,
      searching: false,
      paging: false,
      info: false,
      dom: '<"dt-top"<"dt-left"B>>rtip',
      buttons: [
        {
          extend: "csvHtml5",
          text: "Download CSV (Protein)",
          title: () =>
            `protein_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
          filename: () =>
            `protein_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
          exportOptions: { modifier: { page: "all" } },
        },
      ],
    });
  }, [loading, proteinRows, proteinCols]);

  useEffect(() => {
    if (dtIedbRef.current || !mountIedbRef.current || loading) return;
    const el = document.createElement("table");
    el.style.width = "100%";
    mountIedbRef.current.appendChild(el);
    dtIedbRef.current = $(el).DataTable({
      data: epitopeRows,
      columns: iedbCols,
      responsive: true,
      scrollX: true,
      autoWidth: false,
      searching: true,
      paging: true,
      pageLength: 10,
      info: true,
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [
        {
          extend: "csvHtml5",
          text: "Download CSV (IEDB)",
          title: () =>
            `iedb_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
          filename: () =>
            `iedb_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
          exportOptions: { modifier: { page: "all" } },
        },
      ],
    });
  }, [loading, epitopeRows, iedbCols]);

  useEffect(() => {
    if (dtPmRef.current || !mountPmRef.current || loading) return;
    const el = document.createElement("table");
    el.style.width = "100%";
    mountPmRef.current.appendChild(el);
    dtPmRef.current = $(el).DataTable({
      data: pmRowsForTable,
      columns: pmCols,
      responsive: true,
      scrollX: true,
      autoWidth: false,
      searching: true,
      paging: true,
      pageLength: 10,
      info: true,
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [
        {
          extend: "csvHtml5",
          text: "Download CSV (PerfectMatch - filtered)",
          title: () =>
            `perfect_match_filtered_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
          filename: () =>
            `perfect_match_filtered_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
          exportOptions: { modifier: { page: "all" } },
        },
      ],
    });
  }, [loading, pmRowsForTable, pmCols]);

  useEffect(() => {
    if (dtOverlapRef.current || !mountOverlapRef.current || loading) return;
    const el = document.createElement("table");
    el.style.width = "100%";
    mountOverlapRef.current.appendChild(el);
    dtOverlapRef.current = $(el).DataTable({
      data: overlapRows,
      columns: overlapCols,
      responsive: true,
      scrollX: true,
      autoWidth: false,
      searching: true,
      paging: true,
      pageLength: 10,
      info: true,
      dom: '<"dt-top"<"dt-left"B><"dt-right"f>>rtip',
      buttons: [
        {
          extend: "csvHtml5",
          text: "Download CSV (Overlap)",
          title: () =>
            `overlap_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
          filename: () =>
            `overlap_${nameRef.current.jobId}_${nameRef.current.humanProteinId}`,
          exportOptions: { modifier: { page: "all" } },
        },
      ],
    });
  }, [loading, overlapRows, overlapCols]);

  useEffect(() => {
    if (dtProteinRef.current) {
      const dt = dtProteinRef.current;
      dt.clear();
      if (proteinRows.length) dt.rows.add(proteinRows);
      dt.draw(false);
    }
  }, [proteinRows]);
  useEffect(() => {
    if (dtIedbRef.current) {
      const dt = dtIedbRef.current;
      dt.clear();
      if (epitopeRows.length) dt.rows.add(epitopeRows);
      dt.draw(false);
    }
  }, [epitopeRows]);
  useEffect(() => {
    if (dtPmRef.current) {
      const dt = dtPmRef.current;
      dt.clear();
      if (pmRowsForTable.length) dt.rows.add(pmRowsForTable);
      dt.draw(false);
    }
  }, [pmRowsForTable]);
  useEffect(() => {
    if (dtOverlapRef.current) {
      const dt = dtOverlapRef.current;
      dt.clear();
      if (overlapRows.length) dt.rows.add(overlapRows);
      dt.draw(false);
    }
  }, [overlapRows]);

  // ─────────── 卸載時清理 ───────────
  useEffect(() => {
    return () => {
      if (dtProteinRef.current) {
        dtProteinRef.current.destroy(true);
        dtProteinRef.current = null;
      }
      if (dtIedbRef.current) {
        dtIedbRef.current.destroy(true);
        dtIedbRef.current = null;
      }
      if (dtPmRef.current) {
        dtPmRef.current.destroy(true);
        dtPmRef.current = null;
      }
      if (dtOverlapRef.current) {
        dtOverlapRef.current.destroy(true);
        dtOverlapRef.current = null;
      }
      if (mountProteinRef.current) mountProteinRef.current.innerHTML = "";
      if (mountIedbRef.current) mountIedbRef.current.innerHTML = "";
      if (mountPmRef.current) mountPmRef.current.innerHTML = "";
      if (mountOverlapRef.current) mountOverlapRef.current.innerHTML = "";
      if (dtResultRef.current) {
        dtResultRef.current.destroy(true);
        dtResultRef.current = null;
      }
      if (mountResultRef.current) mountResultRef.current.innerHTML = "";
    };
  }, []);

  // ─────────── 滑鼠座標顯示（SVG + tooltip）───────────
  const [hover, setHover] = useState(null); // { pos, xSvg, left, top }
  const svgRef = useRef(null);

  function clientXToProteinPos(clientX) {
    if (!svgRef.current || !vizWrapRef.current) return null;
    const svgRect = svgRef.current.getBoundingClientRect();
    const wrapRect = vizWrapRef.current.getBoundingClientRect();
    const xInner = clientX - svgRect.left - margin.left;
    const t = Math.max(0, Math.min(1, xInner / innerW)); // 0~1
    const pos = Math.round(1 + t * (Math.max(1, proteinLength) - 1));
    const xSvg = margin.left + t * innerW;
    const left = clientX - wrapRect.left + 10;
    return { pos, xSvg, left };
  }

  // 點擊顯示段資訊（IEDB / MME）
  const [focus, setFocus] = useState(null);
  function showSegmentInfo(kind, { name, start, end }, ev) {
    if (!vizWrapRef.current) return;
    const wrapRect = vizWrapRef.current.getBoundingClientRect();
    setFocus({
      kind,
      name,
      start,
      end,
      left: ev.clientX - wrapRect.left + 12,
      top: ev.clientY - wrapRect.top + 12,
    });
  }

  // ─────────── Render ───────────
  return (
    <div style={{ padding: "2rem", position: "relative" }}>
      <div
        style={{
          display: "flex",
          gap: 12,
          alignItems: "center",
          marginBottom: 10,
        }}
      >
        <h2 style={{ margin: 0 }}>Detail Page</h2>
        <Link to={`/reference?job_id=${encodeURIComponent(jobId)}`}>
          ← Back to Reference
        </Link>
      </div>

      <p style={{ marginTop: 0, color: "#666" }}>
        Job: <code>{jobId || "(none)"}</code> &nbsp;|&nbsp; UniProt:{" "}
        <code>{humanProteinId || "(none)"}</code>
      </p>

      <div style={{ position: "relative", minHeight: 160 }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(255,255,255,0.6)",
            backdropFilter: "blur(1px)",
            zIndex: 2,
            visibility: loading ? "visible" : "hidden",
          }}
        >
          <span>Loading…</span>
        </div>

        {err && <div style={{ color: "tomato", marginBottom: 8 }}>{err}</div>}

        {/* 表一：Protein（卡片式框） */}
        <div
          style={{
            border: "1px solid rgba(204,204,204,0.1)",
            borderRadius: "8px",
            padding: "16px",
            marginBottom: "24px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.9)",
          }}
        >
          <h3 style={{ marginTop: 0, textAlign: "center" }}>
            Human Protein Detail
          </h3>
          <div ref={mountProteinRef} />
        </div>

        {/* 結果 + 二次篩選 */}
        <div
          style={{
            border: "1px solid rgba(204,204,204,0.1)",
            borderRadius: "8px",
            padding: "16px",
            marginBottom: "24px",
            boxShadow: "0 2px 4px rgba(0,0,0,0.5)",
          }}
        >
          <h2 style={{ fontWeight: "bold" }}>Result & Secondary Filter</h2>
          <div
            style={{
              border: "1px solid rgba(204,204,204,0.1)",
              borderRadius: "8px",
              padding: "16px",
              boxShadow: "0 2px 4px rgba(0,0,0,0.5)",
            }}
          >
            <h3 style={{ marginTop: 24, textAlign: "center" }}>
              IEDB proofed Epitope in Human Protein
            </h3>
            <div ref={mountIedbRef} />

            <h3 style={{ marginTop: 24, textAlign: "center" }}>
              IEDB overlapped perfect match Epitope
            </h3>
            <div ref={mountOverlapRef} />

            {/* 二次查詢 Result Table */}
            <h3 style={{ marginTop: 24, textAlign: "center" }}>Result Table</h3>
            <KmerFilter
              enabled={kmerFilterOn}
              onEnabledChange={setKmerFilterOn}
              selected={kmerSel}
              onSelectedChange={setKmerSel}
            />
            <BindingStrength
              enabled={BindingStrengthOn}
              onEnabledChange={setBindingStrengthOn}
              selected={BindingSel}
              onSelectedChange={setBindingSel}
            />
            <div ref={mountResultRef} />

            <div style={{ display: "flex", justifyContent: "center" }}>
              <button
                style={{
                  marginTop: 8,
                  padding: "8px 16px",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
                onClick={() => setAppliedProteins(selectedProteins)}
                title="Apply selection"
              >
                Submit
              </button>
            </div>
          </div>

          {/* 視覺化：上紅下黑 */}
          <h2 style={{ fontWeight: "bold" }}>Secondary Filter Result</h2>
          <div
            style={{
              border: "1px solid rgba(204,204,204,0.1)",
              borderRadius: "8px",
              padding: "16px",
              boxShadow: "0 2px 4px rgba(0,0,0,0.5)",
            }}
          >
            <h3 style={{ marginTop: 24 }}>Epitope Plot</h3>

            {/* 這裡是三顆 IEDB 類別切換鈕 */}
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 8,
              }}
            >
              <FilterButton
                active={iedbFilter === "all"}
                onClick={() => setIedbFilter("all")}
                title="Show all IEDB epitopes"
              >
                All
              </FilterButton>
              {/*<FilterButton
                active={iedbFilter === "mme"}
                onClick={() => setIedbFilter("mme")}
                title="IEDB with any MME overlap"
              >
                MME Related Evidence
              </FilterButton>*/}
            </div>

            <div
              ref={vizWrapRef}
              style={{
                width: "100%",
                overflowX: "hidden",
                border: "1px solid #eee",
                borderRadius: 8,
                padding: 8,
                position: "relative",
              }}
            >
              <svg
                ref={svgRef}
                width="100%"
                height={height}
                onMouseMove={(e) => {
                  const hit = clientXToProteinPos(e.clientX);
                  if (!hit) return;
                  const wrapTop =
                    vizWrapRef.current.getBoundingClientRect().top;
                  setHover({ ...hit, top: e.clientY - wrapTop + 12 });
                }}
                onMouseLeave={() => setHover(null)}
                onClick={() => setFocus(null)}
              >
                {/* baseline */}
                <line
                  x1={margin.left}
                  x2={vizWidth - margin.right}
                  y1={axisY}
                  y2={axisY}
                  stroke="#888"
                  strokeWidth="1"
                />

                {/* ticks */}
                {ticks.map((t) => (
                  <g
                    key={`tick-${t.p}`}
                    transform={`translate(${t.x}, ${axisY})`}
                  >
                    <line y1={-4} y2={4} stroke="#888" strokeWidth="1" />
                    <text y={18} textAnchor="middle" fontSize="10" fill="#555">
                      {t.p}
                    </text>
                  </g>
                ))}

                {/* IEDB（上方，紅）— 依 iedbFilter 過濾 */}
                {iedbLayout.placed.filter(shouldShowIEDB).map((seg) => {
                  const x1 = xScale(seg.start);
                  const x2 = xScale(seg.end);
                  const y = axisY - 8 - seg.lane * (laneH + laneGap);
                  const active =
                    focus &&
                    focus.kind === "IEDB" &&
                    focus.start === seg.start &&
                    focus.end === seg.end;
                  return (
                    <g
                      key={seg.id}
                      title={`${seg.label} [${seg.start}-${seg.end}]`}
                      onClick={(e) => {
                        e.stopPropagation();
                        showSegmentInfo(
                          "IEDB",
                          {
                            name: seg.label || "Epitope",
                            start: seg.start,
                            end: seg.end,
                          },
                          e
                        );
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      <rect
                        x={x1}
                        y={y - laneH}
                        width={Math.max(1, x2 - x1)}
                        height={laneH}
                        fill="#d33"
                        opacity="0.9"
                        rx="2"
                        stroke={active ? "#333" : "none"}
                        strokeWidth={active ? 1.5 : 0}
                      />
                    </g>
                  );
                })}

                {/* Perfect Match（下方，黑）—需同時通過：長度過濾 + 使用者勾選 */}
                {pmLayout.placed
                  .filter((seg) => appliedProteins.includes(seg.queryName))
                  .filter(shouldShowMME)
                  .map((seg) => {
                    const x1 = xScale(seg.start);
                    const x2 = xScale(seg.end);
                    const y = axisY + 8 + seg.lane * (laneH + laneGap);
                    const active =
                      focus &&
                      focus.kind === "MME" &&
                      focus.start === seg.start &&
                      focus.end === seg.end;
                    return (
                      <g
                        key={seg.id}
                        title={`${seg.name} [${seg.start}-${seg.end}]`}
                        onClick={(e) => {
                          e.stopPropagation();
                          showSegmentInfo(
                            "MME",
                            { name: seg.name, start: seg.start, end: seg.end },
                            e
                          );
                        }}
                        style={{ cursor: "pointer" }}
                      >
                        <rect
                          x={x1}
                          y={y}
                          width={Math.max(1, x2 - x1)}
                          height={laneH}
                          fill="#000"
                          opacity="0.85"
                          rx="2"
                          stroke={active ? "#555" : "none"}
                          strokeWidth={active ? 1.5 : 0}
                        />
                      </g>
                    );
                  })}

                {/* 圖例 */}
                <g transform={`translate(${margin.left}, ${margin.top - 8})`}>
                  <rect x={0} y={-8} width={12} height={8} fill="#d33" />
                  <text x={16} y={-2} fontSize="11" fill="#333">
                    IEDB epitopes (top)
                  </text>
                  <rect x={150} y={-8} width={12} height={8} fill="#000" />
                  <text x={166} y={-2} fontSize="11" fill="#333">
                    Perfect match (bottom)
                  </text>
                  <text x={320} y={-2} fontSize="11" fill="#666">
                    Length = {proteinLength}
                  </text>
                  {iedbFilter !== "all" && (
                    <text x={420} y={-2} fontSize="11" fill="#666">
                      IEDB filter: {iedbFilter}
                    </text>
                  )}
                </g>

                {/* 滑鼠輔助線與座標 */}
                {hover && (
                  <g pointerEvents="none">
                    <line
                      x1={hover.xSvg}
                      x2={hover.xSvg}
                      y1={margin.top - 6}
                      y2={height - margin.bottom + 6}
                      stroke="#999"
                      strokeDasharray="4,4"
                    />
                    <text
                      x={hover.xSvg + 6}
                      y={margin.top - 10}
                      fontSize="11"
                      fill="#333"
                    >
                      pos {hover.pos}
                    </text>
                  </g>
                )}
              </svg>

              {/* 浮動座標 tooltip */}
              {hover && (
                <div
                  style={{
                    position: "absolute",
                    left: hover.left,
                    top: hover.top,
                    background: "rgba(0,0,0,0.75)",
                    color: "#fff",
                    padding: "4px 6px",
                    borderRadius: 4,
                    fontSize: 12,
                    pointerEvents: "none",
                    userSelect: "none",
                    transform: "translateY(-50%)",
                    whiteSpace: "nowrap",
                  }}
                >
                  pos: {hover.pos}
                </div>
              )}

              {/* 點選段資訊卡 */}
              {focus && (
                <div
                  style={{
                    position: "absolute",
                    left: focus.left,
                    top: focus.top,
                    background: "#111",
                    color: "#fff",
                    padding: "8px 10px",
                    borderRadius: 6,
                    fontSize: 12,
                    lineHeight: 1.4,
                    boxShadow: "0 6px 16px rgba(0,0,0,0.25)",
                    whiteSpace: "nowrap",
                    pointerEvents: "auto",
                    zIndex: 5,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                  >
                    <strong style={{ textTransform: "uppercase" }}>
                      {focus.kind}
                    </strong>
                    <button
                      onClick={() => setFocus(null)}
                      style={{
                        all: "unset",
                        cursor: "pointer",
                        padding: "2px 6px",
                        borderRadius: 4,
                        background: "rgba(255,255,255,0.15)",
                      }}
                      title="Close"
                    >
                      ×
                    </button>
                  </div>
                  <div>Name：{focus.name}</div>
                  <div>Start：{focus.start}</div>
                  <div>End：{focus.end}</div>
                </div>
              )}
            </div>

            {/* Perfect Match（依 UniProt + 長度過濾的表） */}
            <h3 style={{ marginTop: 24 }}>Epitope Plot Detail</h3>
            <div ref={mountPmRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
