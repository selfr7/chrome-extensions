const toggleSettingsBtn = document.getElementById("toggleSettingsBtn");
const syncHighlightBtn = document.getElementById("syncHighlightBtn");
const settingsPanel = document.getElementById("settingsPanel");
const apiBaseUrlInput = document.getElementById("apiBaseUrl");
const apiKeyInput = document.getElementById("apiKey");
const modelNameInput = document.getElementById("modelName");
const saveTestBtn = document.getElementById("saveTestBtn");
const settingsStatusEl = document.getElementById("settingsStatus");
const debugCheckbox = document.getElementById("debugCheckbox");
const debugDrawer = document.getElementById("debugDrawer");
const debugLogsEl = document.getElementById("debugLogs");
const highlightTextEl = document.getElementById("highlightText");
const highlightMetaEl = document.getElementById("highlightMeta");
const chatHistoryEl = document.getElementById("chatHistory");
const questionEl = document.getElementById("question");
const askBtn = document.getElementById("askBtn");
const privateCheckbox = document.getElementById("privateCheckbox");

let currentHighlight = null;
let currentBookId = null;
let conversation = [];

// Load saved settings & last highlight
chrome.storage.local.get(
  ["aiBaseUrl", "aiApiKey", "aiModel", "debugMode", "latestHighlight", "currentBookId"],
  (res) => {
    apiBaseUrlInput.value = res.aiBaseUrl || "https://api.deepseek.com/v1";
    if (res.aiApiKey) apiKeyInput.value = res.aiApiKey;
    modelNameInput.value = res.aiModel || "deepseek-flash";
    if (res.aiApiKey && res.aiBaseUrl && res.aiModel) {
      settingsPanel.classList.add("hidden");
    }
    if (res.debugMode) {
      debugCheckbox.checked = true;
      debugDrawer.classList.remove("hidden");
    }
    if (res.currentBookId) currentBookId = res.currentBookId;
    if (res.latestHighlight) setHighlight(res.latestHighlight);
  }
);

function saveSettings() {
  chrome.storage.local.set({
    aiBaseUrl: apiBaseUrlInput.value.trim(),
    aiApiKey: apiKeyInput.value.trim(),
    aiModel: modelNameInput.value.trim()
  });
}

[apiBaseUrlInput, apiKeyInput, modelNameInput].forEach((el) => {
  el.addEventListener("input", saveSettings);
});

toggleSettingsBtn.addEventListener("click", () => {
  settingsPanel.classList.toggle("hidden");
});

debugCheckbox.addEventListener("change", () => {
  const enabled = debugCheckbox.checked;
  chrome.storage.local.set({ debugMode: enabled });
  debugDrawer.classList.toggle("hidden", !enabled);
});

function buildChatCompletionsEndpoint(rawUrl) {
  const cleaned = rawUrl.trim().replace(/\/+$/, "");
  if (cleaned.endsWith("/chat/completions")) return cleaned;
  if (cleaned.endsWith("/v1")) return `${cleaned}/chat/completions`;
  return `${cleaned}/v1/chat/completions`;
}

saveTestBtn.addEventListener("click", async () => {
  saveSettings();
  const baseUrl = apiBaseUrlInput.value.trim();
  const apiKey = apiKeyInput.value.trim();
  const model = modelNameInput.value.trim();
  if (!baseUrl || !apiKey || !model) {
    settingsStatusEl.className = "status-text err";
    settingsStatusEl.textContent = "请填全地址、Key 和模型";
    return;
  }

  saveTestBtn.disabled = true;
  settingsStatusEl.className = "status-text";
  settingsStatusEl.textContent = "正在保存并测试…";

  try {
    const endpoint = buildChatCompletionsEndpoint(baseUrl);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "hi" }],
        max_tokens: 10
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || data?.message || `HTTP ${res.status}`);
    }
    settingsStatusEl.className = "status-text ok";
    settingsStatusEl.textContent = "已保存，连接成功！";
  } catch (err) {
    settingsStatusEl.className = "status-text err";
    settingsStatusEl.textContent = "已保存，但连接失败：" + err.message;
  } finally {
    saveTestBtn.disabled = false;
  }
});

function setHighlight(hl) {
  currentHighlight = hl;
  if (hl.bookId) currentBookId = hl.bookId;
  conversation = [];
  chatHistoryEl.innerHTML = "";
  highlightTextEl.value = hl.markText || "";
  highlightMetaEl.textContent = `已捕获 · ${new Date(hl.capturedAt || Date.now()).toLocaleTimeString()}`;
}

