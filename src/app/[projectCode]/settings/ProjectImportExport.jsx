"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/Button";
import { toast } from "react-toastify";
import { useDialogs } from "@/context/DialogsContext";
import { useProjectsContext } from "@/context/ProjectsContext";
import {
  exportProject,
  importExistingProject,
  importNewProject,
  updateProjectByCode,
} from "@/utils/api";

const INPUT_CLASS =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-black focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none";
const LABEL_CLASS = "block text-sm font-medium mb-1";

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

export default function ProjectImportExport() {
  const router = useRouter();
  const { confirm } = useDialogs();
  const { activeProject, setActiveProject } = useProjectsContext();

  const [isExporting, setIsExporting] = useState(false);
  const [existingFile, setExistingFile] = useState(null);
  const [existingConflict, setExistingConflict] = useState("skip");
  const [isImportingExisting, setIsImportingExisting] = useState(false);

  const [newFile, setNewFile] = useState(null);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newConflict, setNewConflict] = useState("skip");
  const [isImportingNew, setIsImportingNew] = useState(false);

  const isActive = activeProject?.isActive !== false;

  const onExport = async () => {
    setIsExporting(true);
    try {
      const result = await exportProject({ code: activeProject.code });
      if (!result.ok) {
        const body = await result.json().catch(() => null);
        toast(body?.message || "Project export failed", { type: "error" });
        return;
      }
      const blob = await result.blob();
      downloadBlob(blob, `${activeProject.code}.zip`);
      toast("Project exported successfully");
    } catch {
      toast("Project export failed", { type: "error" });
    } finally {
      setIsExporting(false);
    }
  };

  const onToggleActive = async () => {
    const targetIsActive = !isActive;
    const confirmed = await confirm({
      title: targetIsActive ? "Activate project" : "Deactivate project",
      msg: targetIsActive
        ? "Activate this project so its clients can use it again?"
        : "Deactivate this project? Existing project users will lose access until it is activated again.",
    });
    if (!confirmed) return;
    const result = await updateProjectByCode({
      code: activeProject.code,
      data: { isActive: targetIsActive },
    });
    const body = await result.json().catch(() => null);
    if (!result.ok) {
      toast(body?.message || "Could not update the project", { type: "error" });
      return;
    }
    setActiveProject({ ...activeProject, isActive: targetIsActive });
    toast(`Project ${targetIsActive ? "activated" : "deactivated"}`);
  };

  const onImportExisting = async () => {
    if (!existingFile) {
      toast("Choose a project bundle first", { type: "error" });
      return;
    }
    setIsImportingExisting(true);
    try {
      const result = await importExistingProject({
        code: activeProject.code,
        file: existingFile,
        onConflict: existingConflict,
      });
      const body = await result.json().catch(() => null);
      if (!result.ok) {
        toast(body?.message || "Project import failed", { type: "error" });
        return;
      }
      toast("Project imported successfully");
      setExistingFile(null);
    } catch {
      toast("Project import failed", { type: "error" });
    } finally {
      setIsImportingExisting(false);
    }
  };

  const onImportNew = async () => {
    if (!newFile) {
      toast("Choose a project bundle first", { type: "error" });
      return;
    }
    setIsImportingNew(true);
    try {
      const result = await importNewProject({
        file: newFile,
        code: newCode.trim(),
        name: newName.trim(),
        description: newDescription.trim(),
        onConflict: newConflict,
      });
      const body = await result.json().catch(() => null);
      if (!result.ok) {
        toast(body?.message || "Project import failed", { type: "error" });
        return;
      }
      toast("Project imported successfully");
      router.push("/");
    } catch {
      toast("Project import failed", { type: "error" });
    } finally {
      setIsImportingNew(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto p-2 md:p-4 space-y-8">
      <section className="border border-gray-200 rounded-xl p-5 bg-white">
        <h2 className="text-lg font-semibold text-gray-800">Export project</h2>
        <p className="text-sm text-gray-500 mt-1 mb-4">
          Download collections, files, and rules for{" "}
          <strong>{activeProject?.name}</strong>. Accounts and audit records are
          not included.
        </p>
        <div className="max-w-50">
          <Button onClick={onExport} isLoading={isExporting}>
            Export project (.zip)
          </Button>
        </div>
      </section>

      <section className="border border-gray-200 rounded-xl p-5 bg-white">
        <h2 className="text-lg font-semibold text-gray-800">
          Import into this project
        </h2>
        <p className="text-sm text-gray-500 mt-1 mb-4">
          Import a bundle into <strong>{activeProject?.code}</strong>. The
          project must be inactive. Existing documents are kept or overwritten
          according to the conflict setting; rules are replaced.
        </p>
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 mb-4">
          Project is currently <strong>{isActive ? "active" : "inactive"}</strong>.
          {isActive
            ? " Deactivate it before importing."
            : " Import is allowed while inactive."}
          <div className="mt-2 max-w-55">
            <Button variant="secondary" onClick={onToggleActive}>
              {isActive ? "Deactivate project" : "Activate project"}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>Bundle (.zip)</label>
            <input
              type="file"
              accept=".zip"
              onChange={(e) => setExistingFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-black"
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>On conflict</label>
            <select
              value={existingConflict}
              onChange={(e) => setExistingConflict(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="skip">Skip existing</option>
              <option value="overwrite">Overwrite existing</option>
              <option value="fail">Fail on conflict</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end mt-4 max-w-37.5 ml-auto">
          <Button
            onClick={onImportExisting}
            isLoading={isImportingExisting}
            disabled={isActive}
          >
            Import into project
          </Button>
        </div>
      </section>

      <section className="border border-gray-200 rounded-xl p-5 bg-white">
        <h2 className="text-lg font-semibold text-gray-800">
          Import as a new project
        </h2>
        <p className="text-sm text-gray-500 mt-1 mb-4">
          Create a new, inactive project from a bundle. Use the bundle&apos;s
          project code if you leave the code blank.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>Bundle (.zip)</label>
            <input
              type="file"
              accept=".zip"
              onChange={(e) => setNewFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-black"
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Project code (optional)</label>
            <input
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="clinic-x"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Project name (optional)</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Clinic X"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Description (optional)</label>
            <input
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Imported project"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>On conflict</label>
            <select
              value={newConflict}
              onChange={(e) => setNewConflict(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="skip">Skip existing</option>
              <option value="overwrite">Overwrite existing</option>
              <option value="fail">Fail on conflict</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end mt-4 max-w-37.5 ml-auto">
          <Button onClick={onImportNew} isLoading={isImportingNew}>
            Import as new project
          </Button>
        </div>
      </section>
    </div>
  );
}
