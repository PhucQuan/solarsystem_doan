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

    // Query cache for performance (1 hour TTL)
    this.queryCache = new NodeCache({
      stdTTL: 3600,           // Cache for 1 hour
      checkperiod: 600,       // Check for expired keys every 10 minutes
      useClones: false        // Don't clone data (faster but be careful with mutations)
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
  async rerankDocuments(query, documents, topK = 3) {
    if (!this.useReranker || !this.rerankerModel || documents.length === 0) {
      return documents.slice(0, topK);
    }

    try {
      console.log(`[RAG Service] Reranking ${documents.length} documents...`);

      // Score each document with the reranker
      const scored = await Promise.all(
        documents.map(async (doc) => {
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

  // Initialize the RAG system with local data
  async initialize() {
    if (this.initialized) return;

    try {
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

    // Check cache first
    const cacheKey = `${userQuery.toLowerCase().trim()}_${topK}`;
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
