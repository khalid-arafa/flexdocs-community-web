"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import Button from "@/components/Button";
import { parseJsonText } from "@/utils/json";

const TYPE_OPTIONS = [
  { value: "string", label: "String" },
  { value: "number", label: "Number" },
  { value: "boolean", label: "Boolean" },
  { value: "null", label: "Null" },
  { value: "date", label: "Date" },
  { value: "objectId", label: "ObjectId" },
  { value: "object", label: "Object" },
  { value: "array", label: "Array" },
];

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const FIELD_KEY_RE = /^\$|\.|^(__proto__|prototype|constructor)$/;

let rowId = 0;
function nextId() {
  rowId += 1;
  return `field-${rowId}`;
}

function detectType(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (value instanceof Date) return "date";
  if (typeof value === "object") {
    if (value.$oid) return "objectId";
    if (value.$date) return "date";
    return "object";
  }
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  // The API serializes Dates as ISO strings and ObjectIds as 24-char hex
  // strings. Auto-detect those exact shapes so re-saving an untouched field
  // does not silently downgrade it to a plain string.
  if (typeof value === "string" && ISO_DATE_RE.test(value)) return "date";
  if (typeof value === "string" && OBJECT_ID_RE.test(value)) return "objectId";
  return "string";
}

function valueForRow(value, type) {
  if (type === "null") return "";
  if (type === "object" || type === "array")
    return JSON.stringify(value, null, 2);
  if (type === "objectId") return value?.$oid || value || "";
  if (type === "date") {
    const raw = value?.$date ?? value;
    if (raw instanceof Date) return raw.toISOString();
    if (typeof raw === "object" && raw.$numberLong) return String(raw.$numberLong);
    return String(raw ?? "");
  }
  return String(value ?? "");
}

function rowsFromData(data) {
  return Object.keys(data || {})
    .filter((key) => key !== "_id")
    .map((key) => {
      const type = detectType(data[key]);
      return {
        id: nextId(),
        key,
        type,
        value: valueForRow(data[key], type),
      };
    });
}

function rowValue(row) {
  switch (row.type) {
    case "string":
      return row.value;
    case "date": {
      if (!row.value.trim())
        throw new Error(`"${row.key}" must be a date`);
      const date = new Date(row.value);
      if (Number.isNaN(date.getTime()))
        throw new Error(`"${row.key}" must be a valid date`);
      return { $date: date.toISOString() };
    }
    case "number": {
      const number = Number(row.value);
      if (row.value.trim() === "" || !Number.isFinite(number))
        throw new Error(`"${row.key}" must be a number`);
      return number;
    }
    case "boolean":
      return row.value === "true";
    case "null":
      return null;
    case "objectId": {
      const id = row.value.trim();
      if (!OBJECT_ID_RE.test(id))
        throw new Error(`"${row.key}" must be a 24-character ObjectId`);
      return { $oid: id };
    }
    case "object":
    case "array": {
      let parsed;
      try {
        parsed = JSON.parse(row.value);
      } catch {
        throw new Error(`"${row.key}" contains invalid JSON`);
      }
      if (row.type === "array" && !Array.isArray(parsed))
        throw new Error(`"${row.key}" must be an array`);
      if (row.type === "object" && (parsed === null || Array.isArray(parsed) || typeof parsed !== "object"))
        throw new Error(`"${row.key}" must be an object`);
      return parsed;
    }
    default:
      return row.value;
  }
}

// Object/array field values are JSON text. Validate them separately so the
// user gets a specific, per-field message before the document is submitted.
function rowValueJsonError(row) {
  if (row.type !== "object" && row.type !== "array") return "";
  const label = row.key || "value";
  const parsed = parseJsonText(row.value);
  if (!parsed.ok) return `"${label}" is not valid JSON: ${parsed.error}`;
  if (row.type === "array" && !Array.isArray(parsed.value))
    return `"${label}" must be an array`;
  if (
    row.type === "object" &&
    (parsed.value === null ||
      Array.isArray(parsed.value) ||
      typeof parsed.value !== "object")
  )
    return `"${label}" must be an object`;
  return "";
}

