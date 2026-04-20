# 🧠 Prompt Xây Dựng Chrome/Edge Extension: AI-Powered Whiteboard for Idea Organization

## 🎯 Mục Tiêu Dự Án
Xây dựng một Chrome/Edge extension cho phép người dùng:
1. Viết các ý tưởng lộn xộn, không cấu trúc trên một canvas trắng
2. AI tự động **phân loại, sắp xếp, phát triển** các ý tưởng
3. Tạo **visual mindmap** từ các ý tưởng
4. Lưu trữ trên **Firebase/Google Drive** (cloud)
5. **Integrate với Obsidian** chạy local (sync hai chiều)

---

## 📦 Thông Số Kỹ Thuật Chi Tiết

### 1. **Nền Tảng & Tương Thích**
- **Nền tảng hỗ trợ:** Chrome, Edge (Chromium-based)
- **Phiên bản tối thiểu:** Chrome 90+
- **Manifest version:** V3
- **Backend:** Firebase (Firestore + Cloud Storage)
- **AI APIs:** Claude (via API), ChatGPT (via unofficial API hoặc browser fetch)

### 2. **Kiến Trúc Tổng Quan**

```
┌─────────────────────────────────────────────────────────┐
│                    Chrome Extension                      │
├─────────────────────────────────────────────────────────┤
│  Popup (Quick Access) │ Full Page Editor (Sidebar/Tab)   │
│                       │                                   │
│                       ├─ Text Canvas (Input Ideas)        │
│                       ├─ AI Processing Panel              │
│                       ├─ Mindmap Viewer                   │
│                       └─ Export/Sync Options              │
├─────────────────────────────────────────────────────────┤
│  Background Service Worker                              │
│  ├─ AI Integration (Claude API, ChatGPT)                │
│  ├─ Firebase Sync                                        │
│  ├─ Obsidian Local Sync                                 │
│  └─ Data Processing                                      │
├─────────────────────────────────────────────────────────┤
│  Storage Layer                                           │
│  ├─ Local: IndexedDB (cache, offline)                   │
│  ├─ Cloud: Firebase Firestore + Storage                 │
│  └─ Obsidian: Local vault sync (via HTTP)               │
└─────────────────────────────────────────────────────────┘
```

---

## 🎨 Giao Diện & UX

### 1. **Access Points**

#### A. **Popup (Icon Extension Click)**
- **Kích thước:** 350px x 400px
- **Chức năng:**
  - Quick access to recent workspaces
  - "Create New Whiteboard" button
  - Settings shortcut
  - Sync status indicator
  - Recent activity log

```
┌─────────────────────────────┐
│ 💡 Idea Organizer          │
├─────────────────────────────┤
│                             │
│ ✨ Create New Whiteboard    │
│                             │
│ 📋 Recent Workspaces:       │
│ • Project X Ideas (5 min)   │
│ • Product Features (1 hour) │
│ • Learning Notes (2 days)   │
│                             │
│ ☁️ Cloud Sync: OK            │
│ 📖 Obsidian: Connected      │
│                             │
│ ⚙️ Settings | 🔄 Sync       │
└─────────────────────────────┘
```

#### B. **Full Page Editor (Sidebar or Full Tab)**
- **Mode 1 (Sidebar):** 40% width sidebar trên bên phải của browser
- **Mode 2 (Full Tab):** Mở tab mới với full width editor
- User có thể chọn trong settings

### 2. **Full Page Editor Layout**

