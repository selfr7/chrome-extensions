chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.error("SidePanel setup error:", err));

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "NEW_HIGHLIGHT" && msg.payload) {
    chrome.storage.local.set({ latestHighlight: msg.payload });
  }
  if (msg.type === "CURRENT_BOOK_ID" && msg.bookId) {
    chrome.storage.local.set({ currentBookId: msg.bookId });
  }
});
