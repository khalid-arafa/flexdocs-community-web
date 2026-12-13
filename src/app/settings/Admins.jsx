"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader, MoreVerticalIcon, Plus } from "lucide-react";
import { toast } from "react-toastify";
import DropdownButton from "@/components/DropdownButton";
import { showDialog } from "@/components/CustomDialog";
import { useDialogs } from "@/context/DialogsContext";
import { formatDate } from "@/utils/datetime";
import {
  deleteSystemAdmin,
  getSystemAdmins,
  getUserData,
  updateSystemAdmin,
} from "@/utils/api";
import AddEditAdmin from "./AddEditAdmin";

const formatDateSafe = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return formatDate(value);
};

const formatLastLogin = (value) => {
  if (value === null || value === undefined || value === "") return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return formatDate(value);
};

export default function Admins() {
  const [admins, setAdmins] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { confirm } = useDialogs();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [adminsResult, meResult] = await Promise.all([
        getSystemAdmins(),
        getUserData(),
      ]);
      const adminsBody = await adminsResult.json();
      const meBody = await meResult.json();
      if (!adminsResult.ok) {
        setError(adminsBody.message || "Could not load admins.");
      } else {
        setAdmins(adminsBody.accounts || []);
      }
      if (meResult.ok && meBody?._id) setCurrentUserId(String(meBody._id));
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    showDialog({
      content: AddEditAdmin,
      params: { currentUserId, onSaved: load, toast },
    });
  };

  const openEdit = (admin) => {
    showDialog({
      content: AddEditAdmin,
      params: { admin, currentUserId, onSaved: load, toast },
    });
  };

  const setActive = async (admin, isActive) => {
    const result = await updateSystemAdmin(admin._id, { isActive });
    const body = await result.json().catch(() => ({}));
    if (!result.ok) {
      toast(body.message || "Could not update the admin.", { type: "error" });
      return;
    }
    toast(isActive ? "Admin activated." : "Admin deactivated.");
    load();
  };

  const remove = async (admin) => {
    const isSelf =
      currentUserId && String(admin._id) === String(currentUserId);
    const ok = await confirm({
      msg:
        `Delete ${admin.email}?` +
        (isSelf ? " This is your own account." : "") +
        " Their projects and API tokens are also deleted.",
    });
    if (!ok) return;

    const result = await deleteSystemAdmin(admin._id);
    const body = await result.json().catch(() => ({}));
    if (!result.ok) {
      toast(body.message || "Could not delete the admin.", { type: "error" });
      return;
    }
    toast("Admin deleted.");
    load();
  };

  const choices = (admin) => {
    const active = admin.isActive !== false;
    return [
      { label: "Edit", onClick: () => openEdit(admin) },
      {
        label: active ? "Deactivate" : "Activate",
        onClick: () => setActive(admin, !active),
      },
      { label: "Delete", onClick: () => remove(admin) },
    ];
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-80">
        <Loader className="w-6 h-6 animate-spin text-gray-800" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-gray-500">
          Every system admin has full platform access.
        </p>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-brand text-white text-sm hover:opacity-90"
        >
          <Plus size={16} /> Add admin
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
          {error}
        </div>
      )}

      {admins.length === 0 && !error && (
        <p className="text-sm text-gray-400">No admins found.</p>
      )}

      {admins.map((admin) => (
        <div
          key={admin._id || admin.uid}
          className="bg-white border-b border-gray-200 hover:bg-gray-50 p-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-gray-800 truncate">
                {admin.name || "-No Name-"}
              </p>
              <p className="text-sm text-brand truncate">{admin.email}</p>
            </div>
            <div className="hidden sm:block text-sm text-gray-600">
              {formatLastLogin(admin.lastLoginAt)}
            </div>
            <DropdownButton
              button={
                <div className="cursor-pointer hover:bg-white p-2 rounded-full">
                  <MoreVerticalIcon size={18} color="black" />
                </div>
              }
              choices={choices(admin)}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
            <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand font-medium">
              {(Array.isArray(admin.roles) && admin.roles.length
                ? admin.roles
                : ["admin"]
              ).join(", ")}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full font-medium ${
                admin.isActive !== false
                  ? "bg-green-100 text-green-700"
                  : "bg-red-100 text-red-700"
              }`}
            >
              {admin.isActive !== false ? "Active" : "Inactive"}
            </span>
            <span>Last login: {formatLastLogin(admin.lastLoginAt)}</span>
            <span className="sm:hidden">Created: {formatDateSafe(admin.createdAt)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
