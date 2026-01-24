// RAG Service - Enhanced Retrieval-Augmented Generation
// This service provides local RAG capabilities without relying solely on API calls

import fs from 'fs';
import path from 'path';
import { pipeline } from '@xenova/transformers';
import vnTokenizer from './vietnameseTokenizer.js';
import NodeCache from 'node-cache';

class RAGService {
  constructor() {
    this.documents = [];
    this.embeddings = null; // Will store semantic embeddings instead of TF-IDF vectors
    this.vocabulary = new Map();
    this.idfScores = new Map();
    this.initialized = false;

    // New: Embedding model configuration
    this.embeddingModel = null;
    this.embeddingCache = new Map(); // Cache embeddings to avoid recomputation
    this.useSemanticEmbeddings = true; // Toggle between semantic embeddings and TF-IDF

    // Reranker configuration
    this.rerankerModel = null;
    this.useReranker = true; // Toggle reranking for improved accuracy

    // Query cache for performance (1 hour TTL) - Improved configuration
    this.queryCache = new NodeCache({
      stdTTL: 3600,           // Cache for 1 hour
      checkperiod: 600,       // Check for expired keys every 10 minutes
      useClones: true,        // ✅ Clone data to prevent mutations affecting cache
      maxKeys: 1000,          // ✅ Limit to 1000 cached queries (prevent memory leak)
      deleteOnExpire: true    // ✅ Auto-delete expired entries
    });

    // Configuration constants for RAG behavior
    // SIMILARITY_THRESHOLD: Minimum cosine similarity score (0-1) for a document to be considered relevant
    // Lower values = more permissive (more results), Higher values = more strict (fewer, more relevant results)
    // 0.01 is deliberately low to ensure we don't miss relevant documents, especially with TF-IDF which can have low scores
    // For production, consider tuning this value based on your specific use case (typically 0.1-0.3 for stricter matching)
    this.SIMILARITY_THRESHOLD = 0.01;

    // DEFAULT_TOP_K: Default number of most relevant documents to retrieve
    // Can be overridden per query for flexibility
    this.DEFAULT_TOP_K = 5;

    // Vietnamese character regex for tokenization - includes all diacritics
    this.VIETNAMESE_CHARS = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';

    // Synonyms map for better matching
    this.SYNONYMS = {
      'mặt trời': ['thái dương', 'nhật', 'sun'],
      'mặt trăng': ['nguyệt', 'thái âm', 'chị hằng', 'moon', 'vệ tinh'],
      'sao thủy': ['thủy tinh', 'mercury'],
      'sao kim': ['kim tinh', 'sao hôm', 'sao mai', 'venus'],
      'trái đất': ['địa cầu', 'hành tinh xanh', 'earth'],
      'sao hỏa': ['hỏa tinh', 'mars'],
      'sao mộc': ['mộc tinh', 'jupiter'],
      'sao thổ': ['thổ tinh', 'saturn'],
      'sao thiên vương': ['thiên vương tinh', 'uranus'],
      'sao hải vương': ['hải vương tinh', 'neptune'],
      'thiên hà': ['ngân hà', 'dải ngân hà', 'galaxy', 'milky way'],
      'vũ trụ': ['không gian', 'universe', 'space', 'cosmos'],
      'hố đen': ['lỗ đen', 'black hole'],
      'ngôi sao': ['sao', 'tinh tú', 'star'],

      // Adjectives & Attributes (Important for semantic matching)
      'to': ['kích thước', 'bán kính', 'đường kính', 'độ lớn', 'size', 'radius', 'diameter'],
      'lớn': ['kích thước', 'bán kính', 'đường kính', 'khổng lồ', 'big', 'huge'],
      'nặng': ['khối lượng', 'trọng lượng', 'mass', 'weight', 'cân nặng'],
      'nhẹ': ['khối lượng', 'nhỏ', 'light'],
      'nóng': ['nhiệt độ', 'độ nóng', 'temperature', 'hot'],
      'lạnh': ['nhiệt độ', 'độ lạnh', 'cold'],
      'xa': ['khoảng cách', 'cự ly', 'distance', 'far'],
      'xoay': ['chu kỳ', 'quỹ đạo', 'quay', 'orbit', 'rotation'],
      'thành phần': ['cấu tạo', 'chất', 'khí', 'composition'],

      // Vietnam Space Program (Critical for matching Vietnam-related queries)
      'việt nam': ['vn', 'vnsc', 'phạm tuân', 'vinasat'],
      'người việt nam': ['phạm tuân', 'phi công việt nam', 'phi hành gia việt nam'],
      'bay vũ trụ': ['phi hành gia', 'không gian', 'interkosmos', 'soyuz'],
      'bay lên': ['bay vào', 'lên không gian', 'vào vũ trụ'],
      'phạm tuân': ['phi công', 'anh hùng', 'interkosmos', 'người việt nam đầu tiên'],
      'vinasat': ['vệ tinh việt nam', 'vnsc', 'vietnam satellite']
    };

    // Pre-cached responses for common queries (instant response)
    this.commonQueries = new Map([
      // Planets - Basic Info
      ['trái đất to bao nhiêu', {
        reply: '🌍 **Trái Đất** có đường kính khoảng **12,742 km**. Khối lượng là **5.97 × 10²⁴ kg**. Đây là hành tinh lớn thứ 5 trong Hệ Mặt Trời!',
        sources: [{ name: 'Trái Đất', source: 'Pre-cached Data' }]
      }],
      ['sao hỏa có sự sống không', {
        reply: '🔴 **Sao Hỏa** chưa phát hiện sự sống. Nhưng có **nước đá** dưới bề mặt và khí quyển loãng. NASA đang tìm kiếm dấu hiệu vi khuẩn cổ đại qua các tàu thám hiểm Curiosity và Perseverance.',
        sources: [{ name: 'Sao Hỏa', source: 'Pre-cached Data' }]
      }],
      ['sao mộc to nhất à', {
        reply: '🪐 **Đúng rồi!** Sao Mộc là hành tinh lớn nhất Hệ Mặt Trời với đường kính **142,984 km** - lớn gấp **11 lần** Trái Đất. Khối lượng gấp **318 lần** Trái Đất!',
        sources: [{ name: 'Sao Mộc', source: 'Pre-cached Data' }]
      }],
      ['sao thổ có vành đai à', {
        reply: '💍 **Sao Thổ** nổi tiếng với hệ thống **vành đai tuyệt đẹp** làm từ băng và đá. Có hàng nghìn vành đai nhỏ, rộng hơn 282,000 km nhưng chỉ dày vài trăm mét!',
        sources: [{ name: 'Sao Thổ', source: 'Pre-cached Data' }]
      }],
      ['sao kim nóng nhất à', {
        reply: '🔥 **Sao Kim** là hành tinh **nóng nhất** Hệ Mặt Trời với nhiệt độ bề mặt **462°C** - nóng hơn cả Sao Thủy dù xa Mặt Trời hơn! Nguyên nhân là hiệu ứng nhà kính cực mạnh.',
        sources: [{ name: 'Sao Kim', source: 'Pre-cached Data' }]
      }],

      // Solar System
      ['hệ mặt trời có bao nhiêu hành tinh', {
        reply: '☀️ **Hệ Mặt Trời** có **8 hành tinh**: Sao Thủy, Sao Kim, Trái Đất, Sao Hỏa, Sao Mộc, Sao Thổ, Sao Thiên Vương, Sao Hải Vương. (Sao Diêm Vương bị loại khỏi danh sách năm 2006)',
        sources: [{ name: 'Hệ Mặt Trời', source: 'Pre-cached Data' }]
      }],
      ['mặt trời to bao nhiêu', {
        reply: '☀️ **Mặt Trời** có đường kính **1,392,000 km** - lớn gấp **109 lần** Trái Đất! Khối lượng chiếm **99.86%** toàn bộ Hệ Mặt Trời. Nhiệt độ lõi đạt **15 triệu°C**!',
        sources: [{ name: 'Mặt Trời', source: 'Pre-cached Data' }]
      }],
      ['mặt trăng có khí quyển không', {
        reply: '🌙 **Mặt Trăng** hầu như **không có khí quyển**. Chỉ có lớp khí rất loãng gọi là "exosphere". Vì thế nhiệt độ dao động từ **-173°C** (đêm) đến **127°C** (ngày).',
        sources: [{ name: 'Mặt Trăng', source: 'Pre-cached Data' }]
      }],

      // Phenomena
      ['nhật thực là gì', {
        reply: '🌑 **Nhật thực** xảy ra khi **Mặt Trăng** đi vào giữa Trái Đất và Mặt Trời, che khuất Mặt Trời. Có 3 loại: toàn phần, một phần, và vành khuyên.',
        sources: [{ name: 'Nhật thực', source: 'Pre-cached Data' }]
      }],
      ['nguyệt thực là gì', {
        reply: '🌕➡️🌑 **Nguyệt thực** xảy ra khi **Trái Đất** đi vào giữa Mặt Trời và Mặt Trăng, bóng Trái Đất che Mặt Trăng. Mặt Trăng có thể chuyển màu đỏ (Blood Moon).',
        sources: [{ name: 'Nguyệt thực', source: 'Pre-cached Data' }]
      }],
      ['hố đen là gì', {
        reply: '⚫ **Hố đen** là vùng không gian có lực hấp dẫn cực mạnh, không gì thoát ra được - kể cả ánh sáng! Hình thành khi ngôi sao khổng lồ sụp đổ.',
        sources: [{ name: 'Hố đen', source: 'Pre-cached Data' }]
      }],
      ['big bang là gì', {
        reply: '💥 **Big Bang** (Vụ Nổ Lớn) là sự kiện hình thành vũ trụ cách đây khoảng **13.8 tỷ năm**. Vũ trụ bắt đầu từ một điểm cực nhỏ, nóng và giãn nở đến ngày nay.',
        sources: [{ name: 'Big Bang', source: 'Pre-cached Data' }]
      }],

      // Vietnam Space
      ['phạm tuân là ai', {
        reply: '🇻🇳 **Phạm Tuân** (sinh 1947) là phi hành gia **Việt Nam đầu tiên** bay vào vũ trụ năm **1980** trong chương trình Interkosmos của Liên Xô, trên tàu Soyuz 37.',
        sources: [{ name: 'Phạm Tuân', source: 'Pre-cached Data' }]
      }],
      ['việt nam có vệ tinh không', {
        reply: '🇻🇳 **Có!** Việt Nam có **Vinasat-1** (2008), **Vinasat-2** (2012), và các vệ tinh nhỏ như **NanoDragon**, **MicroDragon**. VNSC đang phát triển công nghệ vệ tinh.',
        sources: [{ name: 'Vệ tinh Việt Nam', source: 'Pre-cached Data' }]
      }],

      // Comparisons
      ['hành tinh nào lớn nhất', {
        reply: '👑 **Sao Mộc** là hành tinh lớn nhất với đường kính 142,984 km - lớn hơn tất cả các hành tinh khác cộng lại!',
        sources: [{ name: 'So sánh hành tinh', source: 'Pre-cached Data' }]
      }],
      ['hành tinh nào nhỏ nhất', {
        reply: '🔬 **Sao Thủy** là hành tinh nhỏ nhất với đường kính chỉ 4,879 km - chỉ lớn hơn Mặt Trăng một chút!',
        sources: [{ name: 'So sánh hành tinh', source: 'Pre-cached Data' }]
      }],
      ['hành tinh nào xa nhất', {
        reply: '🔭 **Sao Hải Vương** là hành tinh xa Mặt Trời nhất, cách **4.5 tỷ km**. Mất 165 năm Trái Đất để quay 1 vòng quanh Mặt Trời!',
        sources: [{ name: 'So sánh hành tinh', source: 'Pre-cached Data' }]
      }],
      ['hành tinh nào gần mặt trời nhất', {
        reply: '🌡️ **Sao Thủy** gần Mặt Trời nhất, chỉ cách **57.9 triệu km**. Một năm ở đây chỉ dài 88 ngày Trái Đất!',
        sources: [{ name: 'So sánh hành tinh', source: 'Pre-cached Data' }]
      }],

      // Fun Facts
      ['có bao nhiêu ngôi sao', {
        reply: '⭐ Trong **vũ trụ quan sát được** có khoảng **200 tỷ nghìn tỷ** (2×10²³) ngôi sao! Chỉ riêng thiên hà Ngân Hà đã có 200-400 tỷ ngôi sao.',
        sources: [{ name: 'Vũ trụ', source: 'Pre-cached Data' }]
      }],
      ['ánh sáng mặt trời mất bao lâu đến trái đất', {
        reply: '💡 Ánh sáng Mặt Trời mất khoảng **8 phút 20 giây** để đến Trái Đất (khoảng cách 150 triệu km).',
        sources: [{ name: 'Mặt Trời', source: 'Pre-cached Data' }]
      }],
      ['tại sao bầu trời màu xanh', {
        reply: '🌈 Bầu trời màu xanh vì ánh sáng Mặt Trời va chạm với phân tử không khí. Ánh sáng xanh có bước sóng ngắn nên **tán xạ** mạnh hơn các màu khác!',
        sources: [{ name: 'Khí quyển Trái Đất', source: 'Pre-cached Data' }]
      }],

      // Website Guide
      ['làm sao dùng chatbot', {
        reply: '🤖 **Cách dùng ChatBot:**\n1. Nhấn icon 🤖 góc dưới bên phải\n2. Gõ câu hỏi về vũ trụ, hành tinh, thiên văn\n3. Mình sẽ trả lời ngay!\n\n💡 Bạn có thể hỏi về Trái Đất, Sao Hỏa, Phạm Tuân, vệ tinh Việt Nam...',
        sources: [{ name: 'Hướng dẫn ChatBot', source: 'Pre-cached Data' }]
      }],
      ['3d explorer là gì', {
        reply: '🌌 **3D Explorer** là công cụ khám phá Hệ Mặt Trời tương tác 3D:\n- Xem 8 hành tinh\n- Xoay, zoom, di chuyển tự do\n- Click vào hành tinh để xem thông tin chi tiết\n\n🎮 Thử ngay ở trang chủ!',
        sources: [{ name: 'Hướng dẫn 3D Explorer', source: 'Pre-cached Data' }]
      }],

      // More common questions
      ['sao chổi là gì', {
        reply: '☄️ **Sao chổi** là khối băng, đá và bụi bay quanh Mặt Trời. Khi gần Mặt Trời, băng bay hơi tạo **đuôi sáng dài**. Sao chổi Halley nổi tiếng nhất!',
        sources: [{ name: 'Sao chổi', source: 'Pre-cached Data' }]
      }],
      ['thiên thạch là gì', {
        reply: '🪨 **Thiên thạch** (asteroid) là các khối đá và kim loại nhỏ hơn hành tinh. Phần lớn nằm trong **vành đai thiên thạch** giữa Sao Hỏa và Sao Mộc.',
        sources: [{ name: 'Thiên thạch', source: 'Pre-cached Data' }]
      }],
      ['vũ trụ to bao nhiêu', {
        reply: '🌌 **Vũ trụ quan sát được** có đường kính khoảng **93 tỷ năm ánh sáng**! Chứa ít nhất **2 nghìn tỷ thiên hà**. Và vẫn đang giãn nở!',
        sources: [{ name: 'Vũ trụ', source: 'Pre-cached Data' }]
      }],
      ['ngân hà là gì', {
        reply: '🌌 **Ngân Hà** (Milky Way) là thiên hà chứa Hệ Mặt Trời của chúng ta. Hình xoắn ốc với **200-400 tỷ ngôi sao**. Đường kính khoảng 100,000 năm ánh sáng.',
        sources: [{ name: 'Ngân Hà', source: 'Pre-cached Data' }]
      }],
      ['sao băng là gì', {
        reply: '💫 **Sao băng** là hiện tượng thiên thạch nhỏ đi vào khí quyển Trái Đất và **cháy sáng**. Không phải là ngôi sao thật! Tốc độ lên đến 70 km/giây.',
        sources: [{ name: 'Sao băng', source: 'Pre-cached Data' }]
      }],
      ['trái đất quay mất bao lâu', {
        reply: '🌍 Trái Đất **tự quay** mất **24 giờ** (1 ngày). **Quay quanh Mặt Trời** mất **365.25 ngày** (1 năm). Tốc độ quay ở xích đạo: 1,670 km/h!',
        sources: [{ name: 'Trái Đất', source: 'Pre-cached Data' }]
      }],
      ['tại sao sao hỏa màu đỏ', {
        reply: '🔴 **Sao Hỏa** màu đỏ vì bề mặt có nhiều **oxit sắt** (gỉ sắt)! Khí quyển loãng chứa bụi đỏ bay khắp nơi, tạo nên màu đỏ đặc trưng.',
        sources: [{ name: 'Sao Hỏa', source: 'Pre-cached Data' }]
      }],
      ['có sinh vật ngoài hành tinh không', {
        reply: '👽 Chưa tìm thấy bằng chứng chắc chắn! Nhưng với **2 nghìn tỷ thiên hà** trong vũ trụ, khả năng có sự sống ngoài Trái Đất là rất cao. NASA đang tìm kiếm!',
        sources: [{ name: 'Sự sống ngoài hành tinh', source: 'Pre-cached Data' }]
      }],
      ['supernova là gì', {
        reply: '💥 **Supernova** là vụ nổ cực mạnh khi ngôi sao khổng lồ kết thúc đời. Sáng như **1 tỷ mặt trời**, có thể nhìn thấy từ thiên hà khác!',
        sources: [{ name: 'Supernova', source: 'Pre-cached Data' }]
      }],

      // Additional 35 common questions
      ['sao thủy có mặt trăng không', {
        reply: '🌑 **Sao Thủy** không có mặt trăng nào! Quá gần Mặt Trời nên lực hấp dẫn Mặt Trời không cho phép vệ tinh tồn tại.',
        sources: [{ name: 'Sao Thủy', source: 'Pre-cached Data' }]
      }],
      ['trọng lực trên mặt trăng so với trái đất', {
        reply: '🌙 Trọng lực trên **Mặt Trăng** chỉ bằng **1/6** trọng lực Trái Đất. Nếu bạn nặng 60kg ở Trái Đất thì chỉ 10kg trên Mặt Trăng!',
        sources: [{ name: 'Mặt Trăng', source: 'Pre-cached Data' }]
      }],
      ['vành đai thiên thạch ở đâu', {
        reply: '🪨 **Vành đai thiên thạch** nằm giữa **Sao Hỏa** và **Sao Mộc**, chứa hàng triệu thiên thạch. Chiếm 4% khối lượng Mặt Trăng!',
        sources: [{ name: 'Vành đai thiên thạch', source: 'Pre-cached Data' }]
      }],
      ['sao thiên vương có gì đặc biệt', {
        reply: '💎 **Sao Thiên Vương** quay **nằm nghiêng** 98°! Trục quay gần như song song với quỹ đạo. Màu xanh ngọc do khí metan.',
        sources: [{ name: 'Sao Thiên Vương', source: 'Pre-cached Data' }]
      }],
      ['sao hải vương có bão không', {
        reply: '🌀 **Sao Hải Vương** có **cơn bão mạnh nhất** Hệ Mặt Trời! Gió thổi tới 2,100 km/h - nhanh gấp 3 lần tốc độ âm thanh!',
        sources: [{ name: 'Sao Hải Vương', source: 'Pre-cached Data' }]
      }],
      ['khí quyển của sao mộc', {
        reply: '🪐 Khí quyển **Sao Mộc** chủ yếu là **hydro (90%)** và **heli (10%)**. Không có bề mặt rắn - chỉ là khí khổng lồ!',
        sources: [{ name: 'Sao Mộc', source: 'Pre-cached Data' }]
      }],
      ['điểm đỏ lớn ở sao mộc', {
        reply: '🔴 **Điểm Đỏ Lớn** (Great Red Spot) là cơn bão khổng lồ trên Sao Mộc, lớn gấp **2 lần Trái Đất**! Tồn tại ít nhất 350 năm.',
        sources: [{ name: 'Sao Mộc', source: 'Pre-cached Data' }]
      }],
      ['titan là gì', {
        reply: '🌙 **Titan** là vệ tinh lớn nhất của Sao Thổ, lớn hơn cả Sao Thủy! Có khí quyển dày đặc và hồ methane lỏng.',
        sources: [{ name: 'Titan - Vệ tinh Sao Thổ', source: 'Pre-cached Data' }]
      }],
      ['europa có nước không', {
        reply: '🧊 **Europa** (vệ tinh Sao Mộc) có **đại dương nước lỏng** dưới lớp băng dày! Là ứng cử viên hàng đầu tìm sự sống ngoài Trái Đất.',
        sources: [{ name: 'Europa', source: 'Pre-cached Data' }]
      }],
      ['pasang thủy triều do đâu', {
        reply: '🌊 **Thủy triều** do lực hấp dẫn của **Mặt Trăng** (chính) và **Mặt Trời** (phụ) tác động lên đại dương Trái Đất.',
        sources: [{ name: 'Thủy triều', source: 'Pre-cached Data' }]
      }],
      ['trái đất hình thành khi nào', {
        reply: '🌍 **Trái Đất** hình thành cách đây khoảng **4.54 tỷ năm** từ đám mây khí và bụi vũ trụ quay quanh Mặt Trời non trẻ.',
        sources: [{ name: 'Trái Đất', source: 'Pre-cached Data' }]
      }],
      ['sự sống xuất hiện khi nào', {
        reply: '🦠 Sự sống đầu tiên trên Trái Đất xuất hiện cách đây khoảng **3.5-4 tỷ năm** dưới dạng vi khuẩn đơn giản trong đại dương.',
        sources: [{ name: 'Sự sống trên Trái Đất', source: 'Pre-cached Data' }]
      }],
      ['khủng long tuyệt chủng vì sao', {
        reply: '💥 Khủng long tuyệt chủng cách đây **66 triệu năm** do **thiên thạch khổng lồ** (10km) va vào Trái Đất ở Chicxulub, Mexico.',
        sources: [{ name: 'Thiên thạch Chicxulub', source: 'Pre-cached Data' }]
      }],
      ['năm ánh sáng là gì', {
        reply: '💡 **Năm ánh sáng** là khoảng cách ánh sáng đi được trong 1 năm = **9.46 nghìn tỷ km**. KHÔNG phải đơn vị thời gian!',
        sources: [{ name: 'Năm ánh sáng', source: 'Pre-cached Data' }]
      }],
      ['ngôi sao gần trái đất nhất', {
        reply: '⭐ Ngôi sao gần nhất (ngoài Mặt Trời) là **Proxima Centauri**, cách **4.24 năm ánh sáng** (40 nghìn tỷ km).',
        sources: [{ name: 'Proxima Centauri', source: 'Pre-cached Data' }]
      }],
      ['sao neutron là gì', {
        reply: '⚡ **Sao neutron** là tàn tích cực đặc của ngôi sao sụp đổ. 1 muỗng cà phê nặng **1 tỷ tấn**! Quay 700 vòng/giây.',
        sources: [{ name: 'Sao neutron', source: 'Pre-cached Data' }]
      }],
      ['pulsar là gì', {
        reply: '📡 **Pulsar** là sao neutron quay nhanh, phát ra chùm sóng vô tuyến như ngọn hải đăng vũ trụ. Chính xác hơn cả đồng hồ nguyên tử!',
        sources: [{ name: 'Pulsar', source: 'Pre-cached Data' }]
      }],
      ['quasar là gì', {
        reply: '💫 **Quasar** là lõi thiên hà cực sáng, năng lượng từ hố đen siêu khối lượng. Sáng hơn **1 nghìn tỷ mặt trời**!',
        sources: [{ name: 'Quasar', source: 'Pre-cached Data' }]
      }],
      ['vật chất tối là gì', {
        reply: '🕳️ **Vật chất tối** (Dark Matter) chiếm **85%** vật chất vũ trụ nhưng vô hình! Chỉ phát hiện qua lực hấp dẫn.',
        sources: [{ name: 'Vật chất tối', source: 'Pre-cached Data' }]
      }],
      ['năng lượng tối là gì', {
        reply: '⚡ **Năng lượng tối** (Dark Energy) chiếm **68%** vũ trụ, khiến vũ trụ giãn nở ngày càng nhanh. Vẫn còn bí ẩn!',
        sources: [{ name: 'Năng lượng tối', source: 'Pre-cached Data' }]
      }],
      ['trạm vũ trụ quốc tế là gì', {
        reply: '🛰️ **ISS** (International Space Station) là trạm vũ trụ lớn nhất, quay quanh Trái Đất ở độ cao 408km. 16 quốc gia hợp tác!',
        sources: [{ name: 'ISS', source: 'Pre-cached Data' }]
      }],
      ['apollo 11 là gì', {
        reply: '🚀 **Apollo 11** là sứ mệnh đưa **Neil Armstrong** và **Buzz Aldrin** lên Mặt Trăng năm **1969** - lần đầu tiên con người đặt chân lên thiên thể khác!',
        sources: [{ name: 'Apollo 11', source: 'Pre-cached Data' }]
      }],
      ['sao diêm vương tại sao bị loại', {
        reply: '❌ **Sao Diêm Vương** (Pluto) bị loại khỏi hành tinh năm **2006** vì quá nhỏ và chưa "dọn sạch" quỹ đạo. Giờ là "hành tinh lùn".',
        sources: [{ name: 'Sao Diêm Vương', source: 'Pre-cached Data' }]
      }],
      ['tên lửa falcon heavy', {
        reply: '🚀 **Falcon Heavy** của SpaceX là tên lửa mạnh nhất hiện nay, có thể đưa 64 tấn lên quỹ đạo. Tái sử dụng được!',
        sources: [{ name: 'Falcon Heavy', source: 'Pre-cached Data' }]
      }],
      ['sao hỏa có bao nhiêu mặt trăng', {
        reply: '🔴 **Sao Hỏa** có **2 mặt trăng** nhỏ: **Phobos** và **Deimos**. Cả hai đều hình dạng kỳ lạ như các hòn đá khổng lồ.',
        sources: [{ name: 'Vệ tinh Sao Hỏa', source: 'Pre-cached Data' }]
      }],
      ['sao mộc có bao nhiêu mặt trăng', {
        reply: '🪐 **Sao Mộc** có **95 mặt trăng** đã biết! Trong đó **Ganymede** là vệ tinh lớn nhất Hệ Mặt Trời, lớn hơn Sao Thủy.',
        sources: [{ name: 'Vệ tinh Sao Mộc', source: 'Pre-cached Data' }]
      }],
      ['sao thổ có bao nhiêu mặt trăng', {
        reply: '💍 **Sao Thổ** có **146 mặt trăng** đã biết! **Titan** là lớn nhất và duy nhất có khí quyển dày.',
        sources: [{ name: 'Vệ tinh Sao Thổ', source: 'Pre-cached Data' }]
      }],
      ['exoplanet là gì', {
        reply: '🌍 **Exoplanet** (Ngoại hành tinh) là hành tinh quay quanh ngôi sao khác (không phải Mặt Trời). Đã phát hiện hơn **5,000 exoplanet**!',
        sources: [{ name: 'Exoplanet', source: 'Pre-cached Data' }]
      }],
      ['habitable zone là gì', {
        reply: '🌍 **Habitable Zone** (Vùng sống được) là khoảng cách từ ngôi sao mà nước có thể tồn tại dạng lỏng - điều kiện cần cho sự sống!',
        sources: [{ name: 'Habitable Zone', source: 'Pre-cached Data' }]
      }],
      ['telescope james webb là gì', {
        reply: '🔭 **James Webb Space Telescope** (JWST) là kính thiên văn không gian mạnh nhất, phóng năm 2021. Quan sát vũ trụ sơ khai!',
        sources: [{ name: 'James Webb Telescope', source: 'Pre-cached Data' }]
      }],
      ['kính hubble là gì', {
        reply: '🔭 **Hubble Space Telescope** phóng năm 1990, đã chụp hàng triệu ảnh vũ trụ tuyệt đẹp. Quay quanh Trái Đất ở độ cao 547km.',
        sources: [{ name: 'Hubble Telescope', source: 'Pre-cached Data' }]
      }],
      ['tàu voyager đến đâu rồi', {
        reply: '🛸 **Voyager 1** (phóng 1977) đã ra khỏi Hệ Mặt Trời, cách Trái Đất **24 tỷ km**! Vẫn gửi tín hiệu về sau 46 năm.',
        sources: [{ name: 'Voyager 1', source: 'Pre-cached Data' }]
      }],
      ['curiosity là gì', {
        reply: '🤖 **Curiosity** là robot thám hiểm Sao Hỏa của NASA, hoạt động từ 2012. Nặng 900kg, tìm kiếm dấu hiệu sự sống cổ đại!',
        sources: [{ name: 'Curiosity Rover', source: 'Pre-cached Data' }]
      }],
      ['curiosity', {
        reply: '🤖 **Curiosity** là robot thám hiểm Sao Hỏa của NASA, hoạt động từ 2012. Nặng 900kg, tìm kiếm dấu hiệu sự sống cổ đại!',
        sources: [{ name: 'Curiosity Rover', source: 'Pre-cached Data' }]
      }],
      ['perseverance là gì', {
        reply: '🤖 **Perseverance** là robot mới nhất trên Sao Hỏa (2021), có **drone Ingenuity**. Đang thu thập mẫu đất đá để đưa về Trái Đất!',
        sources: [{ name: 'Perseverance Rover', source: 'Pre-cached Data' }]
      }],
      ['perseverance', {
        reply: '🤖 **Perseverance** là robot mới nhất trên Sao Hỏa (2021), có **drone Ingenuity**. Đang thu thập mẫu đất đá để đưa về Trái Đất!',
        sources: [{ name: 'Perseverance Rover', source: 'Pre-cached Data' }]
      }],
      ['starship spacex là gì', {
        reply: '🚀 **Starship** của SpaceX là tên lửa lớn nhất từng được chế tạo (120m), thiết kế để đưa người lên **Sao Hỏa**! Hoàn toàn tái sử dụng.',
        sources: [{ name: 'Starship', source: 'Pre-cached Data' }]
      }]
    ]);
  }

