import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

export default function ChatBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState([
    { role: "bot", text: "Xin chào! Mình là SolarBot với công nghệ RAG (Retrieval-Augmented Generation). Mình có thể trả lời câu hỏi về hệ Mặt Trời ngay cả khi không có kết nối API! Hỏi mình về các hành tinh, thiên thạch, sao chổi, hay bất cứ điều gì về vũ trụ nhé! 🚀" },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // ✅ Session Management - Load từ localStorage
  const [sessionId, setSessionId] = useState(() => {
    return localStorage.getItem('chatSessionId') || null;
  });

  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  // ✅ Function clear session (New Chat)
  const clearSession = () => {
    localStorage.removeItem('chatSessionId');
    setSessionId(null);
    setMessages([
      { role: "bot", text: "Cuộc trò chuyện mới đã được bắt đầu! Hỏi mình về vũ trụ nhé! 🚀" }
    ]);
    console.log('[ChatBot] Session cleared');
  };

  async function sendMessage() {
    if (!input.trim()) return;

    const userMsg = { role: "user", text: input };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    setLoading(true);

    try {
      // ✅ Gửi sessionId trong request body
      const resp = await fetch("http://localhost:3001/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: input,
          sessionId: sessionId  // ← QUAN TRỌNG: Gửi sessionId
        }),
      });

      const data = await resp.json();

      // ✅ Lưu sessionId từ server
      if (data.sessionId && data.sessionId !== sessionId) {
        setSessionId(data.sessionId);
        localStorage.setItem('chatSessionId', data.sessionId);
        console.log('[ChatBot] Session ID saved:', data.sessionId);
      }

      const botText = data?.reply || "Mình không có câu trả lời.";
      const sources = data?.sources || [];
      const method = data?.method || 'unknown';
      const contextsUsed = data?.contextsUsed || 0;

      setMessages((m) => [...m, {
        role: "bot",
        text: botText,
        sources,
        metadata: { method, contextsUsed }
      }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "bot", text: "Lỗi server hoặc API. Đảm bảo backend đang chạy trên port 3001." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Floating Chat Button */}
      {!isOpen && (
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          whileHover={{ scale: 1.1, rotate: 10 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setIsOpen(true)}
          style={{
            position: 'fixed',
            bottom: '30px',
            right: '30px',
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(79, 172, 254, 0.2)',
            border: '1px solid #4facfe',
            boxShadow: '0 8px 32px rgba(79, 172, 254, 0.4)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '32px',
            zIndex: 9998,
            backdropFilter: 'blur(5px)'
          }}
          title="Chat with SolarBot"
        >
          <img
            src="/icons/chatbot-icon.png"
            alt="SolarBot"
            style={{ width: '70%', height: '70%', objectFit: 'contain' }}
          />
        </motion.button>
      )}

      {/* Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={isExpanded ? { opacity: 0, scale: 0.9 } : { opacity: 0, y: 50, scale: 0.9 }}
            animate={isExpanded
              ? { opacity: 1, y: 0, scale: 1, width: '100vw', height: '100vh', borderRadius: 0, bottom: 0, right: 0 }
              : { opacity: 1, y: 0, scale: 1, width: '400px', height: '600px', borderRadius: '24px', bottom: '100px', right: '30px' }
            }
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            style={{
              position: 'fixed',
              background: isExpanded ? 'rgba(10, 14, 39, 0.95)' : 'rgba(10, 14, 39, 0.85)',
              backdropFilter: 'blur(25px)',
              border: isExpanded ? 'none' : '1px solid rgba(255, 255, 255, 0.1)',
              boxShadow: isExpanded ? 'none' : '0 20px 80px rgba(0, 0, 0, 0.6)',
              zIndex: 9999,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              transformOrigin: 'bottom right'
            }}
          >
            {/* Header */}
            <div style={{
              padding: '20px 24px',
              background: 'linear-gradient(90deg, rgba(102, 126, 234, 0.1) 0%, rgba(118, 75, 162, 0.1) 100%)',
              borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '24px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
                }}>
                  <img
                    src="/icons/chatbot-icon.png"
                    alt="SolarBot"
                    style={{ width: '70%', height: '70%', objectFit: 'contain' }}
                  />
                </div>
                <div>
                  <h3 style={{
                    margin: 0,
                    color: '#fff',
                    fontSize: '18px',
                    fontWeight: '700',
                    letterSpacing: '0.5px'
                  }}>
                    SolarBot
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                    <span style={{ width: '8px', height: '8px', background: '#00f2fe', borderRadius: '50%', display: 'inline-block' }}></span>
                    <span style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: '12px' }}>AI Assistant Online</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <motion.button
                  whileHover={{ scale: 1.1, background: 'rgba(255, 255, 255, 0.15)' }}
                  whileTap={{ scale: 0.9 }}
                  onClick={clearSession}
                  title="New Chat"
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: 'none',
                    borderRadius: '50%',
                    width: '40px',
                    height: '40px',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  🔄
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.1, background: 'rgba(255, 255, 255, 0.15)' }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setIsExpanded(!isExpanded)}
                  title={isExpanded ? "Collapse" : "Expand"}
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: 'none',
                    borderRadius: '50%',
                    width: '40px',
                    height: '40px',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {isExpanded ? '↙️' : '↗️'}
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.1, background: 'rgba(255, 0, 0, 0.2)' }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setIsOpen(false)}
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: 'none',
                    borderRadius: '50%',
                    width: '40px',
                    height: '40px',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  ✕
                </motion.button>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={listRef}
              style={{
                flex: 1,
                padding: '24px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '20px',
                scrollBehavior: 'smooth'
              }}
            >
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, delay: i * 0.05 }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: m.role === "user" ? "flex-end" : "flex-start",
                    maxWidth: isExpanded ? '70%' : '90%',
                    alignSelf: m.role === "user" ? "flex-end" : "flex-start"
                  }}
                >
                  <div
                    style={{
                      background: m.role === "user"
                        ? "linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
                        : "rgba(255, 255, 255, 0.1)",
                      backdropFilter: m.role === "bot" ? "blur(10px)" : "none",
                      padding: "16px 20px",
                      borderRadius: m.role === "user" ? "20px 20px 4px 20px" : "20px 20px 20px 4px",
                      boxShadow: "0 4px 15px rgba(0, 0, 0, 0.1)",
                      color: '#fff',
                      fontSize: '15px',
                      lineHeight: '1.6',
                      border: m.role === "bot" ? "1px solid rgba(255, 255, 255, 0.05)" : "none"
                    }}
                  >
                    {m.text}
                  </div>

                  {/* Metadata & Sources */}
                  {m.role === "bot" && (m.metadata || (m.sources && m.sources.length > 0)) && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.5 }}
                      style={{
                        marginTop: '8px',
                        marginLeft: '4px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px'
                      }}
                    >
                      {m.sources && m.sources.length > 0 && (
                        <div style={{ fontSize: '11px', color: 'rgba(255, 255, 255, 0.5)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span>📚 Sources:</span>
                          {m.sources.slice(0, 3).map((s, idx) => (
                            <span key={idx} style={{
                              background: 'rgba(255, 255, 255, 0.1)',
                              padding: '2px 6px',
                              borderRadius: '4px'
                            }}>
                              {s.source || s.name || 'Unknown'}
                            </span>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </motion.div>
              ))}

              {loading && (
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  style={{
                    alignSelf: 'flex-start',
                    background: 'rgba(255, 255, 255, 0.05)',
                    padding: '12px 20px',
                    borderRadius: '20px 20px 20px 4px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <motion.div
                      animate={{ y: [0, -5, 0] }}
                      transition={{ duration: 0.6, repeat: Infinity, delay: 0 }}
                      style={{ width: '6px', height: '6px', background: '#00f2fe', borderRadius: '50%' }}
                    />
                    <motion.div
                      animate={{ y: [0, -5, 0] }}
                      transition={{ duration: 0.6, repeat: Infinity, delay: 0.2 }}
                      style={{ width: '6px', height: '6px', background: '#00f2fe', borderRadius: '50%' }}
                    />
                    <motion.div
                      animate={{ y: [0, -5, 0] }}
                      transition={{ duration: 0.6, repeat: Infinity, delay: 0.4 }}
                      style={{ width: '6px', height: '6px', background: '#00f2fe', borderRadius: '50%' }}
                    />
                  </div>
                  <span style={{ color: 'rgba(255, 255, 255, 0.6)', fontSize: '13px' }}>Đang suy nghĩ...</span>
                </motion.div>
              )}
            </div>

            {/* Input Area */}
            <div style={{
              padding: '20px 24px',
              background: 'rgba(0, 0, 0, 0.3)',
              borderTop: '1px solid rgba(255, 255, 255, 0.1)',
              backdropFilter: 'blur(10px)'
            }}>
              <div style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                background: 'rgba(255, 255, 255, 0.08)',
                borderRadius: '16px',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                transition: 'all 0.3s ease'
              }}>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !loading && sendMessage()}
                  style={{
                    flex: 1,
                    padding: '16px 20px',
                    background: 'transparent',
                    border: 'none',
                    color: '#fff',
                    fontSize: '15px',
                    outline: 'none',
                    width: '100%'
                  }}
                  placeholder="Hỏi SolarBot về vũ trụ..."
                  disabled={loading}
                />
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={sendMessage}
                  disabled={loading || !input.trim()}
                  style={{
                    marginRight: '8px',
                    padding: '10px',
                    background: loading || !input.trim()
                      ? 'rgba(255, 255, 255, 0.1)'
                      : 'rgba(102, 126, 234, 0.5)',
                    border: loading || !input.trim() ? 'none' : '1px solid #667eea',
                    borderRadius: '12px',
                    color: '#fff',
                    cursor: loading || !input.trim() ? 'default' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '44px',
                    height: '44px',
                    transition: 'all 0.3s ease'
                  }}
                >
                  {loading ? (
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                      style={{ fontSize: '18px' }}
                    >
                      ⏳
                    </motion.div>
                  ) : (
                    <span style={{ fontSize: '20px', marginLeft: '2px' }}>➤</span>
                  )}
                </motion.button>
              </div>
              <div style={{ textAlign: 'center', marginTop: '10px', color: 'rgba(255, 255, 255, 0.3)', fontSize: '11px' }}>
                SolarBot có thể mắc lỗi. Hãy kiểm tra lại thông tin quan trọng.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
