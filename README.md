# FinTrack — Telegram Expense Bot for Google Sheets

A Google Apps Script bot for tracking shared project expenses directly from a Telegram group. It listens to messages inside specific Forum topics, logs entries into separate Google Sheets tabs, uploads receipt photos to Google Drive, and calculates spending summaries on demand.

## How It Works

1. Team members post an expense in a project's Telegram Forum topic (for example: `Cloud hosting 120 #infra`, or a receipt photo with the expense in the caption).
2. The webhook checks the sender's Telegram ID against an allowlist and routes the entry to the matching sheet tab based on the topic ID (`message_thread_id`).
3. If an image is attached, the script saves it to a dedicated Google Drive folder and inserts a shareable link into the spreadsheet row.
4. Typing `/menu` inside any topic brings up inline buttons to view 7-day or 30-day totals broken down by team member and `#category` tag.

## Spreadsheet Structure

Create a Google Sheet with one tab per project (e.g., `Project Alpha`, `Project Beta`) plus a `Logs` tab for incoming webhook payloads and error tracking. Project tabs expect the following column order:

- **Column A:** Timestamp
- **Column B:** Sender Name
- **Column C:** Item Description
- **Column D:** Amount
- **Column E:** Telegram User ID
- **Column F:** Notes / Summary
- **Column G:** Category Hashtag
- **Column H:** Google Drive Receipt URL

## Setup & Deployment

1. Create a new bot via `@BotFather` and copy the API token.
2. Open your Google Sheet, go to **Extensions > Apps Script**, and paste the contents of `Code.gs`.
3. Fill in `TOKEN`, `ALLOWED_USERS`, and your forum topic IDs at the top of `Code.gs`. You can send `/debug` in any Telegram topic to print your user ID and the current thread ID.
4. Run `triggerDriveAuth()` once from the Apps Script editor to grant Google Drive permissions.
5. Click **Deploy > New deployment**, choose **Web app**, set **Execute as** to *Me* and **Who has access** to *Anyone*, then copy the Web App URL.
6. Register the webhook by visiting `https://api.telegram.org/bot<YOUR_TOKEN>/setWebhook?url=<YOUR_WEB_APP_URL>` in your browser.