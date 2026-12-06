chrome.storage.local.get(["debugMode"], (res) => {
  window.dispatchEvent(
    new CustomEvent("WEREAD_AI_SET_DEBUG", {
      detail: { enabled: Boolean(res.debugMode) }
    })
  );
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.debugMode) {
    window.dispatchEvent(
      new CustomEvent("WEREAD_AI_SET_DEBUG", {
        detail: { enabled: Boolean(changes.debugMode.newValue) }
      })
    );
  }
});

window.addEventListener("WEREAD_AI_HIGHLIGHT_CAPTURED", (e) => {
  chrome.runtime.sendMessage({
    type: "NEW_HIGHLIGHT",
    payload: e.detail
  }).catch(() => {});
});

window.addEventListener("WEREAD_AI_BOOK_ID", (e) => {
  chrome.runtime.sendMessage({
    type: "CURRENT_BOOK_ID",
    bookId: e.detail?.bookId
  }).catch(() => {});
});

window.addEventListener("WEREAD_AI_DEBUG_LOG", (e) => {
  chrome.runtime.sendMessage({
    type: "DEBUG_LOG",
    payload: e.detail
  }).catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "WRITE_NOTE_TO_WEREAD") {
    const timer = setTimeout(() => {
      window.removeEventListener("WEREAD_AI_WRITE_NOTE_RES", onResult);
      sendResponse({ ok: false, error: "请求超时，请确认微信读书页面已刷新" });
    }, 15000);

    const onResult = (e) => {
      clearTimeout(timer);
      window.removeEventListener("WEREAD_AI_WRITE_NOTE_RES", onResult);
      sendResponse(e.detail);
    };

    window.addEventListener("WEREAD_AI_WRITE_NOTE_RES", onResult);
    window.dispatchEvent(new CustomEvent("WEREAD_AI_WRITE_NOTE_REQ", { detail: msg.payload }));
    return true;
  }

  if (msg.type === "SYNC_LATEST_HIGHLIGHT") {
    const timer = setTimeout(() => {
      window.removeEventListener("WEREAD_AI_SYNC_LATEST_RES", onSync);
      sendResponse({ ok: false, error: "拉取超时，请刷新微信读书页面重试" });
    }, 15000);

    const onSync = (e) => {
      clearTimeout(timer);
      window.removeEventListener("WEREAD_AI_SYNC_LATEST_RES", onSync);
      sendResponse(e.detail);
    };

    window.addEventListener("WEREAD_AI_SYNC_LATEST_RES", onSync);
    window.dispatchEvent(new CustomEvent("WEREAD_AI_SYNC_LATEST_REQ", { detail: msg.payload || {} }));
    return true;
  }
});
