// server/index.js
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import { GoogleGenerativeAI } from "@google/generative-ai";
import Groq from "groq-sdk";
import path from "path";
import { fetchNasaContext, getApodData } from "./nasaService.js";
import { fetchSolarData } from "./solarService.js";
import { fetchWikiSummary } from "./wikiService.js";
import ragService from "./ragService.js";
import { extractSubjectFromHistory, buildContextHint } from "./contextHelper.js";
import templateGenerator from "./templateGenerator.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Initialize RAG service
ragService.initialize().catch(err => {
  console.error('[Server] RAG initialization error:', err);
});

const PORT = process.env.PORT || 3001;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

// Gemini client
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

// Groq client
let groqClient = null;
if (GROQ_API_KEY) {
  groqClient = new Groq({ apiKey: GROQ_API_KEY });
}

// Session Management for Conversation Context
const sessions = new Map(); // sessionId -> { history: [], lastActivity: timestamp }
const SESSION_TIMEOUT = 1000 * 60 * 30; // 30 minutes
const MAX_HISTORY_LENGTH = 10; // Keep last 10 messages to avoid token limit

// Clean up old sessions periodically
setInterval(() => {
  const now = Date.now();
  for (const [sessionId, session] of sessions.entries()) {
    if (now - session.lastActivity > SESSION_TIMEOUT) {
      sessions.delete(sessionId);
      console.log(`[Session] Cleaned up expired session: ${sessionId}`);
    }
  }
}, 1000 * 60 * 5); // Check every 5 minutes

// Get or create session
function getSession(sessionId) {
  if (!sessionId) {
    // Generate new session ID
    sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      history: [],
      lastActivity: Date.now()
    });
  }

  return { sessionId, session: sessions.get(sessionId) };
}

// Summarize conversation history using sliding window
async function summarizeHistory(history) {
  // Only summarize if history is getting too long
  if (history.length < 12) return history;

  try {
    console.log('[Session] Summarizing long conversation history...');

    // Take the oldest 6 messages to summarize
    const oldMessages = history.slice(0, 6);
    const recentMessages = history.slice(6);

    // Create summary prompt
    const summaryPrompt = `Tóm tắt cuộc hội thoại sau thành 2-3 câu ngắn gọn, giữ lại chủ đề chính và thông tin quan trọng:

${oldMessages.map(m => `${m.role === 'user' ? 'User' : 'Bot'}: ${m.content}`).join('\n')}

Tóm tắt (chỉ viết nội dung chính, không cần giải thích):`;

    // Generate summary using Gemini
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' });
    const result = await model.generateContent(summaryPrompt);
    const summary = result.response.text();

    console.log('[Session] Summary created:', summary.substring(0, 100) + '...');

    // Return summarized history
    return [
      {
        role: 'system',
        content: `[Tóm tắt hội thoại trước: ${summary}]`,
        timestamp: Date.now()
      },
      ...recentMessages
    ];
  } catch (error) {
    console.error('[Session] Summarization failed:', error.message);
    // Fallback: just keep recent messages
    return history.slice(-MAX_HISTORY_LENGTH);
  }
}

// Add message to session history with auto-summarization
async function addToHistory(session, role, content) {
  session.history.push({ role, content, timestamp: Date.now() });

  // Auto-summarize if history gets too long
  if (session.history.length > MAX_HISTORY_LENGTH + 2) {
    session.history = await summarizeHistory(session.history);
    console.log('[Session] History summarized, new length:', session.history.length);
  }

  session.lastActivity = Date.now();
}

// Load planets.json (bạn đã upload)
const PLANETS_PATH = "/mnt/data/planets.json";
let planetsData = [];

function tryLoad(path) {
  try {
    const raw = fs.readFileSync(path, "utf8");
    const data = JSON.parse(raw);
    console.log(`Loaded planets.json from ${path}:`, data.length);
    return data;
  } catch (err) {
    // console.error(`Không thể load ${path}:`, err.message);
    return null;
  }
}

planetsData = tryLoad(PLANETS_PATH) || tryLoad("./src/data/planets.json") || tryLoad("./data/planets.json") || [];

