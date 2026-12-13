"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "react-toastify";
import Button from "@/components/Button";
import { createAdminApiToken } from "@/utils/api";

const PRESETS = [
  { label: "1 hour", value: "1h" },
  { label: "24 hours", value: "24h" },
  { label: "7 days", value: "7d" },
  { label: "30 days", value: "30d" },
  { label: "90 days", value: "90d" },
  { label: "1 year", value: "365d" },
  { label: "Never (no expiry)", value: "never" },
  { label: "Custom…", value: "custom" },
];

const DURATION_RE = /^(\d+)([mhd])$/;
const MIN_MINUTES = 5;
const MAX_MINUTES = 365 * 24 * 60;
const UNITS = { m: 1, h: 60, d: 24 * 60 };

function validateExpiry(mode, custom) {
  if (mode !== "custom") return "";
  const value = custom.trim().toLowerCase();
  if (value === "never" || value === "forever") return "";
  const match = DURATION_RE.exec(value);
  if (!match) {
    return 'Use "never" or a duration like "30d", "12h" or "90m".';
  }
  const minutes = Number(match[1]) * UNITS[match[2]];
  if (minutes < MIN_MINUTES || minutes > MAX_MINUTES) {
    return "Duration must be between 5 minutes and 365 days.";
  }
  return "";
}

export default function CreateToken({
  adminId,
  onDone,
  onSaved,
  toast: toastFn,
}) {
  const notify = toastFn || toast;
  const [name, setName] = useState("");
  const [mode, setMode] = useState("30d");
  const [custom, setCustom] = useState("");
  const [errors, setErrors] = useState({ name: "", expiry: "" });
  const [saving, setSaving] = useState(false);
  const [createdToken, setCreatedToken] = useState(null);
  const [copied, setCopied] = useState(false);

  const validateName = (value) =>
    value.trim() ? "" : "Token name is required.";

  const handleSubmit = async () => {
    const nextErrors = {
      name: validateName(name),
      expiry: validateExpiry(mode, custom),
    };
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.expiry) return;

    const expiresIn = mode === "custom" ? custom.trim().toLowerCase() : mode;
    setSaving(true);
    try {
      const result = await createAdminApiToken(adminId, {
        name: name.trim(),
        expiresIn,
      });
      const body = await result.json().catch(() => ({}));
      if (!result.ok) {
        notify(body.message || "Could not create the token.", { type: "error" });
        return;
      }
      setCreatedToken(body.token);
      onSaved?.();
    } catch {
      notify("Could not reach the server.", { type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(createdToken);
      setCopied(true);
      notify("Token copied.");
    } catch {
      notify("Could not copy. Select the token manually.", { type: "error" });
    }
  };

  if (createdToken) {
    return (
      <div className="w-full text-black">
        <h2 className="font-bold text-xl mb-2">Token created</h2>
        <p className="text-sm text-red-600 mb-3">
          Copy it now. It will never be shown again.
        </p>
        <div className="flex items-stretch gap-2">
          <code className="flex-1 break-all rounded-lg bg-gray-100 border border-gray-300 p-3 text-xs font-mono">
            {createdToken}
          </code>
          <button
            onClick={copy}
            className="shrink-0 px-3 rounded-lg border border-gray-300 hover:bg-gray-50"
            aria-label="Copy token"
          >
            {copied ? <Check size={18} /> : <Copy size={18} />}
          </button>
        </div>
        <div className="flex justify-end mt-4">
          <Button onClick={onDone} className="max-w-37.5">
            Done
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full text-black">
      <h2 className="font-bold text-xl mb-4">Create API token</h2>

      <div className="mb-4">
        <label className="block text-sm font-medium mb-1">Name</label>
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name && !validateName(e.target.value))
              setErrors((prev) => ({ ...prev, name: "" }));
          }}
          onBlur={() =>
            setErrors((prev) => ({ ...prev, name: validateName(name) }))
          }
          className={`w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 ${
            errors.name ? "border-red-500" : "border-gray-300"
          }`}
          placeholder="e.g. CI deploy key"
        />
        {errors.name && (
          <p className="text-red-500 text-sm mt-1">{errors.name}</p>
        )}
      </div>

      <div className="mb-4">
        <label className="block text-sm font-medium mb-1">Expires</label>
        <select
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setErrors((prev) => ({ ...prev, expiry: "" }));
          }}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
        >
          {PRESETS.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {preset.label}
            </option>
          ))}
        </select>
        {mode === "custom" && (
          <input
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value);
              if (errors.expiry && !validateExpiry("custom", e.target.value))
                setErrors((prev) => ({ ...prev, expiry: "" }));
            }}
            onBlur={() =>
              setErrors((prev) => ({
                ...prev,
                expiry: validateExpiry("custom", custom),
              }))
            }
            className={`mt-2 w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 ${
              errors.expiry ? "border-red-500" : "border-gray-300"
            }`}
            placeholder='e.g. "12h", "45d" or "never"'
          />
        )}
        {errors.expiry && (
          <p className="text-red-500 text-sm mt-1">{errors.expiry}</p>
        )}
      </div>

      <div className="flex justify-end gap-2 mt-4">
        <Button variant="cancel" onClick={onDone} className="max-w-37.5">
          Cancel
        </Button>
        <Button
          isLoading={saving}
          onClick={handleSubmit}
          className="max-w-37.5"
        >
          Create
        </Button>
      </div>
    </div>
  );
}
