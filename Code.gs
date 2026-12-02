// ================= BOT CONFIGURATION =================
// Replace with your active token from @BotFather:
const TOKEN = "YOUR_TELEGRAM_BOT_TOKEN";

// Access control allowlist (Telegram User IDs)
const ALLOWED_USERS = [123456789, 987654321];

// Telegram Forum Topic (Thread) IDs mapped to separate projects
const THREAD_PROJECT_ALPHA = 7; // Topic: "Project Alpha"
const THREAD_PROJECT_BETA = 5;  // Topic: "Project Beta"

const TELEGRAM_API = "https://api.telegram.org/bot" + TOKEN;

// ================= WEBHOOK ENTRYPOINT =================
function doPost(e) {
  try {
    const logSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Logs");
    if (logSheet) {
      logSheet.appendRow([new Date(), "Incoming Update", e.postData.contents]);
    }

    const update = JSON.parse(e.postData.contents);
    if (update.message) {
      handleMessage(update.message);
    } else if (update.callback_query) {
      handleCallback(update.callback_query);
    }
  } catch (err) {
    const logSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Logs");
    if (logSheet) {
      logSheet.appendRow([new Date(), "CRITICAL ERROR", err.toString()]);
    }
  }
}

function handleMessage(msg) {
  const chatId = msg.chat.id;
  const threadId = msg.message_thread_id || null;

  // Extract text from either standard message or photo caption
  const text = msg.text || msg.caption || "";
  const hasPhoto = Boolean(msg.photo);

  if (!text && !hasPhoto) return;

  const userId = msg.from ? msg.from.id : null;
  const userName = msg.from ? (msg.from.first_name || "Unknown") : "Anonymous";

  // Helper command to inspect User ID and Forum Thread ID during setup
  if (text.startsWith("/debug")) {
    let debugInfo = "SETUP DIAGNOSTICS:\n\n";
    debugInfo += "Your Telegram ID: " + userId + "\n";
    debugInfo += "Current Thread ID: " + (threadId || "General") + "\n\n";
    sendMessage(chatId, debugInfo, threadId);
    return;
  }

  // Enforce allowlist security
  if (ALLOWED_USERS.length > 0) {
    if (!userId || !ALLOWED_USERS.includes(userId)) return;
  }

  // Prompt user if receipt image is sent without an expense description/amount
  if (hasPhoto && !text) {
    sendMessage(
      chatId,
      "⚠️ Receipt photo received without an amount. Please resend the image and include the expense in the **Caption** (e.g., `Hardware supplies 250 #materials`).",
      threadId
    );
    return;
  }

  let targetSheet = "";
  let projectName = "";

  // Route message to the corresponding Google Sheet tab based on Forum Topic
  if (threadId !== null && threadId === THREAD_PROJECT_ALPHA) {
    targetSheet = "Project Alpha";
    projectName = "🏛️ Project Alpha";
  } else if (threadId !== null && threadId === THREAD_PROJECT_BETA) {
    targetSheet = "Project Beta";
    projectName = "🌿 Project Beta";
  } else {
    sendMessage(
      chatId,
      "⚠️ Please post expenses inside the **Project Alpha** or **Project Beta** forum topics.",
      threadId
    );
    return;
  }

  // Interactive analytics menu trigger
  if (text === "/menu" || text.toLowerCase() === "menu") {
    sendMenu(
      chatId,
      threadId,
      "📊 **" + projectName + " — Expense Dashboard**\nSelect a reporting period:"
    );
    return;
  }

  // Parse expense description, amount, and category hashtag
  const parsed = parseExpense(text);

  if (parsed.amount > 0) {
    let receiptUrl = "";

    // Upload attached receipt photo to Google Drive if present
    if (hasPhoto) {
      sendMessage(chatId, "⏳ Uploading receipt to Google Drive...", threadId);
      const fileId = msg.photo[msg.photo.length - 1].file_id;
      receiptUrl = downloadTelegramFile(fileId);
    }

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(targetSheet);
    const date = new Date();

    // Columns: Date(A) | User(B) | Description(C) | Amount(D) | UserID(E) | Summary(F) | Tag(G) | ReceiptURL(H)
    sheet.appendRow([
      date,
      userName,
      parsed.description,
      parsed.amount,
      userId || "Hidden",
      "",
      parsed.tag,
      receiptUrl
    ]);

    let reply = "✅ **Logged to: " + projectName + "**\n";
    reply += "💰 Amount: **$" + parsed.amount + "**\n";
    reply += "📝 Item: _" + parsed.description + "_\n";
    reply += "🏷️ Category: **" + parsed.tag + "**\n";
    if (receiptUrl) reply += "📸 Receipt: [View on Drive](" + receiptUrl + ")\n";
    reply += "👤 Logged by: " + userName;

    sendMessage(chatId, reply, threadId);
  } else {
    sendMessage(
      chatId,
      "⚠️ Could not detect an amount. Try format: `Server hosting 45 #infra`",
      threadId
    );
  }
}

