// 局部释放反馈在保存成功后触发。CSS 回退适用于缺少 Web Animations API 的 WebView。
function atlasFeedback(element, kind) {
  if (!element || atlasEffects.reduced()) return;
  if (element.dataset.feedback) {
    delete element.dataset.feedback;
    // 重复点击同一控件时，从头重播同一个反馈。
    void element.offsetWidth;
  }
  element.dataset.feedback = kind;
}

document.addEventListener("animationend", event => {
  if (event.animationName?.startsWith("atlasFeedback") && event.target.dataset) {
    delete event.target.dataset.feedback;
  }
});
