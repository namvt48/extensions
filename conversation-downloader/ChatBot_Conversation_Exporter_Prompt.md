# 📋 Prompt Xây Dựng Chrome/Edge Extension: Chat Conversation Exporter

## 🎯 Mục Tiêu Dự Án
Xây dựng một Chrome/Edge extension cho phép người dùng tải các cuộc hội thoại từ ChatGPT, Claude, và Gemini về máy tính dưới dạng file Markdown có kèm metadata, với giao diện popup, hỗ trợ tải toàn bộ lịch sử hoặc conversation hiện tại.

---

## 📦 Thông Số Kỹ Thuật Chi Tiết

### 1. **Nền Tảng & Tương Thích**
- **Nền tảng hỗ trợ:** Chrome, Chromium-based browsers (Edge, Brave, Opera)
- **Phiên bản tối thiểu:** Chrome 90+
- **Manifest version:** V3 (theo chuẩn mới nhất của Google)

### 2. **Định Dạng Output**
- **Format chính:** Markdown (.md)
- **Cấu trúc file:**
  - 1 file cho mỗi conversation
  - Tất cả file được lưu trong 1 folder (user có thể chọn vị trí)
  - Tên file: `YYYY-MM-DD_conversation-title.md` (auto-generate)

### 3. **Metadata Cần Bao Gồm**
Mỗi file Markdown sẽ có header metadata như sau:

```markdown
---
title: [Tiêu đề cuộc hội thoại]
model: [Tên mô hình: GPT-4, Claude 3, Gemini Pro, etc.]
platform: [Nền tảng: ChatGPT / Claude / Gemini]
created_at: [Ngày giờ tạo: ISO 8601 format]
updated_at: [Lần cập nhật cuối cùng]
message_count: [Tổng số tin nhắn]
---

# [Tiêu đề cuộc hội thoại]

## Thông tin chi tiết
- **Mô hình:** [Model name]
- **Nền tảng:** [Platform]
- **Bắt đầu:** [Created date]
- **Cập nhật lần cuối:** [Updated date]
- **Tổng tin nhắn:** [Message count]

---

## Nội dung hội thoại

[Nội dung chi tiết tại đây]
```

### 4. **Cách Lấy Dữ Liệu (Data Extraction)**
- **Phương pháp:** Scrape HTML từ DOM
- **Các bước:**
  1. Detect nền tảng hiện tại (ChatGPT, Claude, Gemini)
  2. Lấy structure HTML dựa trên platform
  3. Parse tin nhắn từ DOM selectors cụ thể
  4. Trích xuất metadata (title, model, timestamp)
  5. Format lại thành Markdown

### 5. **Xử Lý Các Yếu Tố Đặc Biệt**

#### A. **Code Blocks**
- Giữ nguyên định dạng code
- Thêm syntax highlighting marker trong Markdown
- Format: ` ```language\ncode\n``` `
- Ví dụ:
```markdown
**User:** Viết một hàm Python

**Assistant:**
\`\`\`python
def hello_world():
    print("Hello, World!")
\`\`\`
```

#### B. **Hình Ảnh**
- Lưu hình ảnh dưới dạng base64 embedded trong Markdown
- Hoặc: Download hình ảnh vào folder con `images/` và reference qua link
- Format: `![alt text](./images/image-name.png)`

#### C. **Math Formulas & LaTeX**
- Giữ nguyên LaTeX format: `$...$` cho inline, `$$...$$` cho block
- Ví dụ:
```markdown
Công thức toán học: $E = mc^2$

Phương trình:
$$
\frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$
```

#### D. **Special Elements**
- Tables: Chuyển thành Markdown table format
- Lists: Giữ nguyên format (bullets, numbered)
- Quotes/Blockquotes: Sử dụng `> ` Markdown syntax
- Links: Giữ nguyên format `[text](url)`

### 6. **Format Markdown Chi Tiết**

```markdown
---
title: Example Conversation
model: GPT-4
platform: ChatGPT
created_at: 2024-01-15T10:30:00Z
updated_at: 2024-01-15T11:45:00Z
message_count: 12
---

# Example Conversation

## Thông tin chi tiết
- **Mô hình:** GPT-4
- **Nền tảng:** ChatGPT
- **Bắt đầu:** 2024-01-15 10:30:00
- **Cập nhật lần cuối:** 2024-01-15 11:45:00
- **Tổng tin nhắn:** 12

---

## Nội dung hội thoại

### 1. User
Xin chào, bạn là ai?

### 2. Assistant
Tôi là Claude, một AI assistant...

### 3. User
Bạn có thể giúp tôi với...

### 4. Assistant
Tất nhiên, tôi có thể...

\`\`\`python
def example():
    return True
\`\`\`

[Tiếp tục...]
```