  // Initialize the embedding model for semantic search
  async initializeEmbeddingModel() {
    if (this.embeddingModel) return;

    try {
      console.log('[RAG Service] Loading embedding model...');
      // Use multilingual-e5-small: supports Vietnamese and English, lightweight
      // Alternative models: 'Xenova/all-MiniLM-L6-v2' (English only, faster)
      this.embeddingModel = await pipeline(
        'feature-extraction',
        'Xenova/multilingual-e5-small'
      );
      console.log('[RAG Service] Embedding model loaded successfully!');
    } catch (error) {
      console.error('[RAG Service] Failed to load embedding model:', error);
      console.log('[RAG Service] Falling back to TF-IDF');
      this.useSemanticEmbeddings = false;
    }
  }

  // Get semantic embedding for text
  async getEmbedding(text) {
    if (!text || text.trim().length === 0) {
      return null;
    }

    // Check cache first
    const cacheKey = text.toLowerCase().trim();
    if (this.embeddingCache.has(cacheKey)) {
      return this.embeddingCache.get(cacheKey);
    }

    try {
      // Get embedding from the model
      const output = await this.embeddingModel(text, {
        pooling: 'mean',
        normalize: true
      });

      // Convert to array
      const embedding = Array.from(output.data);

      // Cache the result
      this.embeddingCache.set(cacheKey, embedding);

      return embedding;
    } catch (error) {
      console.error('[RAG Service] Error generating embedding:', error);
      return null;
    }
  }

