import { API_URL } from "@/constants";
import Cookies from "js-cookie";
import { logout, logoutAndRedirect } from "./auth";
import { usesCookieAuth } from "./authMode";

const UNAUTHORIZED_STATUS = new Set([401, 403]);

function parseUserCookie() {
  const userCookie = Cookies.get("user");
  if (!userCookie) return null;
  try {
    return JSON.parse(userCookie);
  } catch {
    logoutAndRedirect();
    return null;
  }
}

function getToken() {
  const user = parseUserCookie();
  return user?.token || null;
}

function getAuthHeaders(extraHeaders = {}) {
  // Cookie-auth (HTTPS): the httpOnly session cookie rides credentials:"include"
  // and JS holds no token, so no Authorization header. Bearer (dev/HTTP): send
  // the token kept in the `user` cookie.
  const token = usesCookieAuth() ? null : getToken();
  return {
    ...extraHeaders,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

// Double-submit CSRF header for unsafe methods. The API only enforces it once a
// request carries an auth cookie (cookie-auth mode); in Bearer mode it is
// ignored, so sending it whenever we have the value is harmless.
function getCsrfHeader() {
  const csrf = Cookies.get("csrf");
  return csrf ? { "x-csrf-token": csrf } : {};
}

async function withAuthHandling(result) {
  if (UNAUTHORIZED_STATUS.has(result.status)) {
    try {
      const body = await result.clone().json();
      if (body.expired) {
        logoutAndRedirect("/login?session=expired");
        return result;
      }
    } catch { /* ignore parse errors */ }
    logoutAndRedirect();
  }
  return result;
}

async function get(url) {
  const result = await fetch(url, {
    method: "GET",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  return withAuthHandling(result);
}
async function del({ url, body }) {
  const result = await fetch(url, {
    method: "DELETE",
    headers: getAuthHeaders({
      ...(body && { "Content-Type": "application/json" }),
      ...getCsrfHeader(),
    }),
    credentials: "include",
    body: body ? JSON.stringify(body) : undefined,
  });
  return withAuthHandling(result);
}
async function post({ url, body }) {
  const result = await fetch(url, {
    method: "POST",
    headers: getAuthHeaders({
      "Content-Type": "application/json",
      ...getCsrfHeader(),
    }),
    credentials: "include",
    body: JSON.stringify(body),
  });
  return withAuthHandling(result);
}
async function put({ url, body }) {
  const result = await fetch(url, {
    method: "PUT",
    headers: getAuthHeaders({
      "Content-Type": "application/json",
      ...getCsrfHeader(),
    }),
    credentials: "include",
    body: JSON.stringify(body),
  });
  return withAuthHandling(result);
}

// Multipart requests must NOT set Content-Type: the browser adds the boundary.
async function postForm({ url, formData }) {
  const result = await fetch(url, {
    method: "POST",
    headers: getAuthHeaders(getCsrfHeader()),
    credentials: "include",
    body: formData,
  });
  return withAuthHandling(result);
}

// user data
export const getUserData = async () => {
  const result = await get(`${API_URL}/me`);
  if (result.status === 404) logout();
  return result;
};

export const updateUser = async (data) => {
  const result = await put({ url: `${API_URL}/me`, body: data });
  return result;
};

export const deleteUser = async () => {
  const result = await del({ url: `${API_URL}/me` });
  return result;
};

// admin
export const getSystemUserById = async (id) => {
  const result = await get(`${API_URL}/admin/accounts/${encodeURIComponent(id)}`);
  return result;
};
export const deleteSystemUserById = async (id) => {
  const result = await del({
    url: `${API_URL}/admin/accounts/${encodeURIComponent(id)}`,
  });
  return result;
};

// System admins (multi-admin)
export const getSystemAdmins = async ({ page = 1, limit = 50 } = {}) => {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  return get(`${API_URL}/admin/accounts?${params.toString()}`);
};

export const createSystemAdmin = async (data) =>
  post({ url: `${API_URL}/admin/accounts`, body: data });

export const updateSystemAdmin = async (id, data) =>
  put({
    url: `${API_URL}/admin/accounts/${encodeURIComponent(id)}`,
    body: data,
  });

export const deleteSystemAdmin = async (id) =>
  del({ url: `${API_URL}/admin/accounts/${encodeURIComponent(id)}` });

// Per-admin API tokens. The /admin form lets a full admin manage another
// admin's tokens; the /me form is the owner's own list.
export const getAdminApiTokens = async (adminId) =>
  get(`${API_URL}/admin/accounts/${encodeURIComponent(adminId)}/tokens`);

export const createAdminApiToken = async (adminId, data) =>
  post({
    url: `${API_URL}/admin/accounts/${encodeURIComponent(adminId)}/tokens`,
    body: data,
  });

export const updateAdminApiToken = async (adminId, tokenId, data) =>
  put({
    url: `${API_URL}/admin/accounts/${encodeURIComponent(adminId)}/tokens/${encodeURIComponent(tokenId)}`,
    body: data,
  });

export const deleteAdminApiToken = async (adminId, tokenId) =>
  del({
    url: `${API_URL}/admin/accounts/${encodeURIComponent(adminId)}/tokens/${encodeURIComponent(tokenId)}`,
  });

export const getMyApiTokens = async () => get(`${API_URL}/me/tokens`);

export const createMyApiToken = async (data) =>
  post({ url: `${API_URL}/me/tokens`, body: data });

export const updateMyApiToken = async (tokenId, data) =>
  put({ url: `${API_URL}/me/tokens/${encodeURIComponent(tokenId)}`, body: data });

export const deleteMyApiToken = async (tokenId) =>
  del({ url: `${API_URL}/me/tokens/${encodeURIComponent(tokenId)}` });
export const getAllProjects = async ({ query, page = 1, ipp = 40 }) => {
  const result = await post({
    url: `${API_URL}/admin/projects`,
    body: { page, ipp, query },
  });
  return result;
};

// email settings (system admin)
export const getEmailConfig = async () => {
  const result = await get(`${API_URL}/settings/email`);
  return result;
};

export const updateEmailConfig = async (data) => {
  const result = await put({ url: `${API_URL}/settings/email`, body: data });
  return result;
};

export const sendTestEmail = async (to) => {
  const result = await post({
    url: `${API_URL}/settings/email/test`,
    body: to ? { to } : {},
  });
  return result;
};

// projects
export const createProject = async ({ name, code, description, isPublic }) => {
  const result = await post({
    url: `${API_URL}/my/projects`,
    body: { name, code, description, isPublic },
  });
  return result;
};

export const getUserProjects = async () => {
  const result = await get(`${API_URL}/my/projects`);
  return result;
};

export const getProjectByCode = async ({ code }) => {
  const result = await get(`${API_URL}/my/projects/${encodeURIComponent(code)}`);
  return result;
};

export const deleteProjectByCode = async (code) => {
  const result = await del({ url: `${API_URL}/my/projects/${encodeURIComponent(code)}` });
  return result;
};

export const updateProjectByCode = async ({ code, data }) => {
  const result = await put({
    url: `${API_URL}/my/projects/${encodeURIComponent(code)}`,
    body: data,
  });
  return result;
};

export const checkCodeValidity = async ({ code }) => {
  const result = await get(`${API_URL}/my/projects/check-code/${encodeURIComponent(code)}`);
  return result;
};

// project import / export
export const exportProject = async ({ code }) => {
  return await get(`${API_URL}/my/projects/${encodeURIComponent(code)}/export`);
};

export const importNewProject = async ({ file, code, name, description, onConflict }) => {
  const formData = new FormData();
  formData.append("file", file);
  if (code) formData.append("code", code);
  if (name) formData.append("name", name);
  if (description) formData.append("description", description);
  if (onConflict) formData.append("onConflict", onConflict);
  return await postForm({ url: `${API_URL}/my/projects/import`, formData });
};

export const importExistingProject = async ({ code, file, onConflict }) => {
  const formData = new FormData();
  formData.append("file", file);
  if (onConflict) formData.append("onConflict", onConflict);
  return await postForm({
    url: `${API_URL}/my/projects/${encodeURIComponent(code)}/import`,
    formData,
  });
};

// creds
export const getProjectCreds = async ({ code }) => {
  const result = await get(`${API_URL}/my/projects/${encodeURIComponent(code)}/creds`);
  return result;
};
export const addProjectCreds = async ({ code, data }) => {
  const result = await post({
    url: `${API_URL}/my/projects/${encodeURIComponent(code)}/creds`,
    body: data,
  });
  return result;
};
export const deleteProjectCreds = async ({ code, id }) => {
  const result = await del({
    url: `${API_URL}/my/projects/${encodeURIComponent(code)}/creds/${encodeURIComponent(id)}`,
  });
  return result;
};

// rules
export const loadDbRules = async ({ code }) => {
  const result = await get(`${API_URL}/my/projects/${encodeURIComponent(code)}/db/rules`);
  return result;
};

export const saveDbRules = async ({ code, rules }) => {
  const result = await put({
    url: `${API_URL}/my/projects/${encodeURIComponent(code)}/db/rules`,
    body: rules,
  });
  return result;
};

// storage rules
export const loadStorageRules = async ({ code }) => {
  const result = await get(`${API_URL}/my/projects/${encodeURIComponent(code)}/storage/rules`);
  return result;
};

export const saveStorageRules = async ({ code, rules }) => {
  const result = await put({
    url: `${API_URL}/my/projects/${encodeURIComponent(code)}/storage/rules`,
    body: rules,
  });
  return result;
};

// auth rules
export const loadAuthRules = async ({ code }) => {
  const result = await get(`${API_URL}/my/projects/${encodeURIComponent(code)}/auth/rules`);
  return result;
};

export const saveAuthRules = async ({ code, rules }) => {
  const result = await put({
    url: `${API_URL}/my/projects/${encodeURIComponent(code)}/auth/rules`,
    body: rules,
  });
  return result;
};

// auth
export const getAuthAccounts = async ({
  projectCode,
  query = {},
  page = 1,
  limit = 40,
}) => {
  const result = await post({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/auth/accounts`,
    body: { query, page, limit },
  });
  return result;
};

export const addAccountUser = async ({ projectCode, data }) => {
  const result = await post({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/auth/accounts/add`,
    body: data,
  });
  return result;
};
export const updateAccountData = async ({ projectCode, docId, data }) => {
  const result = await put({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/auth/accounts/${encodeURIComponent(docId)}`,
    body: data,
  });
  return result;
};
export const deleteAccount = async ({ projectCode, docId }) => {
  const result = await del({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/auth/accounts/${encodeURIComponent(docId)}`,
  });
  return result;
};

// storage
// buckets
export const createStorageBucket = async ({
  projectCode,
  name,
  description,
  parentId,
}) => {
  const result = await post({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/storage/buckets`,
    body: { name, description, parentId },
  });
  return result;
};
export const getBucketContent = async ({
  projectCode,
  bucketId,
  ipp = 20,
  page = 1,
}) => {
  const queryParams = new URLSearchParams({ ipp, page }).toString();
  const result = await get(
    `${API_URL}/projects/${encodeURIComponent(projectCode)}/storage/buckets/${encodeURIComponent(bucketId)}/content?${queryParams}`
  );
  return result;
};
export const deleteStorageBucket = async ({ projectCode, bucketId }) => {
  const result = await del({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/storage/buckets/${encodeURIComponent(bucketId)}`,
  });
  return result;
};
export const updateStorageBucket = async ({ projectCode, bucketId, data }) => {
  const result = await put({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/storage/buckets/${encodeURIComponent(bucketId)}`,
    body: data,
  });
  return result;
};

// files
export const deleteStorageFile = async ({ projectCode, fileId }) => {
  const result = await del({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/storage/files/${encodeURIComponent(fileId)}`,
  });
  return result;
};

// Mint a short-lived signed download URL for a private file. Used for shareable
// links so the copied URL carries a time-limited signature instead of a
// reusable project/user token (which would otherwise leak into history/logs).
export const getSignedDownloadUrl = async ({ projectCode, fileId, size }) => {
  const qs = size ? `?size=${encodeURIComponent(size)}` : "";
  const result = await get(
    `${API_URL}/projects/${encodeURIComponent(projectCode)}/storage/files/${encodeURIComponent(fileId)}/signed-url${qs}`
  );
  return result;
};

//
//
// database

// Escape a user-typed term so Mongo matches it literally instead of reading it
// as a pattern — otherwise typing "a." or "(" either matches the wrong
// collections or is rejected outright by the API's regex safety checks.
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The API rejects a $regex longer than 250 characters (sanitize_query
// middleware). Escaping can at most double a term's length, so bounding the raw
// term at 100 keeps the escaped pattern comfortably under that ceiling.
const MAX_COLLECTION_SEARCH_LENGTH = 100;

// POST /db/collections passes `where` straight to MongoDB's listCollections, so
// a name regex filters server-side — across every collection, not just the
// pages already fetched — and the returned totalCount reflects the filter, which
// is what keeps "Load More" correct while searching.
export const buildCollectionSearchFilter = (search) => {
  const term = (search || "").trim().slice(0, MAX_COLLECTION_SEARCH_LENGTH);
  if (!term) return {};
  return { name: { $regex: escapeRegExp(term), $options: "i" } };
};

export const getDatabaseCollections = async ({
  projectCode,
  where,
  search,
  page = 1,
  limit = 40,
}) => {
  const result = await post({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/collections`,
    body: {
      where: where || buildCollectionSearchFilter(search),
      page,
      limit,
    },
  });
  return result;
};
export const getCollectionDocuments = async ({
  projectCode,
  collectionName,
  page = 1,
  limit = 40,
}) => {
  const result = await post({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/${encodeURIComponent(collectionName)}`,
    body: { page, sort: { createdAt: -1 }, limit },
  });
  return result;
};
export const createNewCollection = async ({ projectCode, collectionName }) => {
  const result = await post({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/collections/new`,
    body: { name: collectionName },
  });
  return result;
};
export const renameCollection = async ({ projectCode, collectionName, newName }) => {
  const result = await put({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/collections/${encodeURIComponent(collectionName)}/rename`,
    body: { newName },
  });
  return result;
};
export const deleteCollection = async ({ projectCode, collectionName }) => {
  // Deleting a COLLECTION means sending NO filter: the API's DELETE /:col drops
  // the whole collection only on the admin-with-no-filter path, and treats any
  // filter — including `{}` — as a bulk document delete that leaves the empty
  // collection behind and emits no collection-delete event. The previous code
  // passed `data: { filter: {} }`, which happened to work only because `del()`
  // reads `body`, not `data`, so the filter was silently dropped. Sending no
  // body makes that intent explicit instead of accidental.
  const result = await del({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/${encodeURIComponent(collectionName)}`,
  });
  return result;
};

// collection import / export
export const exportCollection = async ({
  projectCode,
  collectionName,
  format = "ndjson",
  query = {},
  sort = {},
  select,
}) => {
  const result = await post({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/${encodeURIComponent(collectionName)}/export`,
    body: { format, query, sort, select },
  });
  return result;
};

export const importCollection = async ({
  projectCode,
  collectionName,
  file,
  format,
  mode = "insert",
  onConflict = "skip",
  keyFields = [],
}) => {
  const formData = new FormData();
  formData.append("file", file);
  if (format) formData.append("format", format);
  formData.append("mode", mode);
  formData.append("onConflict", onConflict);
  if (keyFields.length > 0) formData.append("keyFields", JSON.stringify(keyFields));
  return await postForm({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/${encodeURIComponent(collectionName)}/import`,
    formData,
  });
};

export const getDocumentById = async ({
  projectCode,
  collectionName,
  docId,
}) => {
  const result = await get(
    `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`
  );
  return result;
};

export const createDocument = async ({ projectCode, collectionName, data }) => {
  const result = await post({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/${encodeURIComponent(collectionName)}/add`,
    body: data,
  });
  return result;
};

export const saveDocument = async ({
  projectCode,
  collectionName,
  docId,
  data,
}) => {
  const result = await put({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`,
    body: { type: "replace", data },
  });
  return result;
};

export const deleteDocument = async ({
  projectCode,
  collectionName,
  docId,
}) => {
  const result = await del({
    url: `${API_URL}/projects/${encodeURIComponent(projectCode)}/db/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`,
  });
  return result;
};
