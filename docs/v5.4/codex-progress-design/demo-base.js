const SEAL_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M0 9l1-1h2v8H1l-1-1zM4.5 5l1-1H8v6.5h8V4h2.5l1 1v14l-1 1H16v-6.5H8V20H5.5l-1-1zM21 8h2l1 1v6l-1 1h-2z"/></svg>';
function closeSheetEl(mask, sheet) {
  mask.classList.remove("show");
  sheet.classList.remove("show");
  setTimeout(() => { mask.remove(); sheet.remove(); }, 380);
}

window.__androidBack = function () {
  // 更新进度弹窗：可关闭的阶段（权限/失败/完成/取消）按返回=关闭；下载中吞掉返回，避免误触退出。
  const progClose = document.querySelector(".update-progress-sheet #upgClose");
  if (progClose) { progClose.click(); return true; }
  if (document.querySelector(".update-progress-sheet")) return true;
 return false; };