---

## 🎨 Giao Diện & UX

### 1. **Popup Interface (Click Icon Extension)**
- **Kích thước:** 400px x 500px
- **Chứa các phần chính:**
  - **Header:** Logo + tiêu đề "Chat Exporter"
  - **Download Options:** 2 nút chính
    - "📥 Download Current Chat" (conversation hiện tại)
    - "📥 Download All History" (toàn bộ lịch sử)
  - **Settings Button:** Icon cog (⚙️) dẫn tới settings
  - **History Section:** Danh sách các file đã tải gần đây
  - **Theme Toggle:** Dark/Light mode switch

### 2. **Download Flow**
1. User click nút download
2. Hiện dialog chọn folder (nếu là lần đầu tiên)
3. Progress bar hiển thị tiến độ tải
4. Toast notification khi hoàn thành
5. Cập nhật lịch sử tải trong popup

### 3. **Settings Panel**
- Auto-open trong popup khi user click ⚙️
- Các tuỳ chọn:
  - **Download folder location:** Chọn thư mục mặc định
  - **Include metadata:** Toggle (default ON)
  - **File naming format:** Dropdown (timestamp + title, chỉ title, custom)
  - **Image handling:** Dropdown (base64, external links, download)
  - **Theme:** Light/Dark/Auto
  - **Auto-clear history:** Dropdown (never, 7 days, 30 days)
  - **Notification sound:** Toggle (default ON)

### 4. **Dark Mode**
- CSS variables cho colors
- Automatic detection từ system preference
- Manual toggle trong settings
- Smooth transition khi switch

### 5. **Notifications & Progress**
- **Toast notifications:**
  - Success: "✅ Downloaded: chat-title.md"
  - Error: "❌ Failed to download. Please try again."
  - Info: "ℹ️ Processing 5 conversations..."
- **Progress bar:**
  - Hiển thị % complete
  - Estimated time remaining
  - Cancel button

---

## 💾 Lịch Sử Tải (Download History)

### Storage Method
- Lưu trữ trong `chrome.storage.local` (dữ liệu local, không sync)
- Maximum 100 entries (oldest auto-delete)

### History Entry Format
```json
{
  "id": "uuid",
  "title": "conversation-title",
  "platform": "ChatGPT",
  "downloadedAt": "2024-01-15T10:30:00Z",
  "fileSize": "45 KB",
  "type": "current|all",
  "status": "success|failed"
}
```

### History UI Display
- Hiển thị trong popup dưới settings
- Mỗi entry: [Title] • [Platform] • [Date] • [Size]
- Click để open file (nếu còn tồn tại)
- Swipe to delete individual history

---

## 🔍 Platform Detection & Selectors

### ChatGPT (chat.openai.com)
- **Title selector:** Lấy từ page title hoặc URL
- **Messages container:** `.group` hoặc `.w-full` (tuỳ UI version)
- **Message content:** `.whitespace-pre-wrap` hoặc text nodes
- **Model info:** Từ header hoặc API call inspection
- **Metadata:** Từ URL parameters hoặc DOM attributes

### Claude (claude.ai)
- **Title selector:** `.conversation-title` hoặc từ page title
- **Messages container:** `.MessageGroup` hoặc `.flex flex-col`
- **Message content:** `.message-content` hoặc `.prose`
- **Model info:** Từ sidebar hoặc message metadata
- **Metadata:** Từ conversation object trong localStorage

### Gemini (gemini.google.com)
- **Title selector:** Lấy từ page title
- **Messages container:** `.message-group` hoặc `.flex-col`
- **Message content:** `.message-text` hoặc `.content`
- **Model info:** Từ settings atau conversation metadata
- **Metadata:** Từ URL hoặc API inspection

---

## 🛠️ Tính Năng Kỹ Thuật Chi Tiết

