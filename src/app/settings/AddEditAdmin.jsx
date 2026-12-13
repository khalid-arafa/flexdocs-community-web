"use client";

import React, { useRef, useState } from "react";
import { toast } from "react-toastify";
import Button from "@/components/Button";
import { isValidEmail, isValidPhone } from "@/utils/validations";
import { createSystemAdmin, updateSystemAdmin } from "@/utils/api";

const STRONG_PASSWORD_RE =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

const EMPTY_ERRORS = {
  name: "",
  email: "",
  password: "",
  phone: "",
};

const FIELDS = ["name", "email", "password", "phone"];

function AddEditAdmin({ admin = null, currentUserId, onDone, onSaved, toast: toastFn }) {
  const isAdding = !admin;
  const isSelf =
    !isAdding && currentUserId && String(admin._id) === String(currentUserId);
  const notify = toastFn || toast;

  const [values, setValues] = useState({
    name: admin?.name || "",
    email: admin?.email || "",
    phone: admin?.phone || "",
    password: "",
    isActive: admin?.isActive !== false,
    revokeSessions: false,
  });
  const [errors, setErrors] = useState(EMPTY_ERRORS);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const refs = {
    name: useRef(null),
    email: useRef(null),
    password: useRef(null),
    phone: useRef(null),
  };

  const validate = (field, value) => {
    switch (field) {
      case "name":
        return value.trim() ? "" : "Name is required!";
      case "email": {
        const trimmed = value.trim();
        if (!trimmed) return "Email is required!";
        return isValidEmail(trimmed) ? "" : "Email is not valid!";
      }
      case "password": {
        if (isSelf) return "";
        if (!value) return isAdding ? "Password is required!" : "";
        return STRONG_PASSWORD_RE.test(value)
          ? ""
          : "Use 8+ characters with upper, lower, number and symbol.";
      }
      case "phone": {
        const trimmed = value.trim();
        if (!trimmed) return "";
        return isValidPhone(trimmed) ? "" : "Phone is not valid!";
      }
      default:
        return "";
    }
  };

  const handleChange = (field) => (e) => {
    const value = e.target.value;
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) =>
      prev[field] && !validate(field, value) ? { ...prev, [field]: "" } : prev
    );
  };

  const handleBlur = (field) => () =>
    setErrors((prev) => ({ ...prev, [field]: validate(field, values[field]) }));

  const validateAll = () => {
    const next = { ...EMPTY_ERRORS };
    for (const field of FIELDS) next[field] = validate(field, values[field]);
    setErrors(next);
    const firstInvalid = FIELDS.find((field) => next[field]);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return false;
    }
    return true;
  };

  const onSubmit = async () => {
    setFormError("");
    if (!validateAll()) return false;

    const payload = {
      name: values.name.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
    };
    if (!isSelf && values.password) payload.password = values.password;

    setSaving(true);
    try {
      const result = isAdding
        ? await createSystemAdmin(payload)
        : await updateSystemAdmin(admin._id, {
            ...payload,
            isActive: values.isActive,
            revokeSessions: values.revokeSessions,
          });
      const body = await result.json().catch(() => ({}));
      if (!result.ok) {
        const message = body.message || "Could not save the admin.";
        setFormError(message);
        notify(message, { type: "error" });
        return false;
      }
      notify(isAdding ? "Admin created." : "Admin updated.");
      onSaved?.();
      return true;
    } catch {
      const message = "Could not reach the server.";
      setFormError(message);
      notify(message, { type: "error" });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const inputClass = (field) =>
    `w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
      errors[field] ? "border-red-500" : "border-gray-300"
    }`;

  return (
    <div className="w-full">
      <h2 className="font-bold text-black text-xl mb-4">
        {isAdding ? "Add System Admin" : "Edit System Admin"}
      </h2>

      <div className="mb-4">
        <label className="block text-sm font-medium mb-1">Name</label>
        <input
          ref={refs.name}
          value={values.name}
          onChange={handleChange("name")}
          onBlur={handleBlur("name")}
          aria-invalid={errors.name ? "true" : undefined}
          className={inputClass("name")}
          placeholder="Enter name"
        />
        {errors.name && <p className="text-red-500 text-sm mt-1">{errors.name}</p>}
      </div>

      <div className="mb-4">
        <label className="block text-sm font-medium mb-1">Email</label>
        <input
          ref={refs.email}
          type="email"
          value={values.email}
          onChange={handleChange("email")}
          onBlur={handleBlur("email")}
          aria-invalid={errors.email ? "true" : undefined}
          className={inputClass("email")}
          placeholder="Enter email"
        />
        {errors.email && <p className="text-red-500 text-sm mt-1">{errors.email}</p>}
      </div>

      <div className="mb-4">
        <label className="block text-sm font-medium mb-1">Phone</label>
        <input
          ref={refs.phone}
          value={values.phone}
          onChange={handleChange("phone")}
          onBlur={handleBlur("phone")}
          aria-invalid={errors.phone ? "true" : undefined}
          className={inputClass("phone")}
          placeholder="Optional"
        />
        {errors.phone && <p className="text-red-500 text-sm mt-1">{errors.phone}</p>}
      </div>

      {isSelf ? (
        <p className="mb-4 text-sm text-gray-500">
          Use Settings → Change password to update your own password.
        </p>
      ) : (
        <div className="mb-4">
          <label className="block text-sm font-medium mb-1">
            {isAdding ? "Password" : "New password (optional)"}
          </label>
          <input
            ref={refs.password}
            type="password"
            value={values.password}
            onChange={handleChange("password")}
            onBlur={handleBlur("password")}
            aria-invalid={errors.password ? "true" : undefined}
            className={inputClass("password")}
            placeholder={isAdding ? "Enter password" : "Leave blank to keep current"}
          />
          {errors.password && (
            <p className="text-red-500 text-sm mt-1">{errors.password}</p>
          )}
        </div>
      )}

      {!isAdding && (
        <div className="mb-4 space-y-2 text-sm text-gray-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={values.isActive}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, isActive: e.target.checked }))
              }
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            Active
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={values.revokeSessions}
              onChange={(e) =>
                setValues((prev) => ({
                  ...prev,
                  revokeSessions: e.target.checked,
                }))
              }
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            <span>End this admin&apos;s existing sessions after saving</span>
          </label>
        </div>
      )}

      {formError && <p className="text-red-500 text-sm mb-2">{formError}</p>}

      <div className="flex justify-end gap-2 mt-4">
        <Button variant="cancel" onClick={onDone} className="max-w-37.5">
          Cancel
        </Button>
        <Button
          isLoading={saving}
          onClick={async () => {
            const saved = await onSubmit();
            if (saved) onDone();
          }}
          className="max-w-37.5"
        >
          Save
        </Button>
      </div>
    </div>
  );
}

export default AddEditAdmin;
