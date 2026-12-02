'use strict';

(function () {
  const body = document.getElementById('activity-body');
  const status = document.getElementById('activity-status');
  const refreshBtn = document.getElementById('activity-refresh');
  const clearBtn = document.getElementById('activity-clear');
  const autoBox = document.getElementById('activity-auto');

  let timer = null;

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function fmtTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return esc(iso);
    return esc(d.toLocaleString('vi-VN', { hour12: false }));
  }

  function detailText(entry) {
    if (entry.action === 'radius-mac') return `${esc(entry.mac || '')} · ${esc(entry.code || '')}`;
    const cmds = Array.isArray(entry.commands) ? entry.commands.join('; ') : '';
    return `${esc(entry.deviceType || '')} · ${esc(cmds).slice(0, 140)}`;
  }

  function targetText(entry) {
    return entry.action === 'radius-mac' ? esc(entry.mac || '') : esc(entry.deviceIp || '');
  }

  function render(entries, total) {
    if (!entries || !entries.length) {
      body.innerHTML = '<tr><td colspan="6" class="form-note">Chưa có hoạt động nào.</td></tr>';
    } else {
      body.innerHTML = entries.map((e) => `
        <tr>
          <td><small>${fmtTime(e.timestamp)}</small></td>
          <td><span class="port-value" style="font-weight:700">${esc(e.action || '')}</span></td>
          <td><strong>${targetText(e)}</strong></td>
          <td>${esc(e.username || e.createdBy || '—')}</td>
          <td><span class="result-badge ${e.ok ? 'success' : 'error'}">${e.ok ? 'OK' : 'LỖI'}</span></td>
          <td><small>${detailText(e)}</small><small style="color:${e.ok ? '#1d9a4f' : '#d70015'}">${esc(e.message || '')}</small></td>
        </tr>
      `).join('');
    }
    status.textContent = `Tổng ${total} bản ghi · ${new Date().toLocaleTimeString('vi-VN', { hour12: false })}`;
  }

  async function load() {
    try {
      const res = await fetch('/api/activity?limit=200', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      render(data.entries, data.total);
    } catch (err) {
      status.textContent = 'Không đọc được log: ' + err.message;
    }
  }

  refreshBtn.addEventListener('click', load);
  clearBtn.addEventListener('click', async () => {
    if (!confirm('Xóa toàn bộ log hoạt động?')) return;
    try { await fetch('/api/activity', { method: 'DELETE' }); } catch { /* noop */ }
    await load();
  });
  autoBox.addEventListener('change', () => startTimer());
  window.addEventListener('activity:show', () => { load(); startTimer(); });

  function startTimer() {
    if (timer) clearInterval(timer);
    timer = null;
    if (autoBox.checked) timer = setInterval(load, 5000);
  }

  // Nếu tab activity đang mở khi load trang (không có) hoặc load lần đầu
  load();
})();