  // Calculate cosine similarity between two vector arrays
  cosineSimilarityVector(vec1, vec2) {
    if (!vec1 || !vec2 || vec1.length !== vec2.length) {
      return 0;
    }

    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    for (let i = 0; i < vec1.length; i++) {
      dotProduct += vec1[i] * vec2[i];
      norm1 += vec1[i] * vec1[i];
      norm2 += vec2[i] * vec2[i];
    }

    if (norm1 === 0 || norm2 === 0) return 0;
    return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
  }

  // Initialize the reranker model for improved accuracy
  async initializeReranker() {
    if (this.rerankerModel || !this.useReranker) return;

    try {
      console.log('[RAG Service] Loading reranker model...');
      // Use a cross-encoder for better ranking accuracy
      // Note: This model is English-focused but works reasonably with multilingual content
      this.rerankerModel = await pipeline(
        'text-classification',
        'Xenova/ms-marco-MiniLM-L-6-v2'
      );
      console.log('[RAG Service] Reranker model loaded successfully!');
    } catch (error) {
      console.error('[RAG Service] Failed to load reranker model:', error);
      console.log('[RAG Service] Continuing without reranker');
      this.useReranker = false;
    }
  }

  // Rerank documents using cross-encoder for improved accuracy
  // Rerank documents using cross-encoder for improved accuracy (Batched for performance)
  async rerankDocuments(query, documents, topK = 3) {
    if (!this.useReranker || !this.rerankerModel || documents.length === 0) {
      return documents.slice(0, topK);
    }

    try {
      console.log(`[RAG Service] Reranking ${documents.length} documents...`);

      // ✅ Process in batches of 3 to avoid memory overflow and CPU throttling
      const BATCH_SIZE = 3;
      const scored = [];

      for (let i = 0; i < documents.length; i += BATCH_SIZE) {
        const batch = documents.slice(i, i + BATCH_SIZE);

        // Process batch in parallel
        const batchResults = await Promise.all(
          batch.map(async (doc) => {
            try {
              // Create input text: query + [SEP] + document text
              const inputText = `${query} [SEP] ${doc.text.substring(0, 512)}`; // Limit to 512 chars
              const result = await this.rerankerModel(inputText);

              // Get the relevance score
              const score = result && result[0] ? result[0].score : 0;

              return { doc, score };
            } catch (err) {
              console.error('[RAG Service] Error scoring document:', err);
              return { doc, score: 0 };
            }
          })
        );

        scored.push(...batchResults);

        // ✅ Small delay between batches to prevent CPU throttling
        if (i + BATCH_SIZE < documents.length) {
          await new Promise(resolve => setTimeout(resolve, 10)); // 10ms pause
        }
      }

      // Sort by reranker score and return top K
      const reranked = scored
        .sort((a, b) => b.score - a.score)
        .slice(0, topK)
        .map(item => item.doc);

      console.log('[RAG Service] Reranking complete');
      return reranked;
    } catch (error) {
      console.error('[RAG Service] Reranking failed:', error);
      return documents.slice(0, topK);
    }
  }

