"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import Button from "./Button";
import { parseJsonText } from "@/utils/json";

const CodeEditor = dynamic(
  () => import("@uiw/react-textarea-code-editor").then((mod) => mod.default),
  { ssr: false }
);

// `jsonData` is the editor's source text. It is a genuine prop, not just a seed:
// the Rules tabs render the editor immediately and fill `rules` in only once the
// fetch resolves, and DocumentBox re-points it at a different document without
// unmounting. `useState(jsonData)` read the prop exactly once, so any value that
// arrived after mount was silently ignored.
//
// So the source is tracked: local typing owns `value`, but whenever the incoming
// prop CHANGES the editor re-seeds from it. Comparing against the last prop we
// consumed (rather than against `value`) is what keeps an unrelated parent
// re-render from wiping edits in progress.
function JsonEditor({ jsonData, onSave, onCancel, height = "400px", backgroundColor = "#f5f5f5", className}) {
  const source = typeof jsonData === "string" ? jsonData : "";
  const [value, setValue] = useState(source);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);
  const lastSourceRef = useRef(source);

  useEffect(() => {
    if (source === lastSourceRef.current) return;
    lastSourceRef.current = source;
    setValue(source);
    setError("");
    setTouched(false);
  }, [source]);

  // "Changed" is derived, never stored — that is what makes Revert correct:
  // it simply puts the source text back, and the button disappears because the
  // two are equal again.
  const isChanged = value !== source;

  const handleEditorChange = (evn) => {
    const next = evn.target.value;
    setValue(next);
    setTouched(true);
    // Clear a shown error as soon as the text parses again, without waiting
    // for another blur/submit. Do not introduce new errors while typing.
    if (error) {
      const parsed = parseJsonText(next);
      if (parsed.ok) setError("");
    }
  };

  const validate = () => {
    const parsed = parseJsonText(value);
    setError(parsed.ok ? "" : parsed.error);
    return parsed.ok;
  };

  const handleBlur = () => {
    if (!touched) return;
    validate();
  };

  const handleRevert = () => {
    setValue(source);
    setError("");
    setTouched(false);
  };

  const handleSave = useCallback(() => {
    if (!onSave) return;
    // JSON.parse is the single source of truth for validity. The panel shows
    // the specific parser message (with line/column where the engine reports
    // it) instead of a generic failure.
    const parsed = parseJsonText(value);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError("");
    onSave(value);
  }, [onSave, value]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.ctrlKey && event.key === "s") {
        event.preventDefault();
        handleSave();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleSave]);

  return (
    <div className={`flex flex-col w-full items-end`}>
      <div className={`w-full border ${className}`}>
        <CodeEditor
          value={value}
          language="json"
          placeholder="Enter JSON here"
          onChange={handleEditorChange}
          onBlur={handleBlur}
          padding={15}
          data-color-mode="light"
          style={{
            fontSize: 14,
            backgroundColor: backgroundColor,
            accentColor: "red",
            fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace',
            minHeight: height,
          }}
        />
      </div>

      {error && (
        <div className="w-full bg-red-100 border border-red-300 text-red-700 px-4 py-2 rounded-md mt-2 text-sm">
          <p className="font-medium">JSON value is not valid!</p>
          <p className="break-words">{error}</p>
        </div>
      )}

      <div className="flex space-x-2 mt-4 w-[80%] justify-end">
        {onCancel && (
          <Button
            onClick={onCancel}
            variant="cancel"
            className={`max-w-37.5`}
          >
            Cancel
          </Button>
        )}
        {isChanged && (
          <Button onClick={handleRevert} className={`max-w-37.5`}>
            Revert
          </Button>
        )}
        <Button
          onClick={handleSave}
          disabled={Boolean(error)}
          className={`max-w-37.5`}
        >
          Save
        </Button>
      </div>
    </div>
  );
}

export default JsonEditor;
