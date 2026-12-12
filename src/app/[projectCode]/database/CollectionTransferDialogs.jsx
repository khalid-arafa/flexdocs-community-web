"use client";

import React, { useState } from "react";
import Button from "@/components/Button";
import { exportCollection, importCollection } from "@/utils/api";

const INPUT_CLASS =
  "w-full px-3 py-2 border rounded-lg text-sm text-black focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none";
const LABEL_CLASS = "block text-sm font-medium mb-1";

const FORMAT_EXT = { ndjson: "ndjson", json: "json", csv: "csv" };

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ExportCollectionDialog({ activeProject, collection, onDone, toast }) {
  const [format, setFormat] = useState("ndjson");
  const [isLoading, setIsLoading] = useState(false);

  const onExport = async () => {
    setIsLoading(true);
    try {
      const result = await exportCollection({
        projectCode: activeProject.code,
        collectionName: collection.name,
        format,
      });
      if (!result.ok) {
        const body = await result.json().catch(() => null);
        toast(body?.message || "Collection export failed", { type: "error" });
        return;
      }
      const blob = await result.blob();
      downloadBlob(blob, `${collection.name}.${FORMAT_EXT[format] || format}`);
      toast("Collection exported successfully");
      onDone();
    } catch {
      toast("Collection export failed", { type: "error" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-bold text-black text-xl">Export Collection</h2>
      <p className="text-sm text-gray-500">
        Export <strong>{collection.name}</strong>. CSV is lossy (nested values
        are flattened or stringified).
      </p>
      <div>
        <label className={LABEL_CLASS}>Format</label>
        <select
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          className={INPUT_CLASS}
        >
          <option value="ndjson">NDJSON (recommended)</option>
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select>
      </div>
      <div className="flex justify-end gap-2 mt-2">
        <Button variant="cancel" onClick={onDone} className="max-w-37.5">
          Cancel
        </Button>
        <Button onClick={onExport} isLoading={isLoading} className="max-w-37.5">
          Download
        </Button>
      </div>
    </div>
  );
}

export function ImportCollectionDialog({
  activeProject,
  collection,
  onDone,
  onImported,
  toast,
}) {
  const [file, setFile] = useState(null);
  const [format, setFormat] = useState("ndjson");
  const [mode, setMode] = useState("insert");
  const [onConflict, setOnConflict] = useState("skip");
  const [keyFields, setKeyFields] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);

  const onFileChange = (event) => {
    const selected = event.target.files?.[0] || null;
    setFile(selected);
    setError("");
    const name = (selected?.name || "").toLowerCase();
    if (name.endsWith(".csv")) setFormat("csv");
    else if (name.endsWith(".json")) setFormat("json");
    else if (name.endsWith(".ndjson") || name.endsWith(".jsonl")) setFormat("ndjson");
  };

  const onSubmit = async () => {
    if (!file) {
      setError("Choose a file to import.");
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      const parsedKeyFields = keyFields
        .split(",")
        .map((field) => field.trim())
        .filter(Boolean);
      const result = await importCollection({
        projectCode: activeProject.code,
        collectionName: collection.name,
        file,
        format,
        mode,
        onConflict,
        keyFields: parsedKeyFields,
      });
      const body = await result.json().catch(() => null);
      if (!result.ok) {
        setError(body?.message || "Collection import failed");
        return;
      }
      setSummary(body);
      toast("Collection imported successfully");
      onImported?.();
    } catch {
      setError("Collection import failed");
    } finally {
      setIsLoading(false);
    }
  };

  if (summary) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="font-bold text-black text-xl">Import Complete</h2>
        <p className="text-sm text-gray-600">
          Inserted: <strong>{summary.inserted ?? 0}</strong>, updated:{" "}
          <strong>{summary.updated ?? 0}</strong>, skipped:{" "}
          <strong>{summary.skipped ?? 0}</strong>, failed:{" "}
          <strong>{summary.failed ?? 0}</strong>.
        </p>
        {Array.isArray(summary.errors) && summary.errors.length > 0 && (
          <div className="max-h-32 overflow-y-auto text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-2">
            {summary.errors.map((message, index) => (
              <div key={index}>{message}</div>
            ))}
          </div>
        )}
        <div className="flex justify-end">
          <Button onClick={onDone} className="max-w-37.5">
            Done
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-bold text-black text-xl">Import Collection</h2>
      <p className="text-sm text-gray-500">
        Import into <strong>{collection.name}</strong>. Back up the collection
        first if you are overwriting existing documents.
      </p>
      <div>
        <label className={LABEL_CLASS}>File</label>
        <input
          type="file"
          accept=".json,.ndjson,.jsonl,.csv"
          onChange={onFileChange}
          className="w-full text-sm text-black"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={LABEL_CLASS}>Format</label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="ndjson">NDJSON</option>
            <option value="json">JSON</option>
            <option value="csv">CSV</option>
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Mode</label>
          <select
            value={mode}
            onChange={(e) => {
              const nextMode = e.target.value;
              setMode(nextMode);
              // Upsert always updates matching documents; "skip" would be
              // contradictory, so lock the conflict choice to overwrite.
              if (nextMode === "upsert") setOnConflict("overwrite");
            }}
            className={INPUT_CLASS}
          >
            <option value="insert">Insert</option>
            <option value="upsert">Upsert</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={LABEL_CLASS}>On conflict</label>
          <select
            value={onConflict}
            onChange={(e) => setOnConflict(e.target.value)}
            disabled={mode === "upsert"}
            className={INPUT_CLASS}
          >
            <option value="skip">Skip</option>
            <option value="overwrite">Overwrite</option>
            <option value="fail">Fail</option>
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Key fields (upsert/overwrite)</label>
          <input
            value={keyFields}
            onChange={(e) => setKeyFields(e.target.value)}
            placeholder="email, phone"
            className={INPUT_CLASS}
          />
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2 mt-2">
        <Button variant="cancel" onClick={onDone} className="max-w-37.5">
          Cancel
        </Button>
        <Button onClick={onSubmit} isLoading={isLoading} className="max-w-37.5">
          Import
        </Button>
      </div>
    </div>
  );
}