  // Clear query cache (useful when data updates)
  clearCache() {
    const keys = this.queryCache.keys();
    this.queryCache.del(keys);
    console.log(`[RAG Service] Cleared ${keys.length} cached queries`);
  }

  // Initialize the RAG system with local data
  async initialize() {
    if (this.initialized) return;

    try {
      // ✅ Clear old cache when reinitializing
      this.clearCache();

      // Initialize embedding model first if using semantic embeddings
      if (this.useSemanticEmbeddings) {
        await this.initializeEmbeddingModel();
      }

      // Initialize reranker model
      if (this.useReranker) {
        // Load reranker in parallel with data loading (don't await)
        this.initializeReranker().catch(err =>
          console.error('[RAG Service] Reranker initialization failed:', err)
        );
      }
      // Load planets data
      const planetsPath = './src/data/planets.json';
      if (fs.existsSync(planetsPath)) {
        const planetsData = JSON.parse(fs.readFileSync(planetsPath, 'utf8'));

        // Create documents from planets data
        planetsData.forEach(planet => {
          this.documents.push({
            id: `planet_${planet.id}`,
            type: 'planet',
            name: planet.name,
            nameVi: this.getPlanetNameVi(planet.name),
            text: this.createPlanetText(planet),
            data: planet
          });
        });
      }

      // Load stars data
      const starsPath = './src/data/stars.json';
      if (fs.existsSync(starsPath)) {
        const starsData = JSON.parse(fs.readFileSync(starsPath, 'utf8'));
        starsData.forEach(star => {
          this.documents.push({
            id: `star_${star.id}`,
            type: 'star',
            name: star.name,
            nameEn: star.nameEn,
            text: this.createStarText(star),
            data: star
          });
        });
      }

      // Load galaxies data
      const galaxiesPath = './src/data/galaxies.json';
      if (fs.existsSync(galaxiesPath)) {
        const galaxiesData = JSON.parse(fs.readFileSync(galaxiesPath, 'utf8'));
        galaxiesData.forEach(galaxy => {
          this.documents.push({
            id: `galaxy_${galaxy.id}`,
            type: 'galaxy',
            name: galaxy.name,
            nameEn: galaxy.nameEn,
            text: this.createGalaxyText(galaxy),
            data: galaxy
          });
        });
      }

      // Load phenomena data
      const phenomenaPath = './src/data/phenomena.json';
      if (fs.existsSync(phenomenaPath)) {
        const phenomenaData = JSON.parse(fs.readFileSync(phenomenaPath, 'utf8'));
        phenomenaData.forEach(phenomenon => {
          this.documents.push({
            id: `phenomenon_${phenomenon.id}`,
            type: 'phenomenon',
            name: phenomenon.name,
            nameEn: phenomenon.nameEn,
            text: this.createPhenomenonText(phenomenon),
            data: phenomenon
          });
        });
      }

      // Load website features data (for user guidance)
      const featuresPath = './src/data/website-features.json';
      if (fs.existsSync(featuresPath)) {
        const featuresData = JSON.parse(fs.readFileSync(featuresPath, 'utf8'));
        featuresData.forEach(feature => {
          this.documents.push({
            id: `feature_${feature.id}`,
            type: 'website_feature',
            name: feature.name,
            feature: feature.feature,
            text: this.createFeatureText(feature),
            data: feature
          });
        });
      }

      // Load detailed website guide (step-by-step for each page)
      const guidePath = './src/data/website-guide.json';
      if (fs.existsSync(guidePath)) {
        const guideData = JSON.parse(fs.readFileSync(guidePath, 'utf8'));
        guideData.forEach(page => {
          this.documents.push({
            id: `guide_${page.id}`,
            type: 'website_guide',
            name: page.name,
            page: page.page,
            text: this.createGuideText(page),
            data: page
          });
        });
      }

      // Create additional knowledge base documents
      this.addKnowledgeBaseDocuments();

      // Build embeddings index (semantic or TF-IDF based on configuration)
      await this.buildEmbeddingsIndex();

      this.initialized = true;
      console.log(`[RAG Service] Initialized with ${this.documents.length} documents`);
    } catch (error) {
      console.error('[RAG Service] Initialization error:', error);
    }
  }

