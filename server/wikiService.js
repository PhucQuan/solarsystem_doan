
// Using native fetch (Node 18+)

// Target Vietnamese Wikipedia
const WIKI_API_URL = "https://vi.wikipedia.org/w/api.php";

const wikiCache = new Map();
const CACHE_TTL = 1000 * 60 * 60 * 24; // 24 hours

// Astronomical keywords to filter irrelevant results (e.g. movies, songs)
const ASTRONOMY_KEYWORDS = [
    'thiên văn', 'vũ trụ', 'hành tinh', 'ngôi sao', 'sao hỏa', 'sao thủy', 'sao kim',
    'sao mộc', 'sao thổ', 'mặt trời', 'mặt trăng', 'vệ tinh', 'thiên hà', 'ngân hà',
    'hố đen', 'lỗ đen', 'quỹ đạo', 'khí quyển', 'nasa', 'không gian', 'hệ mặt trời',
    'thủy triều', 'nhật thực', 'nguyệt thực', 'tiểu hành tinh', 'thiên thạch', 'sao chổi',
    'big bang', 'năm ánh sáng', 'vật lý thiên văn', 'thiên thể', 'kính thiên văn',
    'trái đất', 'thủy tinh', 'kim tinh', 'hỏa tinh', 'mộc tinh', 'thổ tinh',
    'thiên vương', 'hải vương', 'diêm vương', 'phạm tuân', 'vệ tinh việt nam',
    'phi hành gia', 'tàu vũ trụ', 'trạm không gian'
];

// Keywords to EXCLUDE (music, movies, military, history, etc.)
const EXCLUDE_KEYWORDS = [
    'album', 'bài hát', 'ca sĩ', 'nhạc sĩ', 'phim', 'điện ảnh', 'mv', 'music',
    'single', 'video', 'tập', 'chương trình', 'show', 'tiểu thuyết', 'truyện',
    'sách', 'tác giả', 'văn học', 'chiến tranh', 'quân sự', 'lịch sử', 'chính trị',
    'cách mạng', 'kháng chiến', 'đảng', 'chính phủ'
];

// Clean query to get better search results
function cleanQuery(query) {
    let cleaned = query.toLowerCase();

    // Remove question words/phrases
    const removePatterns = [
        /là gì/g, /như thế nào/g, /bao nhiêu/g, /tại sao/g, /khi nào/g,
        /ai là/g, /cái gì/g, /ở đâu/g, /có phải/g,
        /kích thước/g, /to/g, /bé/g, /lớn/g, /nhỏ/g, /nặng/g, /nhẹ/g,
        /bao xa/g, /khoảng cách/g, /đường kính/g, /bán kính/g, /nhiệt độ/g
    ];

    removePatterns.forEach(pattern => {
        cleaned = cleaned.replace(pattern, '');
    });

    return cleaned.trim();
}

function isRelevant(title, snippet) {
    const text = (title + ' ' + snippet).toLowerCase();

    // 1. Check exclusion first
    if (EXCLUDE_KEYWORDS.some(kw => text.includes(kw))) {
        return false;
    }

    // 2. Check inclusion
    return ASTRONOMY_KEYWORDS.some(kw => text.includes(kw));
}

export async function fetchWikiSummary(topic) {
    // Strategy: Try searching with the FULL topic first (better for specific questions like "Người Việt Nam đầu tiên...")
    // If that fails, try the CLEANED topic (better for general questions like "Mặt trời to bao nhiêu")

    const searchQueries = [topic];
    const cleaned = cleanQuery(topic);
    if (cleaned !== topic.toLowerCase() && cleaned.length > 0) {
        searchQueries.push(cleaned);
    }

    // Deduplicate
    const uniqueQueries = [...new Set(searchQueries)];

    for (const currentTopic of uniqueQueries) {
        // Check cache first
        const normalizedTopic = currentTopic.toLowerCase().trim();
        if (wikiCache.has(normalizedTopic)) {
            const cached = wikiCache.get(normalizedTopic);
            if (Date.now() - cached.timestamp < CACHE_TTL) {
                console.log(`[WikiService] Cache hit for: ${normalizedTopic}`);
                return cached.data;
            } else {
                wikiCache.delete(normalizedTopic);
            }
        }

        try {
            console.log(`[WikiService] Searching for topic: ${currentTopic}`);

            // 1. Search for the page title first
            const searchParams = new URLSearchParams({
                action: "query",
                list: "search",
                srsearch: currentTopic,
                format: "json",
                utf8: "1",
                srlimit: "3"
            });

            const searchRes = await fetch(`${WIKI_API_URL}?${searchParams.toString()}`);
            const searchData = await searchRes.json();

            if (!searchData.query || !searchData.query.search || searchData.query.search.length === 0) {
                console.log(`[WikiService] No Wikipedia results for: ${currentTopic}`);
                continue; // Try next query method
            }

            // Filter results for relevance
            let bestMatch = null;
            for (const result of searchData.query.search) {
                if (isRelevant(result.title, result.snippet)) {
                    bestMatch = result;
                    break;
                }
            }

            if (!bestMatch) {
                console.log(`[WikiService] Found results but none were relevant (Movie/Song?): ${currentTopic}`);
                continue; // Try next query method
            }

            const bestMatchTitle = bestMatch.title;
            console.log(`[WikiService] Best match title: ${bestMatchTitle}`);

            // 2. Fetch the summary
            const summaryParams = new URLSearchParams({
                action: "query",
                prop: "extracts|pageimages",
                exintro: "1",
                explaintext: "1",
                pithumbsize: "500",
                titles: bestMatchTitle,
                format: "json",
                utf8: "1",
                redirects: "1"
            });

            const summaryRes = await fetch(`${WIKI_API_URL}?${summaryParams.toString()}`);
            const summaryData = await summaryRes.json();

            const pages = summaryData.query.pages;
            const pageId = Object.keys(pages)[0];

            if (pageId === "-1") {
                continue;
            }

            const page = pages[pageId];

            const result = {
                title: page.title,
                summary: page.extract,
                image: page.thumbnail ? page.thumbnail.source : null,
                url: `https://vi.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
                source: "Wikipedia (Tiếng Việt)"
            };

            // Save to cache
            wikiCache.set(normalizedTopic, {
                data: result,
                timestamp: Date.now()
            });

            return result; // Found it!

        } catch (error) {
            console.error(`[WikiService] Error searching ${currentTopic}:`, error.message);
        }
    }

    return null; // Nothing found after all tries
}