function rowsToObject(rows) {
  const out = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (!key) continue;
    if (FIELD_KEY_RE.test(key))
      throw new Error(`Field name "${key}" is not allowed`);
    if (Object.prototype.hasOwnProperty.call(out, key))
      throw new Error(`Duplicate field name "${key}"`);
    out[key] = rowValue(row);
  }
  return out;
}

function safeJson(data) {
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return "{}";
  }
}

export default function DocumentDataEditor({ data, onSave, onCancel }) {
  const sourceKey = useMemo(() => safeJson(data || {}), [data]);
  const [rows, setRows] = useState(() => rowsFromData(data || {}));
  const [jsonText, setJsonText] = useState(sourceKey);
  const [activeTab, setActiveTab] = useState("fields");
  const [error, setError] = useState("");
  const [rowErrors, setRowErrors] = useState({});

  useEffect(() => {
    setRows(rowsFromData(data || {}));
    setJsonText(sourceKey);
    setError("");
    setRowErrors({});
    setActiveTab("fields");
  }, [sourceKey]);

  const syncFromRows = (nextRows) => {
    setRows(nextRows);
    try {
      setJsonText(safeJson(rowsToObject(nextRows)));
      setError("");
    } catch {
      // Leave the JSON tab at its last valid text while the fields are mid-edit.
    }
  };

  const validateRow = (row) => {
    const message = rowValueJsonError(row);
    setRowErrors((prev) => ({ ...prev, [row.id]: message }));
    return !message;
  };

  const validateRows = (nextRows) => {
    const nextErrors = {};
    for (const row of nextRows) {
      const message = rowValueJsonError(row);
      if (message) nextErrors[row.id] = message;
    }
    setRowErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const updateRow = (id, patch) => {
    const next = rows.map((row) => (row.id === id ? { ...row, ...patch } : row));
    syncFromRows(next);
    // Only re-check a row whose error is already visible, so typing does not
    // turn into a wall of red while the value is still incomplete.
    if (
      patch.type !== undefined ||
      Object.prototype.hasOwnProperty.call(rowErrors, id)
    ) {
      const updated = next.find((row) => row.id === id);
      setRowErrors((prev) => ({
        ...prev,
        [id]: updated ? rowValueJsonError(updated) : "",
      }));
    }
  };

  const addRow = () => {
    syncFromRows([
      ...rows,
      { id: nextId(), key: "", type: "string", value: "" },
    ]);
  };

  const removeRow = (id) => {
    syncFromRows(rows.filter((row) => row.id !== id));
    setRowErrors((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, id)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleJsonChange = (text) => {
    setJsonText(text);
    const parsed = parseJsonText(text);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (parsed.value === null || Array.isArray(parsed.value) || typeof parsed.value !== "object") {
      setError("Document data must be a JSON object");
      return;
    }
    setRows(rowsFromData(parsed.value));
    setRowErrors({});
    setError("");
  };

  const switchTab = (tab) => {
    if (tab === "fields" && activeTab === "json") {
      const parsed = parseJsonText(jsonText);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      if (parsed.value === null || Array.isArray(parsed.value) || typeof parsed.value !== "object") {
        setError("Document data must be a JSON object");
        return;
      }
      setRows(rowsFromData(parsed.value));
      setRowErrors({});
      setError("");
    }
    if (tab === "json" && activeTab === "fields") {
      try {
        setJsonText(safeJson(rowsToObject(rows)));
        setError("");
      } catch (buildError) {
        setError(buildError.message);
        return;
      }
    }
    setActiveTab(tab);
  };

  const handleSave = () => {
    if (activeTab === "json") {
      const parsed = parseJsonText(jsonText);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      if (parsed.value === null || Array.isArray(parsed.value) || typeof parsed.value !== "object") {
        setError("Document data must be a JSON object");
        return;
      }
      setError("");
      onSave?.(parsed.value);
      return;
    }

    if (!validateRows(rows)) {
      setError("Fix the highlighted JSON fields before saving.");
      return;
    }
    try {
      const payload = rowsToObject(rows);
      setError("");
      onSave?.(payload);
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  return (
    <div className="flex flex-col w-full">
      <div className="flex items-center gap-3 border-b border-gray-200 mb-3">
        {["fields", "json"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => switchTab(tab)}
            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              activeTab === tab
                ? "border-brand text-brand"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab === "fields" ? "Fields" : "JSON"}
          </button>
        ))}
      </div>

      {activeTab === "fields" ? (
        <div className="flex flex-col gap-2">
          {rows.length === 0 && (
            <div className="text-sm text-gray-400 py-6 text-center border border-dashed border-gray-300 rounded-lg">
              No fields yet. Add a field to start.
            </div>
          )}
          {rows.map((row) => (
            <div
              key={row.id}
              className="grid grid-cols-[9rem_1fr_1.5fr_2rem] gap-2 items-start"
            >
              <select
                value={row.type}
                onChange={(e) => updateRow(row.id, { type: e.target.value })}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg text-sm text-black bg-white"
              >
                {TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <input
                value={row.key}
                onChange={(e) => updateRow(row.id, { key: e.target.value })}
                placeholder="field name"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-black"
              />
              {row.type === "boolean" ? (
                <select
                  value={row.value === "true" ? "true" : "false"}
                  onChange={(e) => updateRow(row.id, { value: e.target.value })}
                  className="w-full px-2 py-2 border border-gray-300 rounded-lg text-sm text-black bg-white"
                >
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
              ) : row.type === "null" ? (
                <input
                  value="null"
                  disabled
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-400 bg-gray-50"
                />
              ) : row.type === "object" || row.type === "array" ? (
                <div>
                  <textarea
                    value={row.value}
                    onChange={(e) => updateRow(row.id, { value: e.target.value })}
                    onBlur={() => validateRow(row)}
                    rows={3}
                    placeholder={row.type === "array" ? "[]" : "{}"}
                    aria-invalid={rowErrors[row.id] ? "true" : undefined}
                    className={`w-full px-3 py-2 border rounded-lg text-xs font-mono text-black ${
                      rowErrors[row.id] ? "border-red-500" : "border-gray-300"
                    }`}
                  />
                  {rowErrors[row.id] && (
                    <p className="text-red-500 text-xs mt-1 break-words">
                      {rowErrors[row.id]}
                    </p>
                  )}
                </div>
              ) : (
                <input
                  value={row.value}
                  onChange={(e) => updateRow(row.id, { value: e.target.value })}
                  placeholder={
                    row.type === "number"
                      ? "0"
                      : row.type === "date"
                        ? "2026-01-01T00:00:00.000Z"
                        : row.type === "objectId"
                          ? "24-character id"
                          : "value"
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-black"
                />
              )}
              <button
                type="button"
                onClick={() => removeRow(row.id)}
                className="mt-1 p-1 text-red-500 hover:bg-red-50 rounded"
                aria-label="Remove field"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addRow}
            className="self-start inline-flex items-center gap-1 text-sm text-brand font-medium hover:underline mt-1"
          >
            <Plus size={16} /> Add field
          </button>
        </div>
      ) : (
        <textarea
          value={jsonText}
          onChange={(e) => handleJsonChange(e.target.value)}
          spellCheck={false}
          className="w-full min-h-100 p-3 border border-gray-200 rounded-lg text-xs font-mono text-black bg-[#f5f5f5]"
        />
      )}

      {error && (
        <div className="bg-red-100 border border-red-300 text-red-700 px-4 py-2 rounded-md mt-2 text-sm">
          {error}
        </div>
      )}

      <div className="flex space-x-2 mt-4 justify-end">
        {onCancel && (
          <Button onClick={onCancel} variant="cancel" className="max-w-37.5">
            Cancel
          </Button>
        )}
        <Button
          onClick={handleSave}
          disabled={Boolean(error) || Object.values(rowErrors).some(Boolean)}
          className="max-w-37.5"
        >
          Save
        </Button>
      </div>
    </div>
  );
}