  // Convert planet data to searchable text
  createPlanetText(planet) {
    const nameVi = this.getPlanetNameVi(planet.name);
    return `
      ${planet.name} ${nameVi}
      Loại: ${planet.type}
      Đường kính: ${planet.diameter}
      Nhiệt độ: ${planet.temperature}
      Số mặt trăng: ${planet.moons}
      Trọng lực: ${planet.gravity}
      Độ dài ngày: ${planet.dayLength}
      Khoảng cách: ${planet.distance}
      Mô tả: ${planet.description}
    `.toLowerCase();
  }

  // Map English planet names to Vietnamese
  getPlanetNameVi(name) {
    const mapping = {
      'Mercury': 'Sao Thủy',
      'Venus': 'Sao Kim',
      'Earth': 'Trái Đất',
      'Mars': 'Sao Hỏa',
      'Jupiter': 'Sao Mộc',
      'Saturn': 'Sao Thổ',
      'Uranus': 'Sao Thiên Vương',
      'Neptune': 'Sao Hải Vương'
    };
    return mapping[name] || name;
  }

  // Convert star data to searchable text
  createStarText(star) {
    const vietnameseFacts = star.vietnameseFacts ? star.vietnameseFacts.join(' ') : '';
    return `
      ${star.name} ${star.nameEn} sao ngôi sao
      Loại: ${star.type}
      ${star.category}
      ${star.distance || ''}
      ${star.temperature || ''}
      ${star.magnitude || ''}
      ${star.description}
      ${vietnameseFacts}
    `.toLowerCase();
  }

  // Convert galaxy data to searchable text
  createGalaxyText(galaxy) {
    const vietnameseFacts = galaxy.vietnameseFacts ? galaxy.vietnameseFacts.join(' ') : '';
    return `
      ${galaxy.name} ${galaxy.nameEn} thiên hà galaxy
      Loại: ${galaxy.type}
      ${galaxy.category}
      ${galaxy.distance || ''}
      ${galaxy.diameter || ''}
      ${galaxy.stars || ''}
      ${galaxy.description}
      ${vietnameseFacts}
    `.toLowerCase();
  }

  // Convert phenomenon data to searchable text
  createPhenomenonText(phenomenon) {
    const types = phenomenon.types ? phenomenon.types.join(' ') : '';
    const vietnameseFacts = phenomenon.vietnameseFacts ? phenomenon.vietnameseFacts.join(' ') : '';
    return `
      ${phenomenon.name} ${phenomenon.nameEn}
      ${phenomenon.type}
      ${phenomenon.category}
      ${types}
      ${phenomenon.description}
      ${phenomenon.frequency || ''}
      ${phenomenon.duration || ''}
      ${vietnameseFacts}
    `.toLowerCase();
  }

