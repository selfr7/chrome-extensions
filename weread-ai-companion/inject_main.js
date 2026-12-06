(function () {
  const EVENT_HIGHLIGHT = "WEREAD_AI_HIGHLIGHT_CAPTURED";
  const EVENT_BOOK_ID = "WEREAD_AI_BOOK_ID";
  const EVENT_DEBUG_LOG = "WEREAD_AI_DEBUG_LOG";
  const EVENT_WRITE_NOTE = "WEREAD_AI_WRITE_NOTE_REQ";
  const EVENT_WRITE_RESULT = "WEREAD_AI_WRITE_NOTE_RES";
  const EVENT_SYNC_LATEST = "WEREAD_AI_SYNC_LATEST_REQ";
  const EVENT_SYNC_RESULT = "WEREAD_AI_SYNC_LATEST_RES";
  const EVENT_SET_DEBUG = "WEREAD_AI_SET_DEBUG";

  let debugMode = false;
  let lastBookId = null;

  window.addEventListener(EVENT_SET_DEBUG, (e) => {
    debugMode = Boolean(e.detail?.enabled);
  });

  function emitDebug(source, url, bodyPreview) {
    if (!debugMode) return;
    window.dispatchEvent(
      new CustomEvent(EVENT_DEBUG_LOG, {
        detail: {
          source,
          url: String(url || ""),
          bodyPreview: typeof bodyPreview === "string" ? bodyPreview.slice(0, 400) : String(bodyPreview || ""),
          time: new Date().toLocaleTimeString()
        }
      })
    );
  }

  // Safely decode UTF-8 Base64 (WeRead addBookmark encodes markText as Base64 UTF-8)
  function decodeMarkText(raw) {
    if (!raw || typeof raw !== "string") return "";
    // If it already contains CJK or spaces, it's probably plain text
    if (/[\u4e00-\u9fff\s]/.test(raw)) return raw;
    try {
      const bin = atob(raw);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return decoded || raw;
    } catch {
      return raw;
    }
  }

  function recordBookId(bookId) {
    if (!bookId || bookId === lastBookId) return;
    lastBookId = String(bookId);
    window.dispatchEvent(new CustomEvent(EVENT_BOOK_ID, { detail: { bookId: lastBookId } }));
  }

  function tryExtractBookIdFromUrl(urlStr) {
    try {
      const u = new URL(urlStr, location.origin);
      const bid = u.searchParams.get("bookId");
      if (bid) recordBookId(bid);
    } catch {
      // ignore
    }
  }

  function tryEmitHighlight(source, url, bodyText) {
    if (!url) return;
    const urlStr = String(url);
    tryExtractBookIdFromUrl(urlStr);

    if (typeof bodyText !== "string") return;
    const lowerUrl = urlStr.toLowerCase();

    if (lowerUrl.includes("weread.qq.com") || urlStr.startsWith("/")) {
      emitDebug(source, urlStr, bodyText);
    }

    if (!lowerUrl.includes("bookmark") && !lowerUrl.includes("underline")) return;

    try {
      const payload = JSON.parse(bodyText);
      if (payload?.bookId) recordBookId(payload.bookId);
      const rawMark = payload?.markText || payload?.abstract || payload?.text;
      if (payload && rawMark && payload.bookId) {
        const markText = decodeMarkText(rawMark);
        window.dispatchEvent(
          new CustomEvent(EVENT_HIGHLIGHT, {
            detail: {
              bookId: String(payload.bookId),
              chapterUid: payload.chapterUid ?? payload.chapterId ?? 0,
              range: payload.range || "",
              markText,
              capturedAt: Date.now()
            }
          })
        );
      }
    } catch {
      // Ignore non-JSON bodies
    }
  }

  // Hook window.fetch
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const [resource, config] = args;
    const url = typeof resource === "string" ? resource : resource?.url || "";
    const method = (config?.method || resource?.method || "GET").toUpperCase();
    tryExtractBookIdFromUrl(url);
    if (method === "POST" && config?.body) {
      tryEmitHighlight("fetch", url, config.body);
    }
    return origFetch.apply(this, args);
  };

  // Hook XMLHttpRequest
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._wrMethod = method;
    this._wrUrl = url;
    tryExtractBookIdFromUrl(String(url || ""));
    return origOpen.apply(this, [method, url, ...rest]);
  };
  XMLHttpRequest.prototype.send = function (body) {
    if (this._wrMethod?.toUpperCase() === "POST" && body) {
      tryEmitHighlight("xhr", this._wrUrl, body);
    }
    return origSend.apply(this, [body]);
  };

  // Manual fallback: sync latest highlight from bookmarklist API
  window.addEventListener(EVENT_SYNC_LATEST, async (e) => {
    const bookId = e.detail?.bookId || lastBookId;
    if (!bookId) {
      window.dispatchEvent(
        new CustomEvent(EVENT_SYNC_RESULT, {
          detail: { ok: false, error: "尚未获取到 bookId，请先在书中翻页或划一条线" }
        })
      );
      return;
    }
    try {
      const res = await origFetch(`https://weread.qq.com/web/book/bookmarklist?bookId=${encodeURIComponent(bookId)}`, {
        credentials: "include"
      });
      const data = await res.json();
      const list = data?.updated || [];
      if (!list.length) {
        window.dispatchEvent(
          new CustomEvent(EVENT_SYNC_RESULT, {
            detail: { ok: false, error: "当前书籍暂无划线记录" }
          })
        );
        return;
      }
      // Pick the most recent highlight by createTime
      const latest = [...list].sort((a, b) => (b.createTime || 0) - (a.createTime || 0))[0];
      const hl = {
        bookId: String(bookId),
        chapterUid: latest.chapterUid ?? 0,
        range: latest.range || "",
        markText: latest.markText || "",
        capturedAt: (latest.createTime ? latest.createTime * 1000 : Date.now())
      };
      window.dispatchEvent(new CustomEvent(EVENT_HIGHLIGHT, { detail: hl }));
      window.dispatchEvent(new CustomEvent(EVENT_SYNC_RESULT, { detail: { ok: true, highlight: hl } }));
    } catch (err) {
      window.dispatchEvent(new CustomEvent(EVENT_SYNC_RESULT, { detail: { ok: false, error: err.message } }));
    }
  });

  // Write note back to WeRead using same-origin session cookies
  window.addEventListener(EVENT_WRITE_NOTE, async (e) => {
    const { bookId, chapterUid, range, markText, content, isPrivate } = e.detail;
    try {
      const res = await origFetch("https://weread.qq.com/web/review/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          bookId,
          chapterUid,
          range,
          abstract: markText,
          content,
          type: 1,
          isPrivate: isPrivate ? 1 : 0
        })
      });
      const data = await res.json();
      window.dispatchEvent(
        new CustomEvent(EVENT_WRITE_RESULT, {
          detail: {
            ok: res.ok && (!data.errCode || data.errCode === 0),
            data
          }
        })
      );
    } catch (err) {
      window.dispatchEvent(
        new CustomEvent(EVENT_WRITE_RESULT, {
          detail: { ok: false, error: err.message }
        })
      );
    }
  });
})();