```
┌──────────────────────────────────────────────────────────┐
│ Idea Organizer | 🏠 Home | 💡 Whiteboard | 📊 Insights   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  ┌─────────────────┐        ┌──────────────────────┐   │
│  │ 📝 Raw Ideas    │        │ 🧠 Organized Ideas   │   │
│  │ (Messy Input)   │        │ (AI Processed)       │   │
│  │                 │        │                      │   │
│  │ ─────────────   │        │ [Category] Topic 1   │   │
│  │ Just type your  │        │  • Idea A            │   │
│  │ ideas here...   │        │  • Idea B            │   │
│  │ It can be       │        │                      │   │
│  │ messy, AI will  │        │ [Category] Topic 2   │   │
│  │ organize!       │        │  • Idea C            │   │
│  │                 │        └──────────────────────┘   │
│  │ [Save] [AI Go!] │                                    │
│  └─────────────────┘                                    │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │ 🎨 Mindmap Preview                              │  │
│  │                                                  │  │
│  │        [Central Idea]                           │  │
│  │         /    |     \                            │  │
│  │    [Topic1] [Topic2] [Topic3]                   │  │
│  │      /  \      |        /  \                    │  │
│  │  [Idea] [Idea] [Idea] [Idea] [Idea]            │  │
│  │                                                  │  │
│  │ [View Fullscreen] [Export] [Copy]               │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│ ☁️ Syncing... | 📖 Obsidian Ready | ⚙️ Settings        │
└──────────────────────────────────────────────────────────┘
```

### 3. **Dark Mode**
- Auto-detect từ system preference
- Manual toggle trong settings
- CSS variables cho smooth transition

---

## 🔄 AI Processing Flow

### **Quy Trình Xử Lý Ý Tưởng**

```
User writes messy ideas
         ↓
    [Save to Local]
         ↓
   [Send to AI Worker]
         ↓
    ┌────────────────────────┐
    │ AI Processing (Claude) │
    └────────────────────────┘
         ↓
  ┌──────────────────────────────────┐
  │ 1. Parse & Understand           │
  │    - Identify themes            │
  │    - Extract key concepts       │
  │    - Detect relationships       │
  │                                 │
  │ 2. Organize                      │
  │    - Group similar ideas        │
  │    - Create categories          │
  │    - Add priority tags          │
  │                                 │
  │ 3. Enhance                       │
  │    - Expand each idea           │
  │    - Suggest connections        │
  │    - Generate follow-up ideas   │
  │    - Add actionable next steps   │
  │                                 │
  │ 4. Visualize                     │
  │    - Generate mindmap structure │
  │    - Create hierarchy           │
  │    - Set node relationships     │
  └──────────────────────────────────┘
         ↓
  [Save to Firestore]
         ↓
  ┌──────────────────────────────┐
  │ Render:                      │
  │ • Organized bullet points    │
  │ • Visual mindmap             │
  │ • Topic hierarchy            │
  └──────────────────────────────┘
         ↓
  [Sync to Obsidian (if enabled)]
```

### **AI Prompting Strategy**

```
System Prompt:
"You are an expert idea organizer and strategic thinker. 
Your task is to take messy, unorganized ideas and transform them into:
1. Clearly categorized and structured concepts
2. Enhanced and expanded ideas with actionable insights
3. Identified relationships and connections between ideas
4. Prioritized next steps

Format your response as JSON with this structure:
{
  'categories': [
    {
      'name': 'Category Name',
      'description': 'What this category represents',
      'ideas': [
        {
          'original': 'Original messy idea',
          'expanded': 'Enhanced version with more detail',
          'tags': ['tag1', 'tag2'],
          'relatedTo': ['idea_id_1', 'idea_id_2'],
          'nextSteps': ['Action 1', 'Action 2'],
          'priority': 'high|medium|low'
        }
      ]
    }
  ],
  'relationships': [
    {
      'from': 'idea_id_1',
      'to': 'idea_id_2',
      'connection': 'Description of how they relate'
    }
  ],
  'suggestedConnections': [
    {
      'idea1': 'Idea text',
      'idea2': 'Idea text',
      'reason': 'Why these should be connected'
    }
  ],
  'mindmapStructure': {
    'root': 'Central theme/title',
    'children': [nested tree structure]
  }
}
"

User Input:
[User's messy ideas]

Follow-up for Clarity:
"If concepts are unclear, ask user clarifying questions:
- 'Is idea X related to Y?'
- 'What's the primary goal for category Z?'
- 'Should we expand idea A in a specific direction?'"
```

---

## 💾 Data Structure & Storage

### 1. **Firestore Schema**

