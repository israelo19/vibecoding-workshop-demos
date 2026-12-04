// Transport to the Cutting Room server. In `?mock=1` mode (or when no server answers) the same interface is
// backed by an in-browser stand-in (mock.mjs), so every panel can be exercised without a backend.
import { Emitter } from './util.mjs';

const params = new URLSearchParams(location.search);

class RealApi extends Emitter {
  mode = 'real';

  async _json(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = null;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
    if (!res.ok) {
      const err = new Error((data && (data.error || data.message)) || `${method} ${url} failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  getProject() { return this._json('GET', '/api/project'); }
  op(op, args) { return this._json('POST', '/api/ops', { op, args }); }
  ops(list) { return this._json('POST', '/api/ops', { ops: list }); }
  undo() { return this._json('POST', '/api/undo', {}); }
  redo() { return this._json('POST', '/api/redo', {}); }
  revertTurn(turnId) { return this._json('POST', '/api/revert-turn', { turnId }); }
  reset(keepMedia) { return this._json('POST', '/api/project/reset', { keepMedia: !!keepMedia }); }
  samples() { return this._json('POST', '/api/samples', {}); }
  music() { return this._json('GET', '/api/music'); }
  deleteMedia(id) { return this._json('DELETE', `/api/media/${encodeURIComponent(id)}`); }

  upload(files, onProgress) {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      for (const f of files) form.append('files', f, f.name);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      xhr.onload = () => {
        let data = null;
        try { data = JSON.parse(xhr.responseText); } catch { /* not json */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error((data && data.error) || `Upload failed (${xhr.status})`));
      };
      xhr.onerror = () => reject(new Error('Upload failed — is the server running?'));
      xhr.send(form);
    });
  }

  agentStatus() { return this._json('GET', '/api/agent/status'); }
  agentSend(text, context) { return this._json('POST', '/api/agent/message', { text, context }); }
  agentStop() { return this._json('POST', '/api/agent/stop', {}); }
  agentReset() { return this._json('POST', '/api/agent/reset', {}); }
  render(quality) { return this._json('POST', '/api/render', { quality }); }
  renderCancel() { return this._json('POST', '/api/render/cancel', {}); }
  frameUrl(mediaId, t, w = 320) { return `/api/frames?mediaId=${encodeURIComponent(mediaId)}&t=${t.toFixed(2)}&w=${w}`; }

  connect() {
    if (this.es) this.es.close();
    const es = (this.es = new EventSource('/api/events'));
    const hook = (type) => es.addEventListener(type, (e) => {
      let data;
      try { data = JSON.parse(e.data); } catch { return; }
      this.emit(type, data);
    });
    ['project', 'media', 'agent', 'render'].forEach(hook);
    es.onopen = () => this.emit('connection', { online: true });
    es.onerror = () => this.emit('connection', { online: false });
  }
}

export async function createApi() {
  // Opened from a plain static file server (…/public/ in the path)? There is no API there — go straight to the mock.
  const staticHost = /\/public\/(index\.html)?$/.test(location.pathname);
  const wantMock = (params.has('mock') && params.get('mock') !== '0') || staticHost;
  if (!wantMock) {
    const real = new RealApi();
    try {
      const project = await real.getProject();
      if (project && project.timeline) return { api: real, project };
    } catch (err) {
      console.warn('[cutting-room] no server answered /api/project — running on the built-in mock.', err.message);
    }
  }
  const { MockApi } = await import('./mock.mjs');
  const api = new MockApi(params);
  const project = await api.getProject();
  return { api, project };
}
