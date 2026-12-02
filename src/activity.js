'use strict';

// Nhật ký hoạt động của API (lưu trong bộ nhớ — giữ 500 bản ghi gần nhất).
const MAX_ENTRIES = 500;
const entries = [];
let nextId = 1;

function record(entry) {
  const item = {
    id: nextId++,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  entries.push(item);
  while (entries.length > MAX_ENTRIES) entries.shift();
  return item;
}

function list(limit = 200) {
  const n = Math.min(Math.max(Number(limit) || 200, 1), MAX_ENTRIES);
  return entries.slice(-n).reverse(); // mới nhất lên đầu
}

function count() {
  return entries.length;
}

function clear() {
  entries.length = 0;
}

module.exports = { record, list, count, clear, MAX_ENTRIES };