```
firestore/
├── users/{userId}/
│   ├── profile
│   │   ├── name: string
│   │   ├── email: string
│   │   ├── createdAt: timestamp
│   │   └── settings: object
│   │
│   └── whiteboards/{whiteboardId}/
│       ├── title: string
│       ├── description: string
│       ├── createdAt: timestamp
│       ├── updatedAt: timestamp
│       ├── rawIdeas: string (original messy text)
│       ├── status: 'draft' | 'processing' | 'completed'
│       │
│       ├── processedData: object
│       │   ├── categories: array
│       │   ├── ideas: array
│       │   ├── relationships: array
│       │   └── mindmapStructure: object
│       │
│       ├── mindmap: object
│       │   ├── nodes: array
│       │   ├── edges: array
│       │   ├── layout: 'hierarchical' | 'radial' | 'force-directed'
│       │   └── settings: object
│       │
│       ├── obsidianSync: object
│       │   ├── enabled: boolean
│       │   ├── lastSync: timestamp
│       │   ├── vaultPath: string
│       │   └── syncStatus: 'synced' | 'pending' | 'error'
│       │
│       ├── exports: array
│       │   ├── format: 'markdown' | 'json' | 'pdf'
│       │   ├── createdAt: timestamp
│       │   └── url: string (Firebase Storage link)
│       │
│       └── metadata: object
│           ├── tags: array
│           ├── isPublic: boolean
│           ├── collaborators: array
│           └── version: number
```

### 2. **IndexedDB Schema (Local Cache)**

```javascript
// Database: "IdeaOrganizerDB"
// Stores:

1. "whiteboards" (key: whiteboardId)
   - Entire whiteboard object + metadata
   - For offline access & quick loading

2. "ideas" (key: ideaId)
   - Individual ideas with full content
   - For quick search & filtering

3. "mindmaps" (key: whiteboardId)
   - Mindmap visualization data
   - For instant rendering without recomputation

4. "syncQueue" (key: syncId)
   - Pending sync operations
   - For offline sync when reconnected

5. "settings" (key: "userSettings")
   - User preferences & configuration
```

### 3. **Obsidian Vault Structure** (Local)

```
Obsidian Vault/
├── Idea Organizer/
│   ├── Whiteboards/
│   │   ├── Project-X-Ideas.md
│   │   ├── Product-Features.md
│   │   └── ...
│   │
│   ├── Templates/
│   │   ├── whiteboard-template.md
│   │   └── mindmap-template.md
│   │
│   ├── Generated/
│   │   ├── mindmaps/
│   │   │   ├── Project-X-mindmap.md
│   │   │   └── ...
│   │   │
│   │   └── exports/
│   │       └── Project-X-export-20240115.md
│   │
│   └── Settings.json
```

**Markdown Format untuk Obsidian:**

```markdown
---
type: whiteboard
id: whiteboard_uuid
title: Project X Ideas
createdAt: 2024-01-15T10:30:00Z
updatedAt: 2024-01-15T11:45:00Z
tags: [project, brainstorm, ideas]
---

# Project X Ideas

## Raw Ideas (Original Input)
Just type your messy ideas here...

## Organized Ideas

### 📌 Category: Feature Ideas
- **Idea A** - Expanded description
  - Priority: High
  - Related to: Idea B, Idea C
  - Next Steps:
    - Action 1
    - Action 2

### 📌 Category: Technical Improvements
- **Idea D** - Expanded description...

## Mindmap
[ASCII or SVG visualization]

## Relationships
- Idea A → Idea B (Connection reason)
- Idea C → Idea D (Connection reason)

## Metadata
- Total Ideas: 12
- Categories: 3
- Synced: 2024-01-15 11:45:00
```

---

## 🧠 Mindmap Visualization

### **Technology & Rendering**

**Library Options:**
1. **D3.js** - Power & flexibility (recommended)
2. **Cytoscape.js** - Graph visualization
3. **Vis.js** - Network visualization
4. **GoJS** - Professional but paid

**Recommended: D3.js + Custom SVG**

### **Mindmap Features**

```
Structure:
- Central node (main idea/title)
- Level 1: Categories/Themes
- Level 2: Ideas within categories
- Level 3: Sub-ideas, actions, related concepts

Interactive Features:
- Hover: Highlight connected nodes
- Click: Expand/collapse node
- Drag: Reposition nodes (optional)
- Double-click: Edit node text (with AI enhancement)
- Right-click: Context menu (copy, export, delete)
- Zoom & Pan: Navigate large mindmaps
- Export: PNG, SVG, PDF

Color Coding:
- Different colors per category
- Node size = idea importance/priority
- Connection line thickness = relationship strength
- Animated entrance = progressive reveal
```

