# 🔧 Hướng Dẫn Fix Session Context cho Frontend

## ❌ Vấn Đề Hiện Tại

Chatbot KHÔNG nhớ ngữ cảnh vì **sessionId bị reset** giữa các request.

**Logs cho thấy:**
```
Request 1: Saved to history. New length: 2 ✅
Request 2: Session ID: session_XXX (KHÁC), History length: 0 ❌
```

→ **Mỗi request tạo session MỚI** → History bị mất!

---

## ✅ Giải Pháp: Fix Frontend Chat Component

### 📁 File cần sửa: `src/components/ChatBot.jsx` (hoặc tương tự)

```javascript
import { useState, useEffect } from 'react';

function ChatBot() {
  // ❌ ĐANG SAI - sessionId reset mỗi lần render
  // const [sessionId, setSessionId] = useState(null);

  // ✅ ĐÚNG - Load từ localStorage
  const [sessionId, setSessionId] = useState(() => {
    return localStorage.getItem('chatSessionId') || null;
  });

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');

  // Function gửi message
  const sendMessage = async () => {
    if (!input.trim()) return;

    // Thêm user message vào UI
    const userMsg = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);

    try {
      // ✅ GỬI sessionId trong request body
      const response = await fetch('http://localhost:3001/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: input,
          sessionId: sessionId  // ← QUAN TRỌNG: Gửi sessionId hiện tại
        })
      });

      const data = await response.json();

      // ✅ LƯU sessionId từ server (nếu mới hoặc khác)
      if (data.sessionId && data.sessionId !== sessionId) {
        setSessionId(data.sessionId);
        localStorage.setItem('chatSessionId', data.sessionId);
        console.log('[ChatBot] Session ID saved:', data.sessionId);
      }

      // Thêm bot reply vào UI
      const botMsg = { role: 'assistant', content: data.reply };
      setMessages(prev => [...prev, botMsg]);

    } catch (error) {
      console.error('[ChatBot] Error:', error);
    }

    setInput('');
  };

  // Optional: Clear session khi user click "New Chat"
  const clearSession = () => {
    localStorage.removeItem('chatSessionId');
    setSessionId(null);
    setMessages([]);
    console.log('[ChatBot] Session cleared');
  };

  return (
    <div className="chatbot">
      <div className="messages">
        {messages.map((msg, idx) => (
          <div key={idx} className={msg.role}>
            {msg.content}
          </div>
        ))}
      </div>
      
      <input
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyPress={e => e.key === 'Enter' && sendMessage()}
        placeholder="Hỏi về vũ trụ..."
      />
      
      <button onClick={sendMessage}>Send</button>
      <button onClick={clearSession}>New Chat</button>
    </div>
  );
}

export default ChatBot;
```

---

## 🔍 Kiểm Tra Đúng Chưa

### 1. **Mở DevTools Console, xem logs:**
```javascript
// Sau message 1
[ChatBot] Session ID saved: session_1768379059381_abc123

// Sau message 2 (phải GIỐNG nhau!)
[ChatBot] Session ID: session_1768379059381_abc123  ← ĐÚNG!
```

### 2. **Xem Network Tab:**
```
Request 1: { message: "Sao Hỏa có lửa không", sessionId: null }
Response 1: { reply: "...", sessionId: "session_XXX_abc" }

Request 2: { message: "Nó to bao nhiêu", sessionId: "session_XXX_abc" } ← PHẢI GIỐNG
Response 2: { reply: "Sao Hỏa có đường kính...", ... }
```

### 3. **Test ngữ cảnh:**
```
User: "Trái Đất có biển không?"
Bot: "Có! 71% bề mặt là đại dương..."

User: "Nó to bao nhiêu?"
Bot: "Trái Đất có đường kính 12,742 km" ← ✅ HIỂU "nó" = "Trái Đất"
```

---

## 📝 Checklist

- [ ] sessionId lưu trong `localStorage`
- [ ] `useState` load từ localStorage (không reset)
- [ ] Mỗi request gửi kèm `sessionId` hiện tại
- [ ] Sau response, lưu `sessionId` mới (nếu có)
- [ ] Test: 2 request liên tiếp có cùng sessionId
- [ ] Test: Bot hiểu đại từ "nó", "vậy", "đó"

---

## 🚀 Kết Quả Khi Fix Đúng

```
History Length: 0 → 2 → 4 → 6 → ...  ✅
SessionId: Giống nhau trong cùng cuộc chat  ✅
Bot hiểu ngữ cảnh: "nó" = chủ đề trước đó  ✅
```

Hãy fix theo hướng dẫn trên, sau đó test lại!
