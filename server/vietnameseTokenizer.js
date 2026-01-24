// Vietnamese Tokenizer Helper
// Improved tokenization for Vietnamese text with compound word recognition

export class VietnameseTokenizer {
    constructor() {
        // Common Vietnamese compound words (bi-grams and tri-grams)
        this.compoundWords = [
            'mặt trời', 'mặt trăng', 'trái đất', 'sao hỏa', 'sao kim', 'sao thủy',
            'sao mộc', 'sao thổ', 'sao thiên vương', 'sao hải vương',
            'hệ mặt trời', 'thiên hà', 'ngân hà', 'dải ngân hà', 'hố đen', 'lỗ đen',
            'sao chổi', 'sao băng', 'thiên thạch', 'vũ trụ', 'không gian',
            'hành tinh', 'vệ tinh', 'ngôi sao', 'ánh sáng', 'lực hấp dẫn',
            'quỹ đạo', 'chu kỳ', 'bề mặt', 'khí quyển', 'nhiệt độ',
            'nhật thực', 'nguyệt thực', 'big bang', 'vụ nổ lớn',
            'phạm tuân', 'việt nam', 'trung tâm vũ trụ', 'hành tinh đỏ',
            'hành tinh xanh', 'hành tinh lớn nhất', 'vệ tinh tự nhiên'
        ];

        this.VIETNAMESE_CHARS = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
    }

    // Tokenize Vietnamese text with compound word recognition
    tokenize(text) {
        if (!text) return [];

        let processed = text.toLowerCase();
        const compounds = [];

        // First pass: identify and mark compound words
        this.compoundWords.forEach(compound => {
            const regex = new RegExp(compound, 'gi');
            if (regex.test(processed)) {
                const marker = compound.replace(/\s+/g, '_');
                processed = processed.replace(regex, marker);
                compounds.push(marker);
            }
        });

        // Second pass: tokenize
        const pattern = new RegExp(`[^\\w\\s${this.VIETNAMESE_CHARS}_]`, 'g');
        const tokens = processed
            .replace(pattern, ' ')
            .split(/\s+/)
            .filter(term => term.length > 1);

        // Also add original compound words for matching
        compounds.forEach(compound => {
            tokens.push(compound.replace(/_/g, ' '));
        });

        return [...new Set(tokens)]; // Deduplicate
    }

    // Segment text into meaningful phrases (simple implementation)
    segment(text) {
        const tokens = this.tokenize(text);
        return tokens.join(' ');
    }
}

export default new VietnameseTokenizer();