### **Mindmap Rendering Code Structure**

```javascript
class MindmapRenderer {
  constructor(containerId, data) {
    this.container = document.getElementById(containerId);
    this.data = data;
    this.svg = null;
    this.simulation = null;
  }

  // Convert flat idea structure to hierarchical mindmap
  buildHierarchy() {
    // Category -> Ideas -> Sub-ideas
  }

  // Render with D3
  render() {
    // Create SVG
    // Add nodes with colors
    // Add links/edges
    // Add labels
    // Add interactions
  }

  // Handle interactions
  setupInteractions() {
    // Hover effects
    // Click handlers
    // Drag to reposition
    // Context menu
  }

  // Export functionality
  export(format) {
    // format: 'png' | 'svg' | 'pdf'
  }
}
```

---

## 🔗 Firebase Integration

### **Setup & Authentication**

```javascript
// firebase-config.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const auth = getAuth(app);
```

### **Key Functions**

```javascript
// Save whiteboard to Firebase
async function saveWhiteboard(userId, whiteboardId, data) {
  const docRef = doc(db, `users/${userId}/whiteboards/${whiteboardId}`);
  await setDoc(docRef, data, { merge: true });
}

// Fetch whiteboard
async function getWhiteboard(userId, whiteboardId) {
  const docRef = doc(db, `users/${userId}/whiteboards/${whiteboardId}`);
  const docSnap = await getDoc(docRef);
  return docSnap.data();
}

// Real-time listener
function watchWhiteboard(userId, whiteboardId, callback) {
  const docRef = doc(db, `users/${userId}/whiteboards/${whiteboardId}`);
  return onSnapshot(docRef, (doc) => {
    callback(doc.data());
  });
}

// List all whiteboards
async function listWhiteboards(userId) {
  const q = query(collection(db, `users/${userId}/whiteboards`),
    orderBy('updatedAt', 'desc'));
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));
}

// Delete whiteboard
async function deleteWhiteboard(userId, whiteboardId) {
  await deleteDoc(doc(db, `users/${userId}/whiteboards/${whiteboardId}`));
}
```

---

## 🔄 Obsidian Local Sync Integration

### **Architecture**

```
Chrome Extension
       ↓
[Obsidian HTTP Server]
(User runs locally on port 27123)
       ↓
Local Obsidian Vault
```

### **Setup Process**

1. **User installs Obsidian Vault Helper Plugin**
   - Simple community plugin that enables HTTP server
   - Listens on localhost:27123
   - Requires authentication token

2. **User configures in Extension Settings**
   - Input Obsidian vault path
   - Input API token
   - Test connection

3. **Sync Logic**
   - Create/update .md files in Obsidian vault
   - Sync happens after AI processing
   - User can manually trigger sync
   - Bi-directional: sync from Obsidian back to extension

### **Implementation**

```javascript
class ObsidianSyncManager {
  constructor(vaultPath, apiToken) {
    this.vaultPath = vaultPath;
    this.apiToken = apiToken;
    this.baseUrl = 'http://localhost:27123';
  }

  // Test connection
  async testConnection() {
    try {
      const response = await fetch(`${this.baseUrl}/api/vault`);
      return response.ok;
    } catch (error) {
      return false;
    }
  }

  // Create note in vault
  async createNote(fileName, content, folderPath = 'Idea Organizer') {
    const response = await fetch(
      `${this.baseUrl}/api/vault/create`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          path: `${folderPath}/${fileName}`,
          content: content
        })
      }
    );
    return response.json();
  }

  // Update existing note
  async updateNote(fileName, content, folderPath = 'Idea Organizer') {
    const response = await fetch(
      `${this.baseUrl}/api/vault/modify`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          path: `${folderPath}/${fileName}`,
          content: content
        })
      }
    );
    return response.json();
  }

  // Sync whiteboard to Obsidian
  async syncWhiteboard(whiteboard) {
    const fileName = `${whiteboard.title.replace(/\s+/g, '-')}.md`;
    const content = this.generateMarkdownContent(whiteboard);
    
    // Check if file exists
    const exists = await this.noteExists(fileName);
    
    if (exists) {
      return this.updateNote(fileName, content);
    } else {
      return this.createNote(fileName, content);
    }
  }

  // Generate Markdown for Obsidian
  generateMarkdownContent(whiteboard) {
    // Implementation from Data Structure section
  }
}
```

