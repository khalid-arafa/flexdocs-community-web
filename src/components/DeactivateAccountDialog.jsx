import React, { useState } from "react";
import Button from "./Button";
import { updateAccountData } from "@/utils/api";

export default function DeactivateAccountDialog({
  activeProject,
  account,
  toast,
  onDone,
  onDeactivated,
}) {
  const [endSessions, setEndSessions] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const onConfirm = async () => {
    setIsSaving(true);
    try {
      const result = await updateAccountData({
        projectCode: activeProject.code,
        docId: account.uid,
        data: { isActive: false, revokeSessions: endSessions },
      });
      const body = await result.json().catch(() => null);
      if (!result.ok) {
        toast(body?.message || "Could not deactivate the account", {
          type: "error",
        });
        return;
      }
      toast("Account has been deactivated");
      onDeactivated?.();
      onDone();
    } catch {
      toast("Could not deactivate the account", { type: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-bold text-black text-xl">Deactivate Account</h2>
      <p className="text-sm text-gray-600">
        Deactivate <strong>{account.name || account.email || "this account"}</strong>.
        Deactivated accounts cannot sign in.
      </p>
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={endSessions}
          onChange={(e) => setEndSessions(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        <span>
          End this account&apos;s existing sessions now. If unchecked, an
          unexpired token resumes working if the account is reactivated.
        </span>
      </label>
      <div className="flex justify-end gap-2 mt-2">
        <Button variant="cancel" onClick={onDone} className="max-w-37.5">
          Cancel
        </Button>
        <Button onClick={onConfirm} isLoading={isSaving} className="max-w-37.5">
          Deactivate
        </Button>
      </div>
    </div>
  );
}