  // Convert website feature data to searchable text
  createFeatureText(feature) {
    const howToUse = feature.howToUse ? feature.howToUse.join(' ') : '';
    const tips = feature.tips ? feature.tips.join(' ') : '';
    const features = feature.features ? feature.features.join(' ') : '';
    const keywords = feature.keywords ? feature.keywords.join(' ') : '';
    const canAnswer = feature.canAnswer ? feature.canAnswer.join(' ') : '';
    const topics = feature.topics ? feature.topics.join(' ') : '';

    return `
      ${feature.name} ${feature.feature}
      ${feature.category}
      ${keywords}
      ${feature.description}
      ${howToUse}
      ${tips}
      ${features}
      ${canAnswer}
      ${topics}
      website trang web hướng dẫn sử dụng tính năng chức năng
      cách dùng làm thế nào how to use guide tutorial
    `.toLowerCase();
  }

  // Convert website guide (detailed steps) to searchable text
  createGuideText(page) {
    const steps = page.stepByStep ? page.stepByStep.map(s => `${s.title} ${s.action} ${s.result}`).join(' ') : '';
    const uiElements = page.uiElements ? page.uiElements.join(' ') : '';
    const tips = page.tips ? page.tips.join(' ') : '';
    const differences = page.differences ? page.differences.join(' ') : '';
    const controls = page.controls ? JSON.stringify(page.controls) : '';
    const layout = page.layout ? JSON.stringify(page.layout) : '';

    return `
      ${page.name} ${page.page}
      ${page.route || ''}
      ${page.description}
      ${steps}
      ${uiElements}
      ${tips}
      ${differences}
      ${controls}
      ${layout}
      hướng dẫn chi tiết step by step cách sử dụng
      giao diện interface layout ui controls
      từng bước how to guide tutorial
    `.toLowerCase();
  }

  // Expand query with synonyms
  expandQuery(query) {
    let expanded = query.toLowerCase();

    // Add synonyms to the query string to increase callback chance
    for (const [key, values] of Object.entries(this.SYNONYMS)) {
      if (expanded.includes(key)) {
        expanded += ' ' + values.join(' ');
      }
      for (const val of values) {
        if (expanded.includes(val)) {
          expanded += ' ' + key;
          break; // Add key once is enough
        }
      }
    }

    return expanded;
  }

  // Add general knowledge base documents
  addKnowledgeBaseDocuments() {
    const knowledgeBase = [
      {
        id: 'solar_system',
        type: 'concept',
        name: 'Hệ Mặt Trời',
        text: `
          hệ mặt trời solar system bao gồm mặt trời và tất cả các thiên thể
          quay quanh nó gồm 8 hành tinh thiên thạch sao chổi tiểu hành tinh
          hệ mặt trời được hình thành cách đây khoảng 4.6 tỷ năm
          thủy kim địa hỏa mộc thổ thiên vương hải vương
        `,
        data: {
          description: 'Hệ Mặt Trời bao gồm Mặt Trời và tất cả các thiên thể quay quanh nó, gồm 8 hành tinh: Sao Thủy, Sao Kim, Trái Đất, Sao Hỏa, Sao Mộc, Sao Thổ, Sao Thiên Vương và Sao Hải Vương. Hệ Mặt Trời được hình thành cách đây khoảng 4.6 tỷ năm từ một đám mây khí và bụi vũ trụ.'
        }
      },
      {
        id: 'sun',
        type: 'concept',
        name: 'Mặt Trời',
        text: `
          mặt trời sun sao ngôi sao trung tâm hệ mặt trời
          là quả cầu khí nóng plasma năng lượng hạt nhân
          nhiệt độ bề mặt 5500 độ lõi 15 triệu độ
          ánh sáng mặt trời mất 8 phút đến trái đất
        `,
        data: {
          description: 'Mặt Trời là ngôi sao ở trung tâm Hệ Mặt Trời, là nguồn năng lượng chính cho Trái Đất. Mặt Trời là một quả cầu khí nóng gồm chủ yếu hydro và heli, với nhiệt độ bề mặt khoảng 5,500°C và lõi đạt 15 triệu°C. Ánh sáng từ Mặt Trời mất khoảng 8 phút để đến Trái Đất.'
        }
      },
      {
        id: 'moon',
        type: 'concept',
        name: 'Mặt Trăng',
        text: `
          mặt trăng moon vệ tinh tự nhiên trái đất
          quay quanh trái đất ảnh hưởng thủy triều
          có bề mặt đầy hố va đập thiên thạch
          con người đã đặt chân lên năm 1969 apollo 11
        `,
        data: {
          description: 'Mặt Trăng là vệ tinh tự nhiên duy nhất của Trái Đất. Nó quay quanh Trái Đất và ảnh hưởng đến thủy triều trên các đại dương. Bề mặt Mặt Trăng đầy các hố va đập do thiên thạch tạo ra. Con người đã đặt chân lên Mặt Trăng lần đầu tiên vào năm 1969 trong sứ mệnh Apollo 11.'
        }
      },
      {
        id: 'asteroid',
        type: 'concept',
        name: 'Thiên thạch',
        text: `
          thiên thạch asteroid tiểu hành tinh là các khối đá kim loại
          trong vũ trụ nhỏ hơn hành tinh chủ yếu nằm trong vành đai
          giữa sao hỏa và sao mộc sao băng meteorite
        `,
        data: {
          description: 'Thiên thạch (asteroid/tiểu hành tinh) là các khối đá và kim loại trong vũ trụ, nhỏ hơn hành tinh. Phần lớn thiên thạch nằm trong vành đai thiên thạch giữa Sao Hỏa và Sao Mộc. Khi thiên thạch đi vào khí quyển Trái Đất và cháy sáng, ta gọi là sao băng.'
        }
      },
      {
        id: 'comet',
        type: 'concept',
        name: 'Sao chổi',
        text: `
          sao chổi comet là các khối băng đá bụi bay quanh mặt trời
          khi đến gần mặt trời băng bay hơi tạo đuôi sáng dài
          halley sao chổi nổi tiếng xuất hiện 76 năm một lần
        `,
        data: {
          description: 'Sao chổi là các khối băng, đá và bụi bay quanh Mặt Trời theo quỹ đạo elip. Khi đến gần Mặt Trời, băng trên bề mặt sao chổi bay hơi, tạo thành đuôi sáng dài đặc trưng. Sao chổi Halley là sao chổi nổi tiếng nhất, xuất hiện khoảng 76 năm một lần.'
        }
      },
      {
        id: 'black_hole',
        type: 'concept',
        name: 'Hố đen',
        text: `
          hố đen black hole là vùng không gian có lực hấp dẫn cực mạnh
          không gì có thể thoát ra kể cả ánh sáng hình thành từ
          sao lớn sụp đổ chân trời sự kiện event horizon
        `,
        data: {
          description: 'Hố đen là vùng không gian có lực hấp dẫn cực mạnh, không gì có thể thoát ra, kể cả ánh sáng. Hố đen hình thành khi một ngôi sao rất lớn sụp đổ vào cuối vòng đời của nó. Ranh giới của hố đen gọi là "chân trời sự kiện" (event horizon).'
        }
      },
      {
        id: 'galaxy',
        type: 'concept',
        name: 'Thiên hà',
        text: `
          thiên hà galaxy là hệ thống khổng lồ gồm hàng tỷ ngôi sao
          hành tinh khí và bụi vũ trụ trái đất thuộc thiên hà ngân hà
          milky way xoắn ốc spiral hình elip elliptical bất thường irregular
        `,
        data: {
          description: 'Thiên hà là hệ thống khổng lồ gồm hàng tỷ ngôi sao, hành tinh, khí và bụi vũ trụ, được liên kết với nhau bởi lực hấp dẫn. Trái Đất thuộc thiên hà Ngân Hà (Milky Way), một thiên hà xoắn ốc có khoảng 200-400 tỷ ngôi sao. Thiên hà có nhiều dạng: xoắn ốc, elip, và bất thường.'
        }
      },
      {
        id: 'orbit',
        type: 'concept',
        name: 'Quỹ đạo',
        text: `
          quỹ đạo orbit là đường đi của thiên thể quanh vật thể khác
          hành tinh quay quanh mặt trời theo quỹ đạo elip
          lực hấp dẫn giữ thiên thể trên quỹ đạo chu kỳ
        `,
        data: {
          description: 'Quỹ đạo là đường đi của một thiên thể khi nó di chuyển quanh một thiên thể khác. Các hành tinh quay quanh Mặt Trời theo quỹ đạo hình elip. Lực hấp dẫn giữ các thiên thể trên quỹ đạo của chúng. Chu kỳ quỹ đạo là thời gian để hoàn thành một vòng quay.'
        }
      },
      {
        id: 'eclipse',
        type: 'concept',
        name: 'Nhật thực và Nguyệt thực',
        text: `
          nhật thực solar eclipse là hiện tượng mặt trăng che mặt trời
          nguyệt thực lunar eclipse là trái đất che mặt trăng
          toàn phần partial nhật thực vành khuyên annular
        `,
        data: {
          description: 'Nhật thực xảy ra khi Mặt Trăng đi vào giữa Trái Đất và Mặt Trời, che khuất Mặt Trời. Nguyệt thực xảy ra khi Trái Đất đi vào giữa Mặt Trời và Mặt Trăng, che khuất Mặt Trăng. Nhật thực có thể là toàn phần (total), một phần (partial), hoặc vành khuyên (annular).'
        }
      },
      {
        id: 'gravity',
        type: 'concept',
        name: 'Lực hấp dẫn',
        text: `
          lực hấp dẫn gravity là lực hút giữa các vật thể có khối lượng
          newton einstein tương đối rộng general relativity
          giữ hành tinh quay quanh mặt trời và chúng ta trên trái đất
        `,
        data: {
          description: 'Lực hấp dẫn là lực hút giữa các vật thể có khối lượng. Newton đã phát hiện ra định luật vạn vật hấp dẫn, sau đó Einstein mô tả chi tiết hơn qua thuyết tương đối rộng. Lực hấp dẫn giữ các hành tinh quay quanh Mặt Trời và giữ chúng ta trên bề mặt Trái Đất.'
        }
      },
      // Vietnam Space Context
      {
        id: 'pham_tuan',
        type: 'concept',
        name: 'Phạm Tuân',
        text: `
          phạm tuân người việt nam đầu tiên bay vào vũ trụ
          1980 chương trình interkosmos liên xô tàu soyuz 37
          anh hùng lực lượng vũ trang nhân dân phi công
        `,
        data: {
          description: 'Trung tướng Phạm Tuân (sinh năm 1947) là phi công, phi hành gia người Việt Nam đầu tiên bay vào vũ trụ vào năm 1980 trong chương trình Interkosmos của Liên Xô. Ông bay trên tàu Soyuz 37 cùng với nhà du hành vũ trụ Liên Xô Viktor Gorbatko.'
        }
      },
      {
        id: 'vinasat_1',
        type: 'concept',
        name: 'Vinasat-1',
        text: `
          vinasat 1 vệ tinh viễn thông địa tĩnh đầu tiên của việt nam
          phóng năm 2008 tên lửa ariane 5 tại kourou guyana pháp
          khẳng định chủ quyền không gian việt nam
        `,
        data: {
          description: 'Vinasat-1 là vệ tinh viễn thông địa tĩnh đầu tiên của Việt Nam, được phóng vào vũ trụ ngày 19/4/2008 bằng tên lửa Ariane 5. Vinasat-1 giúp Việt Nam chủ động trong thông tin liên lạc vệ tinh và khẳng định chủ quyền không gian.'
        }
      },
      {
        id: 'vinasat_2',
        type: 'concept',
        name: 'Vinasat-2',
        text: `
          vinasat 2 vệ tinh viễn thông thứ hai của việt nam
          phóng năm 2012 lockheed martin hoa kỳ
          tăng cường năng lực viễn thông quốc gia
        `,
        data: {
          description: 'Vinasat-2 là vệ tinh viễn thông thứ hai của Việt Nam, được phóng vào năm 2012. Vệ tinh do Lockheed Martin sản xuất, giúp tăng cường năng lực hạ tầng viễn thông và đảm bảo an ninh thông tin quốc gia.'
        }
      },
      {
        id: 'vietnam_space',
        type: 'concept',
        name: 'Vũ trụ Việt Nam',
        text: `
          việt nam chinh phục vũ trụ không gian
          trung tâm vũ trụ việt nam vnsc
          vệ tinh microdragon nanodragon picasšo
        `,
        data: {
          description: 'Ngành vũ trụ Việt Nam đang phát triển với việc thành lập Trung tâm Vũ trụ Việt Nam (VNSC). Việt Nam đã tự chế tạo được các vệ tinh nhỏ như PicoDragon, MicroDragon, NanoDragon và đang hướng tới làm chủ công nghệ vệ tinh quan sát Trái Đất.'
        }
      }
    ];

    this.documents.push(...knowledgeBase);
  }