---

## 🔐 Security & Privacy

### **Firebase Security Rules**

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // User-specific whiteboards
    match /users/{userId}/whiteboards/{whiteboardId} {
      allow read, write: if request.auth.uid == userId;
      allow delete: if request.auth.uid == userId;
    }
    
    // User profile (read-only for other users)
    match /users/{userId}/profile {
      allow read: if request.auth.uid != null;
      allow write: if request.auth.uid == userId;
    }
  }
}
```

### **API Key Management**

- Store Firebase config in `manifest.json` (safe, only extension can access)
- Claude API key: Store in Chrome `chrome.storage.local` (encrypted by browser)
- Obsidian token: User input, stored in `chrome.storage.local`
- Never log sensitive data

### **Data Encryption**

```javascript
// Optional: Encrypt sensitive data before sending to Firebase
import CryptoJS from 'crypto-js';

function encryptData(data, password) {
  return CryptoJS.AES.encrypt(JSON.stringify(data), password).toString();
}

function decryptData(encrypted, password) {
  const bytes = CryptoJS.AES.decrypt(encrypted, password);
  return JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
}
```

---

## 🤖 AI APIs Integration

### **Option 1: Claude API (Recommended)**

```javascript
class ClaudeAIProcessor {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.endpoint = 'https://api.anthropic.com/v1/messages';
  }

  async processIdeas(rawIdeas) {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-3-opus-20240229',
        max_tokens: 4096,
        system: SYSTEM_PROMPT,
        messages: [{
          role: 'user',
          content: rawIdeas
        }]
      })
    });

    const data = await response.json();
    return JSON.parse(data.content[0].text);
  }

  async clarifyIdeas(idea, context) {
    // Ask follow-up questions
  }
}
```

### **Option 2: ChatGPT (Browser-based, Using User's Account)**

```javascript
class ChatGPTProcessor {
  constructor() {
    // Uses browser's native fetch to ChatGPT
    // Requires user to be logged in on ChatGPT
  }

  async processIdeas(rawIdeas) {
    // Send to ChatGPT via browser fetch
    // Can use unofficial API or iframe integration
  }
}
```

### **Recommended Approach:**
- **Primary:** Claude API (user provides API key)
- **Fallback:** ChatGPT Plus (if user has it, use browser-based)
- **Users input their own API keys** (no backend needed for secrets)

---

## 📁 Project Structure

```
idea-organizer-extension/
├── manifest.json
├── src/
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.js
│   │   ├── popup.css
│   │   └── components/
│   │       ├── RecentWorkspaces.js
│   │       └── SyncStatus.js
│   │
│   ├── editor/
│   │   ├── editor.html (for full page/sidebar)
│   │   ├── editor.js
│   │   ├── editor.css
│   │   └── components/
│   │       ├── RawIdeasCanvas.js
│   │       ├── OrganizedIdeasPanel.js
│   │       ├── MindmapViewer.js
│   │       ├── ProcessingIndicator.js
│   │       └── ExportPanel.js
│   │
│   ├── settings/
│   │   ├── settings.html
│   │   ├── settings.js
│   │   ├── settings.css
│   │   └── components/
│   │       ├── FirebaseConfig.js
│   │       ├── ObsidianSync.js
│   │       ├── APIKeyInput.js
│   │       └── ThemeSelector.js
│   │
│   ├── background/
│   │   ├── background.js (Service Worker)
│   │   ├── aiProcessor.js (Claude/ChatGPT)
│   │   ├── firebaseManager.js
│   │   ├── obsidianSync.js
│   │   └── syncManager.js
│   │
│   ├── utils/
│   │   ├── storage.js (IndexedDB & chrome.storage)
│   │   ├── firebase.js (Firestore utilities)
│   │   ├── markdown.js (Generate markdown)
│   │   ├── mindmapGenerator.js (Create mindmap structure)
│   │   ├── validator.js (Data validation)
│   │   ├── logger.js (Debug logging)
│   │   └── constants.js (Magic strings, configs)
│   │
│   ├── visualization/
│   │   ├── mindmapD3.js (D3.js mindmap renderer)
│   │   ├── mindmapCanvas.js (Canvas fallback)
│   │   └── styles/
│   │       └── mindmap.css
│   │
│   └── styles/
│       ├── common.css
│       ├── dark-mode.css
│       ├── light-mode.css
│       └── variables.css
│
├── assets/
│   ├── icon-16.png
│   ├── icon-48.png
│   ├── icon-128.png
│   └── logo.svg
│
├── lib/
│   ├── d3.min.js (or via CDN)
│   └── crypto-js.min.js (optional encryption)
│
└── README.md
```

---

## 🔐 Permissions Required

```json
{
  "permissions": [
    "storage",
    "alarms",
    "identity",
    "webRequest"
  ],
  "host_permissions": [
    "https://firebaseapp.com/*",
    "https://localhost:27123/*",
    "https://api.anthropic.com/*"
  ],
  "action": {
    "default_popup": "src/popup/popup.html",
    "default_title": "Idea Organizer"
  }
}
```

---

## 🔄 Workflow & User Journey

### **New User Setup**

```
1. Install extension
   ↓
