import { api, toQuery } from './client.js';

/** Thin, named wrappers around every API call the UI makes. */

export const auth = {
  register: (body) => api('/api/auth/register', { method: 'POST', body }),
  login: (body) => api('/api/auth/login', { method: 'POST', body }),
  me: () => api('/api/auth/me'),
};

export const projects = {
  list: () => api('/api/projects'),
  create: (body) => api('/api/projects', { method: 'POST', body }),
  get: (id) => api(`/api/projects/${id}`),
  update: (id, body) => api(`/api/projects/${id}`, { method: 'PATCH', body }),
  remove: (id) => api(`/api/projects/${id}`, { method: 'DELETE' }),
  rotateKey: (id) => api(`/api/projects/${id}/rotate-key`, { method: 'POST' }),
};

export const templates = {
  list: (projectId, params) => api(`/api/projects/${projectId}/templates${toQuery(params)}`),
  get: (projectId, tid) => api(`/api/projects/${projectId}/templates/${tid}`),
  timeline: (projectId, tid, range) =>
    api(`/api/projects/${projectId}/templates/${tid}/timeline${toQuery({ range })}`),
  events: (projectId, tid, params) =>
    api(`/api/projects/${projectId}/templates/${tid}/events${toQuery(params)}`),
};

export const stats = {
  overview: (projectId, range) =>
    api(`/api/projects/${projectId}/stats/overview${toQuery({ range })}`),
};

export const anomalies = {
  list: (projectId, params) => api(`/api/projects/${projectId}/anomalies${toQuery(params)}`),
  update: (projectId, aid, status) =>
    api(`/api/projects/${projectId}/anomalies/${aid}`, { method: 'PATCH', body: { status } }),
};

export const mine = {
  preview: (body) => api('/api/mine/preview', { method: 'POST', body }),
};

/** Base URL shown in copy-paste snippets. */
export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
