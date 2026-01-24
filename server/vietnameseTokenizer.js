// Vietnamese Tokenizer Helper - Optimized version
// Improved tokenization for Vietnamese text with compound word recognition

export class VietnameseTokenizer {
    constructor() {
        // Common Vietnamese compound words (LONGER FIRST for better matching!)
        this.compoundWords = [
            'hệ mặt trời', 'sao thiên vương', 'sao hải vương',
            'vệ tinh tự nhiên', 'hành tinh lớn nhất', 'trung tâm vũ trụ',
            'dải ngân hà', 'vụ nổ lớn', 'hành tinh đỏ', 'hành tinh xanh',
            'mặt trời', 'mặt trăng', 'trái đất', 'sao hỏa', 'sao kim', 'sao thủy',
            'sao mộc', 'sao thổ', 'thiên hà', 'ngân hà', 'hố đen', 'lỗ đen',
            'sao chổi', 'sao băng', 'thiên thạch', 'vũ trụ', 'không gian',
            'hành tinh', 'vệ tinh', 'ngôi sao', 'ánh sáng', 'lực hấp dẫn',
            'quỹ đạo', 'chu kỳ', 'bề mặt', 'khí quyển', 'nhiệt độ',
            'nhật thực', 'nguyệt thực', 'big bang', 'phạm tuân', 'việt nam'
        ];

        // ✅ Pre-compile all regexes ONCE in constructor
        this.compoundRegexes = this.compoundWords.map(word => ({
            word,
            regex: new RegExp(`\\b${word}\\b`, 'gi'), // \b for word boundaries
            marker: word.replace(/\s+/g, '_')
        }));

        this.VIETNAMESE_CHARS = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
    }

    // Tokenize Vietnamese text with compound word recognition (Optimized)
    tokenize(text) {
        if (!text) return [];

        let processed = text.toLowerCase();
        const foundCompounds = [];

        // ✅ Use pre-compiled regexes (no regex creation in loop!)
        for (const { regex, marker, word } of this.compoundRegexes) {
            if (regex.test(processed)) {
                processed = processed.replace(regex, marker);
                foundCompounds.push(marker);
            }
            regex.lastIndex = 0; // Reset regex state for global flag
        }

        // Tokenize
        const pattern = new RegExp(`[^\\w\\s${this.VIETNAMESE_CHARS}_]`, 'g');
        const tokens = processed
            .replace(pattern, ' ')
            .split(/\s+/)
            .filter(term => term.length > 1);

        // Add original compound words for better matching
        foundCompounds.forEach(compound => {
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