2. Click icon → Popup opens
   ↓
3. Sign in with Google (Firebase Auth)
   ↓
4. First-time setup wizard:
   - Enter Claude API key (or use ChatGPT)
   - Optional: Configure Obsidian sync
   - Choose theme
   ↓
5. Create first whiteboard
   ↓
6. Start brainstorming!
```

### **Typical Usage Flow**

```
1. User writes messy ideas in canvas
   ↓
2. Click "🧠 Organize with AI" button
   ↓
3. Extension processes with Claude:
   - Parse ideas
   - Categorize
   - Expand
   - Create mindmap
   ↓
4. Results displayed:
   - Organized bullet points
   - Visual mindmap
   - Suggested connections
   ↓
5. User can:
   - Edit & refine
   - Ask follow-up questions
   - Export (Markdown, JSON, PDF)
   - Sync to Obsidian
   - Share (future feature)
```

### **Offline & Sync Behavior**

```
Online Mode:
- Auto-save to Firebase every 30 seconds
- Sync to Obsidian on demand or schedule
- Real-time collaboration (future)

Offline Mode:
- Save to IndexedDB locally
- Queue sync operations
- Display "Offline" indicator
- Auto-sync when reconnected
```

---

## 🧪 Testing Checklist

### **Unit Tests**

- [ ] AI prompt generation produces valid JSON
- [ ] Markdown generation from ideas
- [ ] Mindmap structure generation
- [ ] Firebase CRUD operations
- [ ] Obsidian sync file creation/updates
- [ ] IndexedDB storage/retrieval
- [ ] Data validation & sanitization

### **Integration Tests**

- [ ] End-to-end flow: input → AI → output
- [ ] Firebase sync bidirectional
- [ ] Obsidian sync creates correct file structure
- [ ] Offline → online sync queue processing
- [ ] Multiple whiteboards in same session

### **UI/UX Tests**

- [ ] Popup opens & displays correctly
- [ ] Editor canvas focuses on load
- [ ] AI processing shows progress indicator
- [ ] Mindmap renders without errors
- [ ] Dark mode toggle works
- [ ] Settings persist across sessions
- [ ] Responsive design (various browser widths)

### **Performance Tests**

- [ ] Processing 1000+ ideas should complete in <10s
- [ ] Mindmap renders 100+ nodes smoothly
- [ ] Firebase sync doesn't lag UI
- [ ] Memory usage stays under 100MB

### **Security Tests**

- [ ] API keys not logged to console
- [ ] Firebase security rules enforced
- [ ] Authentication required for all data access
- [ ] No sensitive data in IndexedDB (encrypt if needed)
- [ ] CORS properly configured

### **Cross-Platform Tests**

- [ ] Works on Chrome desktop
- [ ] Works on Edge desktop
- [ ] Works on Linux/Mac/Windows
- [ ] Works offline
- [ ] Works with various screen sizes

---

## 🚀 Implementation Roadmap

### **Phase 1 (MVP) - Weeks 1-2**
- [x] Basic UI (canvas + processing panel)
- [x] Firebase authentication & setup
- [x] Simple AI processing (Claude API)
- [x] Store whiteboards locally + cloud
- [x] Basic mindmap visualization
- [x] Dark mode

### **Phase 2 (Enhancement) - Weeks 3-4**
- [ ] Obsidian sync integration
- [ ] Improved AI processing (clarifying questions)
- [ ] Better mindmap UI (D3.js, interactions)
- [ ] Export to multiple formats (Markdown, JSON, PDF)
- [ ] Settings panel with all options
- [ ] Sync status indicator

### **Phase 3 (Polish) - Week 5**
- [ ] Performance optimization
- [ ] Comprehensive testing
- [ ] User documentation
- [ ] Error handling & recovery
- [ ] Analytics & telemetry (optional)
- [ ] Code cleanup & refactoring

### **Phase 4 (Future Enhancements)**
- [ ] Collaboration features (share with others)
- [ ] Advanced templates
- [ ] Browser history integration
- [ ] Mobile app version
- [ ] API for 3rd-party integrations
- [ ] Marketplace for shared whiteboards

---

## 📊 Success Metrics

- ✅ Users can input messy ideas and get organized output
- ✅ Mindmap visualization works smoothly
- ✅ Firebase sync is reliable
- ✅ Obsidian integration syncs correctly
- ✅ Processing time < 10 seconds for typical inputs
- ✅ Zero data loss in cloud sync
- ✅ Dark mode renders correctly
- ✅ Extension doesn't cause memory leaks
- ✅ API key management is secure
- ✅ User can export in multiple formats

---

## 🎯 Key Differentiators

1. **AI-Powered Organization** - Automatic categorization & enhancement
2. **Visual Mindmap** - Automatic visualization of ideas
3. **Cloud + Local** - Firebase + Obsidian integration
4. **No Backend Secrets** - Users provide their own API keys
5. **Offline-First** - Works without internet connection
6. **Privacy-Focused** - All data encrypted & user-controlled

---

## 📝 Notes & Considerations

1. **API Key Management:**
   - User inputs their own Claude API key
   - Stored securely in chrome.storage
   - Never transmitted to backend

2. **Obsidian Integration:**
   - Requires user to install Obsidian HTTP plugin
   - Runs locally on port 27123
   - Bi-directional sync possible

3. **Firebase:**
   - Free tier should be sufficient for MVP
   - Requires user to authenticate
   - Firestore provides good real-time capabilities

4. **AI Model Choice:**
   - Claude (via API) - More reliable, better for structured output
   - ChatGPT - Use if user has Plus subscription, browser-based

5. **Performance:**
   - IndexedDB for offline first approach
   - Paginate large mindmaps (show 50 nodes, lazy load)
   - Debounce auto-save (save every 30 seconds)

---

## 📚 Resources & Libraries

### **Core Libraries**
- `firebase`: Cloud infrastructure
- `d3`: Mindmap visualization
- `markdown-it`: Parse/generate markdown
- `crypto-js`: Optional encryption

### **CDN Resources**
- D3.js: `https://cdnjs.cloudflare.com/ajax/libs/d3/7.8.5/d3.min.js`
- Crypto-JS: `https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.1.1/crypto-js.min.js`

### **Documentation**
- [Firebase Web SDK](https://firebase.google.com/docs/web)
- [Chrome Extension V3](https://developer.chrome.com/docs/extensions/mv3/)
- [D3.js Documentation](https://d3js.org/)
- [Anthropic Claude API](https://docs.anthropic.com/)

---

## ✨ Vision Statement

**"Transform chaotic brainstorming into organized insights with AI-powered idea organization and visual mindmapping."**

This extension empowers thinkers, entrepreneurs, and learners to:
1. Capture ideas without worrying about structure
2. Automatically organize thoughts into meaningful categories
3. Discover connections and patterns
4. Expand ideas with AI suggestions
5. Visualize complex relationships
6. Integrate with their existing knowledge management tools

The result: Clearer thinking, faster decision-making, and better idea execution.