syncHighlightBtn.addEventListener("click", async () => {
  syncHighlightBtn.disabled = true;
  highlightMetaEl.textContent = "正在拉取最新划线…";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes("weread.qq.com")) {
    highlightMetaEl.textContent = "请先切到微信读书页面";
    syncHighlightBtn.disabled = false;
    return;
  }
  chrome.tabs.sendMessage(
    tab.id,
    { type: "SYNC_LATEST_HIGHLIGHT", payload: { bookId: currentBookId } },
    (res) => {
      syncHighlightBtn.disabled = false;
      if (chrome.runtime.lastError) {
        highlightMetaEl.textContent = "请先刷新微信读书页面（F5）";
      } else if (res?.ok && res.highlight) {
        setHighlight(res.highlight);
      } else {
        highlightMetaEl.textContent = res?.error || "拉取失败";
      }
    }
  );
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "NEW_HIGHLIGHT" && msg.payload) {
    setHighlight(msg.payload);
  } else if (msg.type === "CURRENT_BOOK_ID" && msg.bookId) {
    currentBookId = msg.bookId;
  } else if (msg.type === "DEBUG_LOG" && msg.payload) {
    const line = `[${msg.payload.time}] (${msg.payload.source}) ${msg.payload.url}\n${msg.payload.bodyPreview}\n---\n`;
    if (debugLogsEl.textContent === "暂无拦截记录") debugLogsEl.textContent = "";
    debugLogsEl.textContent = line + debugLogsEl.textContent;
  }
});

document.querySelectorAll(".chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    questionEl.value = btn.dataset.prompt;
    askAI();
  });
});

questionEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (!askBtn.disabled) askAI();
  }
});

askBtn.addEventListener("click", askAI);

function appendMessage(role, text) {
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  const contentSpan = document.createElement("div");
  contentSpan.textContent = text;
  div.appendChild(contentSpan);

  if (role === "assistant") {
    const saveRow = document.createElement("div");
    saveRow.className = "save-row";

    const saveBtn = document.createElement("button");
    saveBtn.className = "save-btn";
    saveBtn.textContent = "存为划线笔记";

    const statusSpan = document.createElement("span");
    statusSpan.className = "save-status";

    saveBtn.addEventListener("click", () => saveNoteToWeRead(contentSpan.textContent, saveBtn, statusSpan));
    saveRow.appendChild(saveBtn);
    saveRow.appendChild(statusSpan);
    div.appendChild(saveRow);
  }

  chatHistoryEl.appendChild(div);
  chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight;
  return contentSpan;
}

async function askAI() {
  const baseUrl = apiBaseUrlInput.value.trim();
  const apiKey = apiKeyInput.value.trim();
  const model = modelNameInput.value.trim();
  const quoteText = highlightTextEl.value.trim();
  const question = questionEl.value.trim();

  if (!baseUrl || !apiKey || !model) {
    settingsPanel.classList.remove("hidden");
    settingsStatusEl.className = "status-text err";
    settingsStatusEl.textContent = "请先填写完整的 API 设置";
    return;
  }
  if (!quoteText) {
    highlightMetaEl.textContent = "请先在书中划线，或在此粘贴文字";
    return;
  }
  if (!question) return;

  questionEl.value = "";
  askBtn.disabled = true;
  appendMessage("user", question);

  const systemPrompt = `你是一位阅读伴读助手。用户正在微信读书中阅读并选中了以下原文：\n“${quoteText}”\n请结合这段原文回答用户的提问，语言清晰凝练，方便直接存为读书笔记。`;

  conversation.push({ role: "user", content: question });
  const replyNode = appendMessage("assistant", "思考中…");

  try {
    const endpoint = buildChatCompletionsEndpoint(baseUrl);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          ...conversation
        ]
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || data?.message || `HTTP ${res.status}`);
    }

    const replyText = data?.choices?.[0]?.message?.content || "未获取到有效回复";
    replyNode.textContent = replyText;
    conversation.push({ role: "assistant", content: replyText });
  } catch (err) {
    replyNode.textContent = "请求失败：" + err.message;
    conversation.pop();
  } finally {
    askBtn.disabled = false;
  }
}

async function saveNoteToWeRead(replyText, btn, statusEl) {
  if (!currentHighlight || !currentHighlight.bookId || !currentHighlight.range) {
    statusEl.textContent = "缺少划线坐标（请先在书中划线或点“拉取划线”）";
    return;
  }
  btn.disabled = true;
  statusEl.textContent = "正在写入…";

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes("weread.qq.com")) {
    statusEl.textContent = "请确保当前标签页停留在微信读书阅读页";
    btn.disabled = false;
    return;
  }

  chrome.tabs.sendMessage(
    tab.id,
    {
      type: "WRITE_NOTE_TO_WEREAD",
      payload: {
        ...currentHighlight,
        content: `[AI 笔记] ${replyText}`,
        isPrivate: privateCheckbox.checked
      }
    },
    (response) => {
      if (chrome.runtime.lastError) {
        statusEl.textContent = "通信失败，请刷新微信读书页面后重试";
        btn.disabled = false;
      } else if (response?.ok) {
        statusEl.textContent = privateCheckbox.checked ? "已存为私密想法" : "已存为公开想法";
      } else {
        const errInfo = response?.data?.errCode === -2041
          ? "触发风控验证(-2041)，请稍后再试"
          : JSON.stringify(response?.data || response?.error || "未知错误");
        statusEl.textContent = "写入失败：" + errInfo;
        btn.disabled = false;
      }
    }
  );
}