  // Build embeddings index for semantic search
  async buildEmbeddingsIndex() {
    console.log('[RAG Service] Building embeddings index...');

    if (this.useSemanticEmbeddings && this.embeddingModel) {
      // Build semantic embeddings
      console.log('[RAG Service] Using semantic embeddings (Transformers)');
      const embeddings = [];

      for (let i = 0; i < this.documents.length; i++) {
        const doc = this.documents[i];
        const embedding = await this.getEmbedding(doc.text);
        embeddings.push(embedding);

        // Log progress every 10 documents
        if ((i + 1) % 10 === 0) {
          console.log(`[RAG Service] Embedded ${i + 1}/${this.documents.length} documents`);
        }
      }

      this.embeddings = embeddings;
      console.log('[RAG Service] Semantic embeddings built successfully!');
    } else {
      // Fallback to TF-IDF
      console.log('[RAG Service] Using TF-IDF (classic method)');
      this.buildTFIDFIndex();
    }
  }

  // Build TF-IDF index for semantic search (fallback method)
  buildTFIDFIndex() {
    // Tokenize all documents and build vocabulary
    const docTermFreq = [];

    this.documents.forEach(doc => {
      const terms = this.tokenize(doc.text);
      const termFreq = new Map();

      terms.forEach(term => {
        termFreq.set(term, (termFreq.get(term) || 0) + 1);
        if (!this.vocabulary.has(term)) {
          this.vocabulary.set(term, this.vocabulary.size);
        }
      });

      docTermFreq.push(termFreq);
    });

    // Calculate IDF scores
    this.vocabulary.forEach((_, term) => {
      const docCount = docTermFreq.filter(tf => tf.has(term)).length;
      // IDF formula: log(N / df) where N is total docs, df is document frequency
      // Guard against division by zero (though shouldn't happen in practice)
      const idf = docCount > 0 ? Math.log(this.documents.length / docCount) : 0;
      this.idfScores.set(term, idf);
    });

    // Store TF-IDF vectors
    this.embeddings = docTermFreq.map(tf => {
      const vector = new Map();
      tf.forEach((freq, term) => {
        const tfidf = freq * this.idfScores.get(term);
        vector.set(term, tfidf);
      });
      return vector;
    });
  }

  // Tokenize text into terms
  tokenize(text) {
    const normalized = text.toLowerCase().trim();

    // Get Vietnamese tokens
    const vietnameseTokens = this._tokenizeVietnamese(normalized);

    // Get ASCII tokens for better matching
    const asciiTokens = this._tokenizeAscii(normalized);

    // Combine both versions and deduplicate
    return [...new Set([...vietnameseTokens, ...asciiTokens])];
  }

  // Tokenize Vietnamese text with compound word recognition
  _tokenizeVietnamese(text) {
    // Use Vietnamese tokenizer for better compound word handling
    return vnTokenizer.tokenize(text);
  }

  // Tokenize with ASCII normalization
  _tokenizeAscii(text) {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
      .replace(/đ/g, 'd')
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(term => term.length > 1);
  }

  // Calculate cosine similarity between two vectors
  cosineSimilarity(vec1, vec2) {
    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    const allTerms = new Set([...vec1.keys(), ...vec2.keys()]);

    allTerms.forEach(term => {
      const v1 = vec1.get(term) || 0;
      const v2 = vec2.get(term) || 0;
      dotProduct += v1 * v2;
      norm1 += v1 * v1;
      norm2 += v2 * v2;
    });

    if (norm1 === 0 || norm2 === 0) return 0;
    return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
  }

