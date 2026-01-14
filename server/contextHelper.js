// Helper function to extract context subject from conversation history
export function extractSubjectFromHistory(userMsg, conversationHistory) {
    // Detect pronouns and reference phrases
    const pronouns = /^(nó|đó|vậy|như thế|thế nào|có không|là gì|thế|ấy|chúng|những cái đó)/i;
    const referencePhrase = /(liên quan đến|về (câu hỏi|chủ đề|hành tinh|vấn đề) (lúc nãy|vừa rồi|trước đó|ở trên)|theo như|như tôi đã hỏi|hành tinh (mà|mà tôi) (vừa|đã) (hỏi|nói)|quay lại (chủ đề|vấn đề))/i;

    const containsPronoun = pronouns.test(userMsg.trim());
    const containsReference = referencePhrase.test(userMsg.toLowerCase());

    if ((!containsPronoun && !containsReference) || conversationHistory.length === 0) {
        return null;
    }

    // Extended list of celestial bodies and topics
    const subjects = [
        { vi: 'trái đất', en: 'earth', priority: 1 },
        { vi: 'sao hỏa', en: 'mars', priority: 1 },
        { vi: 'sao mộc', en: 'jupiter', priority: 1 },
        { vi: 'sao thổ', en: 'saturn', priority: 1 },
        { vi: 'sao kim', en: 'venus', priority: 1 },
        { vi: 'sao thủy', en: 'mercury', priority: 1 },
        { vi: 'sao thiên vương', en: 'uranus', priority: 1 },
        { vi: 'sao hải vương', en: 'neptune', priority: 1 },
        { vi: 'mặt trời', en: 'sun', priority: 2 },
        { vi: 'mặt trăng', en: 'moon', priority: 2 },
        { vi: 'dải ngân hà', en: 'milky way', priority: 3 },
        { vi: 'thiên hà andromeda', en: 'andromeda', priority: 3 },
        { vi: 'thiên hà', en: 'galaxy', priority: 4 },
        { vi: 'hố đen', en: 'black hole', priority: 4 },
        { vi: 'phạm tuân', en: 'pham tuan', priority: 5 },
        { vi: 'vinasat', en: 'vinasat', priority: 5 },
        { vi: 'iss', en: 'international space station', priority: 5 }
    ];

    // Search backward through history (last 3 user messages)
    let extractedSubject = null;
    let highestPriority = 999;

    for (let i = conversationHistory.length - 1; i >= 0; i--) {
        if (conversationHistory[i].role === 'user') {
            const msg = conversationHistory[i].content.toLowerCase();

            // Check for subjects (prioritize specific ones)
            for (const { vi, en, priority } of subjects) {
                if ((msg.includes(vi) || msg.includes(en)) && priority < highestPriority) {
                    extractedSubject = vi;
                    highestPriority = priority;
                }
            }

            // Only check last 3 user messages
            const userMsgCount = conversationHistory.filter((m, idx) => idx <= i && m.role === 'user').length;
            if (userMsgCount >= 3) break;
        }
    }

    return extractedSubject;
}

// Build context hint for prompt
export function buildContextHint(extractedSubject) {
    if (!extractedSubject) return '';

    return `

⚠️ **CẢNH BÁO NGỮ CẢNH - ĐỌC KỸ!**
Người dùng đang dùng đại từ hoặc tham chiếu ("nó", "vậy", "liên quan đến...").
Dựa vào LỊCH SỬ HỘI THOẠI, chủ đề đang được nói đến là: **${extractedSubject.toUpperCase()}**

👉 BẮT BUỘC: Trả lời về **${extractedSubject.toUpperCase()}**, KHÔNG trả lời về chủ đề khác!
👉 Bỏ qua các CONTEXT DỮ LIỆU không liên quan đến ${extractedSubject.toUpperCase()}.
👉 Nếu RAG context nói về chủ đề khác → IGNORE, chỉ dùng kiến thức về ${extractedSubject.toUpperCase()}.
`;
}
