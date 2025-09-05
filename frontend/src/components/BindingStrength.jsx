// frontend/src/components/BindingStrength.jsx
import React from "react";

export default function BindingStrength({
  enabled,
  onEnabledChange,
  selected,
  onSelectedChange,
}) {
  const Pill = ({ checked, label, onToggle }) => (
    <button
      type="button"
      onClick={onToggle}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "8px 12px",
        borderRadius: 12,
        border: "none",
        background: "green",
        opacity: checked ? 1 : 0.45,
        color: "#fff",
        cursor: "pointer",
        boxShadow: "0 2px 0 rgba(0,0,0,0.15)",
      }}
      title={checked ? "已選" : "未選"}
    >
      <input type="checkbox" readOnly checked={!!checked} />
      {label}
    </button>
  );

  const toggle = (k) => onSelectedChange({ ...selected, [k]: !selected?.[k] });

  return (
    <div style={{ margin: "8px 0 16px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          border: "1px solid #eee",
          borderRadius: 8,
          background: "#fafafa",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 16 }}>
          Select The Binding Strength
        </div>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={!!enabled}
            onChange={(e) => onEnabledChange(e.target.checked)}
            style={{ width: 40, height: 22 }}
          />
          <span style={{ fontWeight: 600 }}>{enabled ? "On" : "Off"}</span>
        </label>
      </div>

      {enabled && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            padding: "12px 8px",
            border: "1px solid #eee",
            borderTop: "none",
            borderRadius: "0 0 8px 8px",
            background: "#fff",
          }}
        >
          <Pill
            checked={!!selected?.strong}
            onToggle={() => toggle("strong")}
            label="Strong"
          />
          <Pill
            checked={!!selected?.weak}
            onToggle={() => toggle("weak")}
            label="Weak"
          />
        </div>
      )}
    </div>
  );
}