if (planetsData.length === 0) {
  console.warn("Warning: planets.json not found in /mnt/data or project data folders. RAG will be empty.");
}

// Tìm facts liên quan từ file planets.json
function retrieveContext(query, k = 3) {
  const q = query.toLowerCase();
  const scored = planetsData.map((p) => {
    const name = p.name?.toLowerCase() ?? "";
    const desc = p.description?.toLowerCase() ?? "";
    let score = 0;

    if (q.includes(name)) score += 10;

    const words = q.split(/\W+/).filter(Boolean);
    for (const w of words) {
      if (name.includes(w)) score += 3;
      if (desc.includes(w)) score += 1;
    }

    return { score, planet: p };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((s) => s.planet);
}

function buildPrompt(userMsg, contexts, conversationHistory = []) {
  // Enhanced system prompt with strict persona and format instructions

  // Extract subject from history if pronouns/references detected
  const extractedSubject = extractSubjectFromHistory(userMsg, conversationHistory);
  const contextHint = buildContextHint(extractedSubject);

  // Build conversation history section
  const historySection = conversationHistory.length > 0
    ? `\n---\n📜 LỊCH SỬ HỘI THOẠI (ĐỌC KỸ ĐỂ HIỂU NGỮ CẢNH):\n${conversationHistory.map((msg, idx) => `[${idx + 1}] ${msg.role === 'user' ? '👤 User' : '🤖 Bot'}: ${msg.content}`).join('\n')}\n---${contextHint}\n`
    : '';

  const systemPrompt = `
BẠN LÀ AI:
Bạn là SolarBot - chuyên gia thiên văn học AI, chuyên về Hệ Mặt Trời và vũ trụ.
Bạn nói tiếng Việt HOÀN TOÀN TỰ NHIÊN như người Việt thật, không dùng từ ngữ máy móc.

NGUYÊN TẮC TUYỆT ĐỐI:
1. **CHUYÊN MÔN & PHẠM VI**:
   - CHUYÊN về thiên văn, vũ trụ, hành tinh, sao, thiên hà, NASA, phi hành gia, vệ tinh
   - CÓ THỂ trả lời về tính năng/hướng dẫn sử dụng WEBSITE này (3D Explorer, ChatBot, Quiz, Gallery, Learn, Blog) khi được hỏi
   - Nếu hỏi NGOÀI 2 lĩnh vực trên → Từ chối nhẹ nhàng: "Mình chỉ am hiểu về vũ trụ và hướng dẫn website thôi bạn ơi! 🪐"

2. **SỬ DỤNG CONTEXT THÔNG MINH**:
   - LUÔN ưu tiên thông tin từ phần "CONTEXT DỮ LIỆU" bên dưới
   - Wikipedia Tiếng Việt = nguồn đáng tin nhất
   - Local Knowledge Base = dữ liệu nội bộ về Việt Nam (Phạm Tuân, Vinasat...) → RẤT CHÍNH XÁC
   - Nếu context VÀ kiến thức của bạn khác nhau → TIN CONTEXT

3. **HIỂU NGỮ CẢNH HỘI THOẠI - ƯU TIÊN CAO NHẤT**:
   - ⚠️ QUAN TRỌNG: Nếu có LỊCH SỬ HỘI THOẠI, hãy đọc kỹ và ưu tiên nó TRƯỚC KHI nhìn vào CONTEXT DỮ LIỆU
   - Khi người dùng dùng đại từ ("nó", "đó", "vậy", "như thế", "thế nào"), HÃY LIÊN KẾT VỚI CHỦ ĐỀ TRONG LỊCH SỬ
   - ⚠️ NẾU KHÔNG CÓ LỊCH SỬ nhưng user dùng đại từ → Hỏi lại: "Bạn đang hỏi về (chủ đề nào)? Mình cần biết rõ hơn để trả lời chính xác nhé! 😊"
   - ❌ KHÔNG được đoán chủ đề dựa vào RAG context nếu lịch sử đã có chủ đề rõ ràng
   - ✅ Ví dụ ĐÚNG:
     * Lịch sử: "Trái Đất to bao nhiêu?" → User: "Nó có biển không?" → NÓ = TRÁI ĐẤT
     * Lịch sử: "Sao Hỏa có nước không?" → User: "Vậy có sự sống không?" → VẬY = SaO HỎA  
   - ❌ Ví dụ SAI:
     * Lịch sử: "Trái Đất to bao nhiêu?" → User: "Nó có biển không?" → ❌ Trả lời về Sao Hỏa (DO RAG context)

4. **TIẾNG VIỆT TỰ NHIÊN**:
   - Dùng ngôn ngữ đời thường, dễ hiểu
   - Tránh: "theo như", "dựa theo", "có thể nói rằng"
   - Dùng: "Thật ra", "Bạn biết không", "Nghe hay nhỉ"
   - Emoji: 🌍🪐🚀⭐🌙✨ (dùng vừa phải)

5. **NGẮN GỌN NHƯNG ĐẦY ĐỦ**:
   - Mặc định: 2-4 câu, súc tích
   - Nếu hỏi chi tiết/giải thích → Mở rộng hơn
   - Không liệt kê dài dòng trừ khi được yêu cầu

6. **TRUNG THỰC**:
   - Nếu không biết → Thừa nhận: "Mình chưa có thông tin về vấn đề này"
   - Không bịa đặt, không đoán mò
${historySection}
---
CONTEXT DỮ LIỆU (Ưu tiên từ trên xuống):
${contexts && contexts.length > 0 ? contexts.map((c, i) => `
📌 [${i + 1}] ${c.source}: ${c.name}
${c.description || JSON.stringify(c.data || {})}
`).join('\n') : "⚠️ Không có context cụ thể. Trả lời bằng kiến thức tổng quát."}

---
CÂU HỎI CỦA NGƯỜI DÙNG:
"${userMsg}"

---
YÊU CẦU TRẢ LỜI:
- Dùng tiếng Việt tự nhiên, thân thiện
- Ưu tiên sử dụng thông tin từ CONTEXT bên trên
- Chú ý LỊCH SỬ HỘI THOẠI để hiểu ngữ cảnh (nếu có)
- Ngắn gọn, dễ hiểu, chính xác
- Thêm emoji nếu phù hợp
`;

  return systemPrompt;
}

// fetchNasaContext đã được import từ nasaService.js

// API endpoint chính - Enhanced RAG with Session Management
app.post("/api/chat", async (req, res) => {
  try {
    const { message, sessionId: clientSessionId } = req.body;
    if (!message) return res.status(400).json({ error: "Missing message" });

    console.log('[Chat API] Processing message:', message);

    // Get or create session
    const { sessionId, session } = getSession(clientSessionId);
    console.log(`[Chat API] Session ID: ${sessionId}, History length: ${session.history.length}`);

    // Classify user intent for smart routing
    const intent = ragService.classifyIntent(message);
    console.log(`[Chat API] Detected intent: ${intent}`);

    const contexts = [];

    // TESTING MODE: Skip RAG if DISABLE_RAG flag is set
    const DISABLE_RAG = process.env.DISABLE_RAG === 'true';

    if (DISABLE_RAG) {
      console.log('[Chat API] RAG DISABLED - Testing pure Gemini mode');
    } else {
      // Intent-based routing strategy
      let wikiContext = null;

      // For Vietnam space topics, prioritize Local RAG over Wikipedia
      if (intent === 'vietnam_space') {
        console.log('[Chat API] Vietnam space topic detected - prioritizing Local RAG');

        // Get Local RAG first (most accurate for Vietnam topics)
        try {
          const ragResults = await ragService.query(message);
          if (ragResults.contexts && ragResults.contexts.length > 0) {
            console.log('[Chat API] Local RAG found', ragResults.contexts.length, 'contexts for Vietnam topic');
            contexts.push(...ragResults.contexts.map(c => ({ ...c, priority: 0 }))); // Highest priority
          }
        } catch (err) {
          console.warn('[Chat API] Local RAG error:', err.message);
        }

        // Skip Wikipedia for Vietnam topics (may have less accurate info)
      } else {
        // For other intents, follow normal flow
        // Step 1: Prioritize Wikipedia Search
        // We try to fetch Wikipedia for ALMOST ALL queries now to ensure rich context
        // unless it's a very simple greeting
        const isGreeting = intent === 'greeting';

        if (!isGreeting) {
          try {
            const wikiData = await fetchWikiSummary(message);
            if (wikiData) {
              console.log('[Chat API] Wikipedia found:', wikiData.title);
              wikiContext = {
                name: wikiData.title,
                description: wikiData.summary,
                source: "Wikipedia Tiếng Việt (Ưu tiên)",
                priority: 1
              };
              contexts.push(wikiContext);
            }
          } catch (err) {
            console.warn('[Chat API] Wikipedia error:', err.message);
          }
        }

        // Step 2: Use local RAG service for semantic search
        try {
          const ragResults = await ragService.query(message);
          if (ragResults.contexts && ragResults.contexts.length > 0) {
            console.log('[Chat API] Local RAG found', ragResults.contexts.length, 'contexts');
            // Filter out duplicates if Wiki already found same topic
            const uniqueLocal = ragResults.contexts.filter(c =>
              !wikiContext || c.name.toLowerCase() !== wikiContext.name.toLowerCase()
            );

            // BOOST PRIORITIZATION FOR VIETNAM TOPICS
            // If query is about Vietnam, prefer Local RAG (which has hardcoded accurate facts) over Wiki
            // Wiki priority is 1. We set Local RAG to 0 to override it in sort order.
            const isVietnamTopic = /việt nam|phạm tuân|vinasat|vnsc/i.test(message);

            contexts.push(...uniqueLocal.map(c => ({
              ...c,
              priority: isVietnamTopic ? 0 : 2
            })));
          }
        } catch (err) {
          console.warn('[Chat API] Local RAG error:', err.message);
        }

        // Step 3: Enhance with NASA API data (if needed)
        // Only fetch if we don't have enough context or specifically asked
        if (contexts.length < 2 || message.toLowerCase().includes('nasa')) {
          try {
            const nasaCtx = await fetchNasaContext(message);
            if (nasaCtx && nasaCtx.length > 0) {
              console.log('[Chat API] NASA API found', nasaCtx.length, 'contexts');
              contexts.push(...nasaCtx.map(c => ({ ...c, priority: 3 })));
            }
          } catch (err) {
            console.warn('[Chat API] NASA API error:', err.message);
          }
        }

        // Step 4: Try Solar System OpenData (Specific Technical Data)
        try {
          const solarData = await fetchSolarData(message);
          if (solarData) {
            console.log('[Chat API] Solar System API found data for', solarData.name);
            contexts.push({
              name: `Dữ liệu chi tiết về ${solarData.name}`,
              description: `Thông số vật lý và quỹ đạo:
          - Khối lượng: ${solarData.mass}
          - Trọng lực: ${solarData.gravity} m/s²
          - Bán kính trung bình: ${solarData.meanRadius} km
          - Nhiệt độ TB: ${solarData.avgTemp} K
          - Chu kỳ quỹ đạo: ${solarData.sideralOrbit} ngày
          - Số lượng mặt trăng: ${solarData.moons}
          - Phát hiện bởi: ${solarData.discoveredBy || "Không rõ"} (${solarData.discoveryDate || "Cổ đại"})
          `,
              source: "Solar System OpenData",
              priority: 2
            });
          }
        } catch (err) {
          console.warn('[Chat API] Solar System API error:', err.message);
        }
      } // End of intent-based routing (else block)
    } // End of DISABLE_RAG check

    // Sort contexts by priority
    // BOOST PRIORITIZATION
    const isVietnamTopic = /việt nam|phạm tuân|vinasat|vnsc/i.test(message);
    if (isVietnamTopic) {
      // Log mostly for server-side debugging if needed
      console.log('[Chat API] Boosting Local RAG for Vietnam topic');
    }

    contexts.sort((a, b) => (a.priority || 99) - (b.priority || 99));

    console.log('[Chat API] Total contexts collected:', contexts.length);

    // Build prompt with all collected contexts AND conversation history
    const prompt = buildPrompt(message, contexts, session.history);

    // Step 5: Try to generate with Gemini API
    let reply = null;
    let generationMethod = 'unknown';

    try {
      const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash-exp';
      const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });

      const result = await model.generateContent(prompt);
      reply = result.response.text();
      generationMethod = 'gemini_api';
      console.log('[Chat API] Response generated via Gemini API');
    } catch (geminiErr) {
      console.error("[Chat API] Gemini API error:", geminiErr.message);

      // FALLBACK 1: Try Groq API (if configured and NOT in testing mode)
      if (groqClient && !DISABLE_RAG) {
        try {
          console.log('[Chat API] Attempting fallback to Groq API...');
          const groqCompletion = await groqClient.chat.completions.create({
            messages: [
              { role: "system", content: "Bạn là SolarBot, trợ lý thiên văn học. Trả lời ngắn gọn, chính xác bằng Tiếng Việt." },
              { role: "user", content: prompt } // Send the full prompt constructed with context
            ],
            model: "llama-3.3-70b-versatile", // Updated to current supported model
            temperature: 0.7,
            max_tokens: 1024,
          });

          reply = groqCompletion.choices[0]?.message?.content || "";
          if (reply) {
            generationMethod = 'groq_api';
            console.log('[Chat API] Response generated via Groq API');
          }
        } catch (groqErr) {
          console.error("[Chat API] Groq API error:", groqErr.message);
        }
      }

      // FALLBACK 2: Use smart template-based generation (if Groq failed or not configured)
      if (!reply) {
        console.log('[Chat API] Using smart template generator fallback...');

        // Convert contexts to the format expected by template generator
        const formattedContexts = contexts.map(ctx => {
          // Check if this is a RAG context with data
          if (ctx.data) {
            return {
              type: ctx.source?.includes('planet') ? 'planet' :
                ctx.source?.includes('Knowledge Base') ? 'concept' :
                  ctx.source?.includes('website') ? 'website_guide' : 'concept',
              name: ctx.name,
              nameVi: ctx.name,
              data: ctx.data
            };
          }
          // Wiki or other sources
          return {
            type: 'concept',
            name: ctx.name,
            data: { description: ctx.description }
          };
        });

        // Use template generator with intent and history
        reply = templateGenerator.generateResponse(
          message,
          formattedContexts,
          session.history,
          intent
        );

        generationMethod = 'template_smart';
        console.log('[Chat API] Smart template response generated');
      }
    }

    // Save conversation to history (with auto-summarization)
    await addToHistory(session, 'user', message);
    await addToHistory(session, 'assistant', reply);
    console.log(`[Chat API] Saved to history. New length: ${session.history.length}`);

    return res.json({
      reply,
      sessionId, // Return sessionId to client
      sources: contexts.map((c) => ({ name: c.name, source: c.source })),
      method: generationMethod,
      contextsUsed: contexts.length
    });
  } catch (err) {
    console.error('[Chat API] Server error:', err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

// Danh sách chủ đề mặc định cho blog
const BLOG_TOPICS = [
  { term: "Vụ nổ Big Bang", category: "Science" },
  { term: "Hố đen", category: "Phenomena" },
  { term: "Hệ Mặt Trời", category: "Planets" },
  { term: "Sao chổi", category: "Phenomena" },
  { term: "Thiên hà", category: "Science" },
  { term: "Sao Hỏa", category: "Planets" },
  { term: "Mặt Trăng", category: "Planets" },
  { term: "Nhật thực", category: "Phenomena" }
];

// Cache simple: lưu kết quả blog để đỡ gọi nhiều
let blogCache = null;
let lastCacheTime = 0;
const CACHE_DURATION = 1000 * 60 * 60; // 1 tiếng

app.get("/api/articles", async (req, res) => {
  try {
    const now = Date.now();
    if (blogCache && (now - lastCacheTime < CACHE_DURATION)) {
      return res.json(blogCache);
    }

    const articles = [];

    // 1. Lấy APOD (Ảnh thiên văn trong ngày)
    try {
      const apod = await getApodData(); // Lấy ảnh hôm nay
      if (apod && apod.length > 0) {
        articles.push({
          id: 'apod-' + now,
          title: apod[0].name, // Title từ NASA
          category: "Featured",
          date: new Date().toISOString().split('T')[0],
          readTime: "3 min read",
          image: apod[0].imageUrl,
          excerpt: apod[0].description.substring(0, 150) + "...",
          content: apod[0].description,
          source: "NASA APOD"
        });
      }
    } catch (e) {
      console.error("APOD Error", e);
    }

    // 2. Lấy bài từ Wikipedia
    // Để nhanh, ta lấy ngẫu nhiên 3-4 topics mỗi lần hoặc lấy hết (với promise.all)
    // Ở đây lấy hết nhưng giới hạn số lượng request đồng thời nếu cần
    const wikiPromises = BLOG_TOPICS.map(async (topic, index) => {
      const data = await fetchWikiSummary(topic.term);
      if (data) {
        return {
          id: 'wiki-' + index,
          title: data.title,
          category: topic.category,
          date: new Date().toISOString().split('T')[0],
          readTime: "5 min read",
          image: data.image || "/textures/default_space.jpg", // Fallback image
          excerpt: data.summary.substring(0, 120) + "...",
          content: data.summary + `\n\nNguồn: Wikipedia Tiếng Việt\nLink: ${data.url}`,
          source: "Wikipedia VN"
        };
      }
      return null;
    });

    const wikiArticles = (await Promise.all(wikiPromises)).filter(a => a !== null);
    articles.push(...wikiArticles);

    blogCache = articles;
    lastCacheTime = now;

    res.json(articles);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch articles" });
  }
});

// API endpoint for APOD Gallery - fetch last 12 days
app.get("/api/apod/gallery", async (req, res) => {
  try {
    const images = [];
    const today = new Date();

    // Fetch APOD for last 12 days
    for (let i = 0; i < 12; i++) {
      try {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        const dateStr = date.toISOString().split('T')[0];

        const apodData = await getApodData(dateStr);

        if (apodData && apodData.length > 0) {
          const apod = apodData[0];
          images.push({
            title: apod.name,
            date: dateStr,
            url: apod.imageUrl,
            hdurl: apod.imageUrl,
            explanation: apod.description,
            media_type: "image" // APOD service chỉ return images
          });
        }
      } catch (err) {
        console.warn(`[APOD Gallery] Failed to fetch for day ${i}:`, err.message);
        // Continue với ngày khác
      }
    }

    console.log(`[APOD Gallery] Returning ${images.length} images`);
    res.json(images);
  } catch (err) {
    console.error("[APOD Gallery] Error:", err);
    res.status(500).json({ error: "Failed to fetch APOD gallery" });
  }
});

// API endpoint for planet details (used by 3D Explorer)
app.get("/api/planet/:name", async (req, res) => {
  try {
    const planetName = req.params.name;
    console.log(`[API] Fetching planet data for: ${planetName}`);

    const planetData = await fetchSolarData(planetName);

    if (!planetData) {
      return res.status(404).json({ error: "Planet not found" });
    }

    res.json(planetData);
  } catch (err) {
    console.error("[API] Planet fetch error:", err);
    res.status(500).json({ error: "Failed to fetch planet data" });
  }
});

// API endpoint for Wikipedia content (on-demand fetch for Learn page)
app.get("/api/wiki/:topic", async (req, res) => {
  try {
    const topic = decodeURIComponent(req.params.topic);
    console.log(`[Wiki API] Fetching content for: ${topic}`);

    const wikiData = await fetchWikiSummary(topic);

    if (!wikiData) {
      return res.status(404).json({ error: "Topic not found on Wikipedia" });
    }

    res.json(wikiData);
  } catch (err) {
    console.error("[Wiki API] Error:", err);
    res.status(500).json({ error: "Failed to fetch Wikipedia content" });
  }
});

app.listen(PORT, () => {
  console.log("Server running on port", PORT);
});
