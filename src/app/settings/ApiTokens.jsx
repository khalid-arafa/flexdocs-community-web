"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader, Plus } from "lucide-react";
import { toast } from "react-toastify";
import { showDialog } from "@/components/CustomDialog";
import { useDialogs } from "@/context/DialogsContext";
import { formatDate } from "@/utils/datetime";
import {
  deleteAdminApiToken,
  getAdminApiTokens,
  getSystemAdmins,
  getUserData,
  updateAdminApiToken,
} from "@/utils/api";
import CreateToken from "./CreateToken";

const formatDateSafe = (value) => {
  if (value === null || value === undefined || value === "") return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return formatDate(value);
};

const expiryLabel = (token) => {
  if (!token.expiresAt) return "Never";
  const date = new Date(token.expiresAt);
  if (Number.isNaN(date.getTime())) return "Never";
  if (date.getTime() <= Date.now()) return "Expired";
  return formatDate(token.expiresAt);
};

export default function ApiTokens() {
  const [admins, setAdmins] = useState([]);
  const [adminId, setAdminId] = useState("");
  const [currentUserId, setCurrentUserId] = useState(null);
  const [tokens, setTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { confirm } = useDialogs();

  const loadAdmins = useCallback(async () => {
    try {
      const [adminsResult, meResult] = await Promise.all([
        getSystemAdmins(),
        getUserData(),
      ]);
      const adminsBody = await adminsResult.json();
      const meBody = await meResult.json();
      const list = adminsBody.accounts || [];
      setAdmins(list);
      const meId = meResult.ok && meBody?._id ? String(meBody._id) : null;
      setCurrentUserId(meId);
      return { list, meId };
    } catch {
      setError("Could not load admins.");
      return { list: [], meId: null };
    }
  }, []);

  const loadTokens = useCallback(async (targetId) => {
    if (!targetId) {
      setTokens([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await getAdminApiTokens(targetId);
      const body = await result.json().catch(() => ({}));
      if (!result.ok) {
        setError(body.message || "Could not load tokens.");
        setTokens([]);
      } else {
        setTokens(body.tokens || []);
      }
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      const { list, meId } = await loadAdmins();
      const preferred =
        meId || (list[0] && String(list[0]._id || list[0].uid)) || "";
      setAdminId(preferred);
      if (preferred) await loadTokens(preferred);
      else setLoading(false);
    };
    init();
  }, [loadAdmins, loadTokens]);

  const onSelectAdmin = async (value) => {
    setAdminId(value);
    await loadTokens(value);
  };

  const openCreate = () => {
    if (!adminId) return;
    showDialog({
      content: CreateToken,
      params: {
        adminId,
        onSaved: () => loadTokens(adminId),
        toast,
      },
    });
  };

  const toggle = async (token) => {
    const result = await updateAdminApiToken(adminId, token._id, {
      enabled: !token.enabled,
    });
    const body = await result.json().catch(() => ({}));
    if (!result.ok) {
      toast(body.message || "Could not update the token.", { type: "error" });
      return;
    }
    toast(token.enabled ? "Token disabled." : "Token enabled.");
    loadTokens(adminId);
  };

  const remove = async (token) => {
    const ok = await confirm({
      msg: `Delete the token "${token.name}"? This cannot be undone.`,
    });
    if (!ok) return;
    const result = await deleteAdminApiToken(adminId, token._id);
    const body = await result.json().catch(() => ({}));
    if (!result.ok) {
      toast(body.message || "Could not delete the token.", { type: "error" });
      return;
    }
    toast("Token deleted.");
    loadTokens(adminId);
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-end gap-3 justify-between mb-4">
        <div className="min-w-0">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Manage API tokens for
          </label>
          <select
            value={adminId}
            onChange={(e) => onSelectAdmin(e.target.value)}
            className="w-full sm:w-80 px-3 py-2 border border-gray-300 rounded-lg bg-white text-black"
          >
            {admins.map((admin) => (
              <option key={admin._id || admin.uid} value={String(admin._id || admin.uid)}>
                {admin.email}
                {currentUserId &&
                String(admin._id || admin.uid) === String(currentUserId)
                  ? " (you)"
                  : ""}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={openCreate}
          disabled={!adminId}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-brand text-white text-sm hover:opacity-90 disabled:opacity-50"
        >
          <Plus size={16} /> Create token
        </button>
      </div>

      <p className="text-xs text-gray-500 mb-4">
        A token acts as the selected admin. It can create projects and
        credentials and read or write any project&apos;s data. Disable or delete
        it immediately if it leaks.
      </p>

      {loading && (
        <div className="flex items-center justify-center h-60">
          <Loader className="w-6 h-6 animate-spin text-gray-800" />
        </div>
      )}

      {!loading && error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
          {error}
        </div>
      )}

      {!loading && !error && tokens.length === 0 && (
        <p className="text-sm text-gray-400">No API tokens for this admin.</p>
      )}

      {!loading &&
        !error &&
        tokens.map((token) => (
          <div
            key={token._id || token.uid}
            className="bg-white border-b border-gray-200 hover:bg-gray-50 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-gray-800 truncate">
                  {token.name}
                </p>
                <p className="text-xs font-mono text-gray-500">
                  {token.tokenHint}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    token.enabled
                      ? "bg-green-100 text-green-700"
                      : "bg-gray-200 text-gray-600"
                  }`}
                >
                  {token.enabled ? "Enabled" : "Disabled"}
                </span>
                <button
                  onClick={() => toggle(token)}
                  className="px-2 py-1 text-xs rounded border border-gray-300 hover:bg-gray-100"
                >
                  {token.enabled ? "Disable" : "Enable"}
                </button>
                <button
                  onClick={() => remove(token)}
                  className="px-2 py-1 text-xs rounded border border-red-300 text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
              <span>Created: {formatDateSafe(token.createdAt)}</span>
              <span>Expires: {expiryLabel(token)}</span>
              <span>Last used: {formatDateSafe(token.lastUsedAt)}</span>
            </div>
          </div>
        ))}
    </div>
  );
}