### 1. **Auto-Platform Detection**
```javascript
function detectPlatform() {
  const url = window.location.hostname;
  if (url.includes('openai.com')) return 'ChatGPT';
  if (url.includes('claude.ai')) return 'Claude';
  if (url.includes('gemini.google.com')) return 'Gemini';
  return 'Unknown';
}
```

### 2. **DOM Parsing & Sanitization**
- Loại bỏ HTML tags (giữ text content)
- Escape special characters Markdown
- Handle nested elements (quotes, lists, tables)
- Preserve line breaks & formatting

### 3. **File Generation**
- Generate Markdown string
- Convert sang Blob
- Create download link với auto-filename
- Trigger browser download

### 4. **Batch Download (All History)**
- Detect tất cả conversations từ sidebar
- Loop qua mỗi conversation
- Extract content
- Generate file
- Track progress
- Zip toàn bộ files (optional)

### 5. **Error Handling**
- Try-catch cho mỗi parsing step
- Fallback selectors nếu primary selector không tìm thấy
- User-friendly error messages
- Retry mechanism

---

## 📁 Project Structure

```
chat-exporter-extension/
├── manifest.json
├── src/
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.js
│   │   └── popup.css
│   ├── settings/
│   │   ├── settings.html
│   │   ├── settings.js
│   │   └── settings.css
│   ├── background/
│   │   └── background.js
│   ├── content/
│   │   ├── content.js
│   │   └── content.css
│   ├── utils/
│   │   ├── parser.js (platform detection & parsing)
│   │   ├── markdown.js (markdown generation)
│   │   ├── storage.js (chrome.storage handling)
│   │   └── download.js (file download logic)
│   └── styles/
│       ├── common.css (shared styles)
│       ├── dark-mode.css
│       └── light-mode.css
├── assets/
│   ├── icon-16.png
│   ├── icon-48.png
│   ├── icon-128.png
│   └── logo.svg
└── README.md
```

---

## 🔐 Permissions Required

```json
{
  "permissions": [
    "activeTab",
    "scripting",
    "storage",
    "downloads"
  ],
  "host_permissions": [
    "https://chat.openai.com/*",
    "https://claude.ai/*",
    "https://gemini.google.com/*"
  ]
}
```

---

## 🧪 Testing Checklist

- [ ] Popup mở đúng kích thước & vị trí
- [ ] Detect platform chính xác (ChatGPT, Claude, Gemini)
- [ ] Extract metadata đầy đủ
- [ ] Parse tin nhắn không bị mất content
- [ ] Code blocks giữ format đúng
- [ ] Hình ảnh embedded hoặc download đúng
- [ ] Math formulas giữ nguyên LaTeX
- [ ] File naming auto-generate với timestamp
- [ ] Download tới folder đúng
- [ ] Download all history hoạt động (nhiều files)
- [ ] Progress bar hiển thị đúng
- [ ] Notifications hiển thị
- [ ] Dark mode hoạt động mượt
- [ ] History tracking đúng
- [ ] Settings save & restore đúng
- [ ] Error handling & fallback hoạt động
- [ ] Extension không lag khi download lớn

---

## 📝 Notes

1. **Performance:** Optimize DOM parsing để không block UI
2. **Compatibility:** Test lại khi các platform update UI
3. **Privacy:** Không gửi dữ liệu ra ngoài, tất cả xử lý local
4. **User Experience:** Provide clear feedback cho mỗi action
5. **Accessibility:** Đảm bảo keyboard navigation & screen reader support

---

## 🚀 Implementation Priority

1. **Phase 1 (MVP):**
   - Basic popup UI
   - Platform detection
   - Extract current chat
   - Export to Markdown
   - Basic settings

2. **Phase 2 (Enhancement):**
   - Download all history
   - Dark mode
   - Better error handling
   - Download history tracking

3. **Phase 3 (Polish):**
   - Settings persistence
   - Advanced features (batch processing, zip)
   - Notifications & progress bar
   - Code optimization

---

## ✨ Success Criteria

- ✅ Extension hoạt động trên Chrome & Edge
- ✅ Tải được current chat & all history
- ✅ Markdown output có đầy đủ metadata
- ✅ Giữ nguyên định dạng (code, images, formulas)
- ✅ Popup UI smooth & intuitive
- ✅ Dark mode hoạt động tốt
- ✅ Download history tracked
- ✅ Settings persist across sessions
- ✅ Error handling tốt
- ✅ No console errors