  // Retrieve relevant documents using semantic search
  async retrieve(query, topK = 5) {
    if (!this.initialized) {
      console.warn('[RAG Service] Not initialized, returning empty results');
      return [];
    }

    let scores;

    if (this.useSemanticEmbeddings && this.embeddingModel) {
      // Use semantic embeddings for better semantic understanding
      // This can understand "hành tinh đỏ" = "Sao Hỏa" without exact keyword match
      const queryEmbedding = await this.getEmbedding(query);

      if (!queryEmbedding) {
        console.warn('[RAG Service] Failed to get query embedding, falling back to TF-IDF');
        return this.retrieveWithTFIDF(query, topK);
      }

      // Calculate similarity scores using semantic embeddings
      scores = this.embeddings.map((docEmbedding, index) => ({
        index,
        score: this.cosineSimilarityVector(queryEmbedding, docEmbedding),
        document: this.documents[index]
      }));
    } else {
      // Fallback to TF-IDF
      return this.retrieveWithTFIDF(query, topK);
    }

    // Sort by score and return top K
    return scores
      .filter(s => s.score > this.SIMILARITY_THRESHOLD)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map(s => s.document);
  }

  // Legacy TF-IDF retrieval method (fallback)
  retrieveWithTFIDF(query, topK = 5) {
    // Tokenize query and create TF-IDF vector
    // Expand query with synonyms first for better recall
    const expandedQuery = this.expandQuery(query);
    const queryTerms = this.tokenize(expandedQuery);
    const queryTermFreq = new Map();
    queryTerms.forEach(term => {
      queryTermFreq.set(term, (queryTermFreq.get(term) || 0) + 1);
    });

    const queryVector = new Map();
    queryTermFreq.forEach((freq, term) => {
      const idf = this.idfScores.get(term) || 0;
      queryVector.set(term, freq * idf);
    });

    // Calculate similarity scores
    const scores = this.embeddings.map((docVector, index) => ({
      index,
      score: this.cosineSimilarity(queryVector, docVector),
      document: this.documents[index]
    }));

    // Sort by score and return top K
    return scores
      .filter(s => s.score > this.SIMILARITY_THRESHOLD)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map(s => s.document);
  }

  // Generate response using templates (fallback when API is unavailable)
  generateTemplateResponse(query, retrievedDocs) {
    if (retrievedDocs.length === 0) {
      return {
        reply: 'Xin lỗi, mình không tìm thấy thông tin phù hợp trong cơ sở dữ liệu. Bạn có thể hỏi về các hành tinh trong hệ Mặt Trời, thiên thạch, sao chổi, hoặc các khái niệm thiên văn khác.',
        sources: [],
        method: 'template_fallback'
      };
    }

    // Build response from retrieved documents
    const doc = retrievedDocs[0];
    let reply = '';
    const sources = [];

    if (doc.type === 'planet') {
      const planet = doc.data;
      reply = `**${planet.name} (${doc.nameVi})**\n\n` +
        `${planet.description}\n\n` +
        `**Thông số kỹ thuật:**\n` +
        `• Loại: ${planet.type}\n` +
        `• Đường kính: ${planet.diameter}\n` +
        `• Nhiệt độ trung bình: ${planet.temperature}\n` +
        `• Số mặt trăng: ${planet.moons}\n` +
        `• Trọng lực so với Trái Đất: ${planet.gravity}g\n` +
        `• Độ dài một ngày: ${planet.dayLength}\n` +
        `• Khoảng cách từ Mặt Trời: ${planet.distance}`;

      sources.push({
        name: `${planet.name} (${doc.nameVi})`,
        source: 'Local Database'
      });
    } else if (doc.type === 'concept') {
      reply = `**${doc.name}**\n\n${doc.data.description}`;
      sources.push({
        name: doc.name,
        source: 'Knowledge Base'
      });
    }

    // Add information from additional documents
    if (retrievedDocs.length > 1) {
      reply += '\n\n**Thông tin liên quan:**\n';
      retrievedDocs.slice(1, 3).forEach(doc => {
        if (doc.type === 'planet') {
          reply += `\n• **${doc.data.name} (${doc.nameVi})**: ${doc.data.description}`;
          sources.push({
            name: `${doc.data.name} (${doc.nameVi})`,
            source: 'Local Database'
          });
        } else if (doc.type === 'concept') {
          reply += `\n• **${doc.name}**: ${doc.data.description}`;
          sources.push({
            name: doc.name,
            source: 'Knowledge Base'
          });
        }
      });
    }

    return {
      reply,
      sources,
      method: 'template'
    };
  }

  // Classify user intent for better routing
  classifyIntent(query) {
    const lowerQuery = query.toLowerCase();

    const intents = {
      // Greeting patterns
      'greeting': /^(xin chào|hi|hello|chào|hey|hola)$/i,

      // Vietnam space program
      'vietnam_space': /việt nam|phạm tuân|vinasat|vnsc|phi hành gia việt|vn space|trung tâm vũ trụ việt nam/i,

      // Planet facts and comparisons
      'planet_fact': /sao (hỏa|kim|thổ|mộc|thủy|thiên vương|hải vương)|trái đất|hành tinh.*(to|lớn|nhỏ|nặng|nhẹ|xa|gần|nóng|lạnh|màu|đỏ|xanh)/i,

      // Celestial phenomena
      'phenomenon': /nhật thực|nguyệt thực|sao băng|thiên thạch|sao chổi|hố đen|lỗ đen|vụ nổ|big bang|supernova/i,

      // Website features and guides
      'website_guide': /trang web|website|cách dùng|hướng dẫn|làm thế nào|how to|sử dụng|tính năng|chức năng|3d explorer|chatbot|quiz|gallery/i,

      // Galaxy and universe
      'galaxy': /thiên hà|ngân hà|galaxy|andromeda|milky way|vũ trụ|universe/i,

      // Sun and Moon
      'sun_moon': /mặt trời|mặt trăng|sun|moon|nhật|nguyệt|thái dương|thái âm/i
    };

    // Check each intent pattern
    for (const [intent, pattern] of Object.entries(intents)) {
      if (pattern.test(query)) {
        console.log(`[RAG Service] Intent classified as: ${intent}`);
        return intent;
      }
    }

    console.log('[RAG Service] Intent classified as: general');
    return 'general';
  }

  // Main RAG function: retrieve and generate with caching
  async query(userQuery, topK = this.DEFAULT_TOP_K) {
    if (!this.initialized) {
      await this.initialize();
    }

    // PRIORITY 1: Check pre-cached common queries first (instant response)
    const normalizedQuery = userQuery.toLowerCase().trim();
    if (this.commonQueries.has(normalizedQuery)) {
      console.log('[RAG Service] 🚀 Pre-cached response - Instant reply!');
      return this.commonQueries.get(normalizedQuery);
    }

    // PRIORITY 2: Check query cache
    const cacheKey = `${normalizedQuery}_${topK}`;
    const cached = this.queryCache.get(cacheKey);
    if (cached) {
      console.log('[RAG Service] Cache hit! Returning cached result');
      return cached;
    }

    console.log('[RAG Service] Processing query:', userQuery);

    // Step 1: Retrieve relevant documents (now async with embeddings)
    // Get more candidates for reranking (e.g., topK * 2)
    const candidateCount = this.useReranker ? topK * 2 : topK;
    const retrievedDocs = await this.retrieve(userQuery, candidateCount);

    console.log('[RAG Service] Retrieved', retrievedDocs.length, 'candidate documents');

    // Step 2: Rerank with cross-encoder for improved accuracy
    let finalDocs = retrievedDocs;
    if (this.useReranker && retrievedDocs.length > 0) {
      finalDocs = await this.rerankDocuments(userQuery, retrievedDocs, topK);
      console.log('[RAG Service] Reranked to top', finalDocs.length, 'documents');
    }

    if (finalDocs.length > 0) {
      console.log('[RAG Service] Top match:', finalDocs[0].name);
    }

    // Build result object
    const result = {
      retrievedDocs: finalDocs,
      contexts: finalDocs.map(doc => {
        if (doc.type === 'planet') {
          return {
            name: `${doc.data.name} (${doc.nameVi})`,
            description: doc.text,
            source: 'Local RAG Database',
            data: doc.data
          };
        } else {
          return {
            name: doc.name,
            description: doc.data.description,
            source: 'Local RAG Knowledge Base'
          };
        }
      })
    };

    // Save to cache before returning
    this.queryCache.set(cacheKey, result);
    console.log('[RAG Service] Result cached for future queries');

    return result;
  }
}

// Export singleton instance
const ragService = new RAGService();
export default ragService;
