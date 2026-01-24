// server/templateGenerator.js - Smart Template Generator without LLM
import vnTokenizer from './vietnameseTokenizer.js';

export class TemplateGenerator {
    constructor() {
        // Response templates for common patterns
        this.templates = {
            planet_fact: {
                basic: (doc) => `**${doc.nameVi}** là ${doc.data.type} trong hệ Mặt Trời.\n\n` +
                    `📏 **Kích thước**: ${doc.data.diameter}\n` +
                    `🌡️ **Nhiệt độ**: ${doc.data.temperature}\n` +
                    `🌙 **Số mặt trăng**: ${doc.data.moons}\n` +
                    `📍 **Khoảng cách từ Mặt Trời**: ${doc.data.distance}\n\n` +
                    `${doc.data.description}`,

                comparison: (doc, history) => {
                    const previousPlanet = this.extractPreviousPlanet(history);
                    if (previousPlanet) {
                        return `So với ${previousPlanet}, **${doc.nameVi}** ${this.compareAttribute(doc, previousPlanet)}`;
                    }
                    return this.templates.planet_fact.basic(doc);
                }
            },

            concept: {
                basic: (doc) => `**${doc.name}**\n\n${doc.data.description}`,

                why_question: (doc) => `**${doc.name}**\n\n` +
                    `${doc.data.description}\n\n` +
                    `💡 *Điều này xảy ra vì*: ${this.extractCause(doc.data.description)}`,

                how_question: (doc) => `**${doc.name}**\n\n` +
                    `${doc.data.description}\n\n` +
                    `🔧 *Cơ chế hoạt động*: ${this.extractMechanism(doc.data.description)}`
            },

            vietnam_space: {
                basic: (doc) => `🇻🇳 **${doc.name}**\n\n${doc.data.description}`,

                who_question: (doc) => `🇻🇳 **${doc.name}** là ${this.extractRole(doc.data.description)}`,

                when_question: (doc) => {
                    const year = this.extractYear(doc.data.description);
                    return `🇻🇳 **${doc.name}**\n\n` +
                        `📅 Năm ${year}: ${doc.data.description}`;
                }
            },

            website_guide: {
                basic: (doc) => `📚 **${doc.name}**\n\n${doc.data.description}`,

                how_to: (doc) => {
                    const steps = doc.data.stepByStep || [];
                    let response = `📚 **Hướng dẫn: ${doc.name}**\n\n`;
                    steps.slice(0, 5).forEach((step, i) => {
                        response += `**Bước ${i + 1}**: ${step.action}\n`;
                        response += `➜ *Kết quả*: ${step.result}\n\n`;
                    });
                    return response + `✅ *Bạn đã sẵn sàng khám phá!*`;
                }
            }
        };
    }

    // Generate response based on intent and context
    generateResponse(query, contexts, history = [], intent = 'general') {
        if (contexts.length === 0) {
            return this.generateFallbackResponse(query);
        }

        const primaryDoc = contexts[0];
        const questionType = this.classifyQuestion(query);

        // Route to appropriate template
        if (primaryDoc.type === 'planet') {
            if (questionType === 'comparison' || this.hasReferenceInHistory(history)) {
                return this.templates.planet_fact.comparison(primaryDoc, history);
            }
            return this.templates.planet_fact.basic(primaryDoc);
        }

        if (primaryDoc.type === 'concept') {
            if (intent === 'vietnam_space') {
                if (questionType === 'who') return this.templates.vietnam_space.who_question(primaryDoc);
                if (questionType === 'when') return this.templates.vietnam_space.when_question(primaryDoc);
                return this.templates.vietnam_space.basic(primaryDoc);
            }

            if (questionType === 'why') return this.templates.concept.why_question(primaryDoc);
            if (questionType === 'how') return this.templates.concept.how_question(primaryDoc);
            return this.templates.concept.basic(primaryDoc);
        }

        if (primaryDoc.type === 'website_feature' || primaryDoc.type === 'website_guide') {
            if (questionType === 'how') return this.templates.website_guide.how_to(primaryDoc);
            return this.templates.website_guide.basic(primaryDoc);
        }

        // Default: simple summary
        return `**${primaryDoc.name}**\n\n${primaryDoc.data.description}`;
    }

    // Classify question type
    classifyQuestion(query) {
        const lowerQuery = query.toLowerCase();

        if (/^(tại sao|why|vì sao|lý do)/i.test(lowerQuery)) return 'why';
        if (/^(như thế nào|thế nào|how|cách nào)/i.test(lowerQuery)) return 'how';
        if (/^(ai là|who|người nào)/i.test(lowerQuery)) return 'who';
        if (/^(khi nào|when|năm nào)/i.test(lowerQuery)) return 'when';
        if (/(so sánh|khác nhau|giống nhau|hơn|thua)/i.test(lowerQuery)) return 'comparison';

        return 'what';
    }

    // Check if history contains pronoun references
    hasReferenceInHistory(history) {
        if (history.length === 0) return false;
        const lastUserMsg = history.filter(m => m.role === 'user').pop();
        return lastUserMsg && /(nó|đó|vậy|ấy|như thế)/i.test(lastUserMsg.content);
    }

    // Extract previous planet from history
    extractPreviousPlanet(history) {
        const planets = ['trái đất', 'sao hỏa', 'sao mộc', 'sao kim', 'sao thủy', 'sao thổ', 'sao thiên vương', 'sao hải vương'];

        for (let i = history.length - 1; i >= 0; i--) {
            const msg = history[i].content.toLowerCase();
            for (const planet of planets) {
                if (msg.includes(planet)) return planet;
            }
        }
        return null;
    }

    // Extract cause from description (simple heuristic)
    extractCause(text) {
        const sentences = text.split(/[.!?]+/);
        const causeSentence = sentences.find(s => /(do|vì|bởi vì|nhờ|là kết quả của)/i.test(s));
        return causeSentence ? causeSentence.trim() : sentences[1] || sentences[0];
    }

    // Extract mechanism/process
    extractMechanism(text) {
        const sentences = text.split(/[.!?]+/);
        const processSentence = sentences.find(s => /(khi|lúc|thì|sẽ|diễn ra|xảy ra|quá trình)/i.test(s));
        return processSentence ? processSentence.trim() : sentences.slice(1, 3).join('. ');
    }

    // Extract role/identity
    extractRole(text) {
        const match = text.match(/(là|làm|giữ chức|đảm nhiệm) ([^.]+)/i);
        return match ? match[2] : text.split('.')[0];
    }

    // Extract year from text
    extractYear(text) {
        const match = text.match(/\b(19|20)\d{2}\b/);
        return match ? match[0] : '?';
    }

    // Compare attributes between planets
    compareAttribute(doc1Name, doc2Name) {
        // Simplified comparison (in real implementation, fetch doc2 data)
        return `có đặc điểm khác biệt về kích thước, khối lượng và thành phần khí quyển.`;
    }

    // Fallback when no context
    generateFallbackResponse(query) {
        if (/^(xin chào|hi|hello|chào)/i.test(query.trim())) {
            return 'Xin chào! Mình là SolarBot. Hỏi mình về vũ trụ, hệ Mặt Trời hoặc tính năng website nhé! 🚀';
        }

        return 'Xin lỗi, mình không tìm thấy thông tin phù hợp trong cơ sở dữ liệu local. ' +
            'Hiện tại mình đang gặp sự cố kết nối API nên không thể tra cứu thêm. ' +
            'Bạn có thể thử hỏi về các hành tinh (Trái Đất, Sao Hỏa...), thiên thạch, hoặc Phạm Tuân. 🌌';
    }
}

export default new TemplateGenerator();