function parseExpense(text) {
  const hashtagMatch = text.match(/#\S+/);
  let tag = "#general";
  let textWithoutTag = text;

  if (hashtagMatch) {
    tag = hashtagMatch[0].toLowerCase();
    textWithoutTag = text.replace(hashtagMatch[0], "").trim();
  }

  const numbers = textWithoutTag.match(/\d+(\.\d+)?/);
  if (!numbers) return { amount: 0, description: textWithoutTag, tag: tag };

  const amount = Math.round(parseFloat(numbers[0]) * 100) / 100;
  let description = textWithoutTag.replace(numbers[0], "").trim();
  description = description.replace(/^(\$|usd|eur)\.?\s*/i, "").trim();
  if (!description) description = "General expense";

  return { amount: amount, description: description, tag: tag };
}

function downloadTelegramFile(fileId) {
  try {
    const getFileUrl = TELEGRAM_API + "/getFile?file_id=" + fileId;
    const res = UrlFetchApp.fetch(getFileUrl);
    const json = JSON.parse(res.getContentText());

    if (json.ok) {
      const filePath = json.result.file_path;
      const downloadUrl = "https://api.telegram.org/file/bot" + TOKEN + "/" + filePath;
      const fileBlob = UrlFetchApp.fetch(downloadUrl).getBlob();

      let folder;
      const folders = DriveApp.getFoldersByName("Expense Receipts");
      if (folders.hasNext()) {
        folder = folders.next();
      } else {
        folder = DriveApp.createFolder("Expense Receipts");
      }

      const file = folder.createFile(fileBlob);
      file.setName(
        "Receipt_" +
          Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd_HH-mm") +
          ".jpg"
      );
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return file.getUrl();
    }
  } catch (e) {
    return "Upload error: " + e.toString();
  }
  return "";
}

function sendMenu(chatId, threadId, text) {
  const sheetUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  const keyboard = {
    inline_keyboard: [
      [{ text: "📅 Last 7 Days Report", callback_data: "rep_7" }],
      [{ text: "📊 Last 30 Days Report", callback_data: "rep_30" }],
      [{ text: "🟢 Open Google Sheet", url: sheetUrl }]
    ]
  };
  const data = {
    method: "sendMessage",
    chat_id: chatId,
    text: text,
    parse_mode: "Markdown",
    reply_markup: JSON.stringify(keyboard)
  };
  if (threadId) data.message_thread_id = threadId;
  payload(data);
}

function handleCallback(query) {
  const chatId = query.message.chat.id;
  const threadId = query.message.message_thread_id || null;
  const data = query.data;
  const userId = query.from.id;

  if (ALLOWED_USERS.length > 0 && !ALLOWED_USERS.includes(userId)) return;

  let targetSheet = "";
  let projectName = "";
  if (threadId === THREAD_PROJECT_ALPHA) {
    targetSheet = "Project Alpha";
    projectName = "Project Alpha";
  }
  if (threadId === THREAD_PROJECT_BETA) {
    targetSheet = "Project Beta";
    projectName = "Project Beta";
  }

  if (data.startsWith("rep_") && targetSheet !== "") {
    const days = parseInt(data.split("_")[1], 10);
    const reportText = generateReport(days, targetSheet, projectName);

    sendMessage(chatId, reportText, threadId);
    payload({ method: "answerCallbackQuery", callback_query_id: query.id });
  }
}

function generateReport(days, sheetName, projectName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  const now = new Date();
  const cutoffDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  let total = 0;
  let userSummary = {};
  let categorySummary = {};

  for (let i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    const rowDate = new Date(data[i][0]);
    const userName = data[i][1];
    const amount = parseFloat(data[i][3] || 0);
    const tag = data[i][6] || "#general";

    if (rowDate >= cutoffDate) {
      total += amount;
      userSummary[userName] = (userSummary[userName] || 0) + amount;
      categorySummary[tag] = (categorySummary[tag] || 0) + amount;
    }
  }

  total = Math.round(total * 100) / 100;

  let report = "📊 **" + projectName + " — " + days + "-Day Summary**\n\n";
  if (total === 0) return report + "No expenses recorded for this period.";

  report += "👥 **By Team Member:**\n";
  for (let user in userSummary) {
    report += "  👤 " + user + ": **$" + Math.round(userSummary[user] * 100) / 100 + "**\n";
  }

  report += "\n🏷️ **By Category:**\n";
  for (let cat in categorySummary) {
    report += "  " + cat + ": **$" + Math.round(categorySummary[cat] * 100) / 100 + "**\n";
  }

  report += "\n💰 **Total Spent: $" + total + "**";
  return report;
}

function sendMessage(chatId, text, threadId) {
  const data = {
    method: "sendMessage",
    chat_id: chatId,
    text: text,
    parse_mode: "Markdown"
  };
  if (threadId) data.message_thread_id = threadId;
  payload(data);
}

function payload(data) {
  const method = data.method;
  const options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(data),
    muteHttpExceptions: true
  };
  const response = UrlFetchApp.fetch(TELEGRAM_API + "/" + method, options);
  const logSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Logs");
  if (logSheet) {
    logSheet.appendRow([new Date(), "Telegram Response (" + method + ")", response.getContentText()]);
  }
}

// Run once manually in Apps Script editor to grant Google Drive permissions
function triggerDriveAuth() {
  DriveApp.getRootFolder();
  Logger.log("Google Drive access authorized successfully.");
}