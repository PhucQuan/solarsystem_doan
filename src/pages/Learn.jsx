import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { LESSONS_DATA, getLessonById } from "../data/lessonsData";
import LoadingScreen from "../components/LoadingScreen";
import { BookOpen, Compass, Rocket, Star, ChevronRight, ExternalLink, Sparkles } from "lucide-react";

const API_BASE = "http://localhost:3001";

// Categories for Library tab
const CATEGORIES = ["All", "Science", "Planets", "Phenomena", "Featured"];

export default function Learn() {
    const [activeTab, setActiveTab] = useState("curriculum"); // 'curriculum' | 'library'
    const [articles, setArticles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedCategory, setSelectedCategory] = useState("All");
    const [selectedArticle, setSelectedArticle] = useState(null);
    const [selectedLesson, setSelectedLesson] = useState(null);
    const [lessonContent, setLessonContent] = useState(null);
    const [lessonLoading, setLessonLoading] = useState(false);
    const navigate = useNavigate();

    // Fetch articles for Library tab
    useEffect(() => {
        fetch(`${API_BASE}/api/articles`)
            .then((res) => res.json())
            .then((data) => {
                setArticles(data);
                setLoading(false);
            })
            .catch((err) => {
                console.error("Failed to load articles:", err);
                setLoading(false);
            });
    }, []);

    // Fetch Wikipedia content when lesson is selected
    const openLesson = useCallback(async (lesson) => {
        setSelectedLesson(lesson);
        setLessonLoading(true);
        setLessonContent(null);

        try {
            const res = await fetch(`${API_BASE}/api/wiki/${encodeURIComponent(lesson.wikiTopic)}`);
            const data = await res.json();
            setLessonContent(data);
        } catch (err) {
            console.error("Failed to fetch lesson content:", err);
            setLessonContent({ error: true, summary: "Không thể tải nội dung. Vui lòng thử lại sau." });
        } finally {
            setLessonLoading(false);
        }
    }, []);

    const closeLesson = useCallback(() => {
        setSelectedLesson(null);
        setLessonContent(null);
    }, []);

    const goTo3D = useCallback((target) => {
        navigate('/explore3d', { state: { focusTarget: target } });
    }, [navigate]);

    const filteredArticles = selectedCategory === "All"
        ? articles
        : articles.filter((a) => a.category === selectedCategory);

    if (loading && activeTab === 'library') return <LoadingScreen />;

    return (
        <div className="learn-page" style={{
            minHeight: "100vh",
            background: "linear-gradient(135deg, #000000 0%, #0a0a0f 50%, #000508 100%)",
            padding: "100px 20px 60px",
            position: "relative",
            overflow: "hidden"
        }}>
            {/* Animated background stars */}
            <div className="stars-bg" style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: "radial-gradient(ellipse at center, rgba(102, 126, 234, 0.1) 0%, transparent 70%)",
                pointerEvents: "none"
            }} />

            {/* Header */}
            <motion.header
                initial={{ opacity: 0, y: -30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                style={{ textAlign: "center", marginBottom: "40px", position: "relative", zIndex: 1 }}
            >
                <h1 style={{
                    fontSize: "clamp(2rem, 5vw, 3.5rem)",
                    fontWeight: "800",
                    color: "#fff",
                    marginBottom: "16px"
                }}>
                    Khám Phá Vũ Trụ
                </h1>
                <p style={{ color: "#a0aec0", fontSize: "1.15rem", maxWidth: "700px", margin: "0 auto", lineHeight: 1.6 }}>
                    Hành trình từ những bước đầu tiên đến những bí ẩn xa xôi nhất
                </p>
            </motion.header>

            {/* Tab Navigation */}
            <div style={{
                display: "flex",
                justifyContent: "center",
                gap: "8px",
                marginBottom: "48px",
                position: "relative",
                zIndex: 1
            }}>
                <TabButton
                    active={activeTab === "curriculum"}
                    onClick={() => setActiveTab("curriculum")}
                    icon={<BookOpen size={18} />}
                    label="Lộ Trình Học"
                />
                <TabButton
                    active={activeTab === "library"}
                    onClick={() => setActiveTab("library")}
                    icon={<Compass size={18} />}
                    label="Thư Viện"
                />
            </div>

            {/* Content */}
            <div style={{ maxWidth: "1200px", margin: "0 auto", position: "relative", zIndex: 1 }}>
                <AnimatePresence mode="wait">
                    {activeTab === "curriculum" ? (
                        <CurriculumTab key="curriculum" onOpenLesson={openLesson} />
                    ) : (
                        <LibraryTab
                            key="library"
                            articles={filteredArticles}
                            categories={CATEGORIES}
                            selectedCategory={selectedCategory}
                            onCategoryChange={setSelectedCategory}
                            onArticleClick={setSelectedArticle}
                        />
                    )}
                </AnimatePresence>
            </div>

            {/* Lesson Modal */}
            <AnimatePresence>
                {selectedLesson && (
                    <LessonModal
                        lesson={selectedLesson}
                        content={lessonContent}
                        loading={lessonLoading}
                        onClose={closeLesson}
                        onExplore3D={goTo3D}
                    />
                )}
            </AnimatePresence>

            {/* Article Modal */}
            <AnimatePresence>
                {selectedArticle && (
                    <ArticleModal
                        article={selectedArticle}
                        onClose={() => setSelectedArticle(null)}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}

// Tab Button Component
function TabButton({ active, onClick, icon, label }) {
    return (
        <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onClick}
            style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "14px 28px",
                background: active
                    ? "linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
                    : "rgba(255, 255, 255, 0.05)",
                border: active ? "none" : "1px solid rgba(255, 255, 255, 0.1)",
                borderRadius: "50px",
                color: "#fff",
                fontSize: "15px",
                fontWeight: active ? "600" : "400",
                cursor: "pointer",
                backdropFilter: "blur(10px)",
                transition: "all 0.3s ease",
                boxShadow: active ? "0 8px 32px rgba(102, 126, 234, 0.3)" : "none"
            }}
        >
            {icon}
            {label}
        </motion.button>
    );
}

// Curriculum Tab Component
function CurriculumTab({ onOpenLesson }) {
    return (
        <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.3 }}
        >
            {LESSONS_DATA.map((level, levelIndex) => (
                <motion.section
                    key={level.id}
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: levelIndex * 0.1 }}
                    style={{ marginBottom: "48px" }}
                >
                    {/* Level Header */}
                    {/* Level Header - Premium Design */}
                    <div style={{
                        marginBottom: "40px",
                        position: "relative",
                        paddingBottom: "20px"
                    }}>
                        <div style={{
                            position: "absolute",
                            top: "-40px",
                            left: "-10px",
                            fontSize: "8rem",
                            fontWeight: "900",
                            color: level.color,
                            opacity: 0.1,
                            pointerEvents: "none",
                            fontFamily: "Arial, sans-serif" // Ensure simple bold font for the number
                        }}>
                            0{levelIndex + 1}
                        </div>

                        <div style={{ position: "relative", zIndex: 1, paddingLeft: "20px" }}>
                            <div style={{
                                display: "inline-block",
                                color: level.color,
                                fontWeight: "700",
                                letterSpacing: "2px",
                                textTransform: "uppercase",
                                fontSize: "0.9rem",
                                marginBottom: "8px"
                            }}>
                                Level {levelIndex + 1}
                            </div>
                            <h2 style={{
                                color: "#fff",
                                fontSize: "2.4rem",
                                fontWeight: "700",
                                margin: "0 0 12px 0",
                                display: "flex",
                                alignItems: "center",
                                gap: "16px"
                            }}>
                                {level.title.split(':')[1] || level.title}
                            </h2>
                            <p style={{
                                color: "#94a3b8",
                                fontSize: "1.1rem",
                                margin: 0,
                                lineHeight: 1.6,
                                maxWidth: "600px"
                            }}>
                                {level.description}
                            </p>
                        </div>

                        {/* Decorative Line */}
                        <div style={{
                            position: "absolute",
                            bottom: 0,
                            left: "20px",
                            right: 0,
                            height: "1px",
                            background: `linear-gradient(90deg, ${level.color} 0%, transparent 100%)`,
                            opacity: 0.5
                        }} />
                    </div>

                    {/* Lessons Grid */}
                    <div style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                        gap: "20px"
                    }}>
                        {level.lessons.map((lesson, lessonIndex) => (
                            <LessonCard
                                key={lesson.id}
                                lesson={lesson}
                                color={level.color}
                                index={lessonIndex}
                                onClick={() => onOpenLesson(lesson)}
                            />
                        ))}
                    </div>
                </motion.section>
            ))}
        </motion.div>
    );
}

// Lesson Card Component (Premium Design)
function LessonCard({ lesson, color, index, onClick }) {
    const [isHovered, setIsHovered] = useState(false);

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            whileHover={{ y: -6, transition: { duration: 0.2 } }}
            onHoverStart={() => setIsHovered(true)}
            onHoverEnd={() => setIsHovered(false)}
            onClick={onClick}
            style={{
                background: "rgba(255, 255, 255, 0.03)",
                backdropFilter: "blur(20px)",
                borderRadius: "20px",
                overflow: "hidden",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                cursor: "pointer",
                transformStyle: "preserve-3d",
                perspective: "1000px"
            }}
        >
            {/* Thumbnail */}
            <div style={{ position: "relative", height: "160px", overflow: "hidden" }}>
                <motion.img
                    src={lesson.thumbnail}
                    alt={lesson.title}
                    animate={{ scale: isHovered ? 1.1 : 1 }}
                    transition={{ duration: 0.4 }}
                    style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover"
                    }}
                />
                <div style={{
                    position: "absolute",
                    inset: 0,
                    background: `linear-gradient(to top, rgba(10,14,39,0.9) 0%, transparent 60%)`
                }} />

                {/* Duration Badge */}
                <div style={{
                    position: "absolute",
                    top: "12px",
                    right: "12px",
                    background: "rgba(0,0,0,0.6)",
                    backdropFilter: "blur(8px)",
                    padding: "6px 12px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px"
                }}>
                    <BookOpen size={12} />
                    {lesson.duration}
                </div>

                {/* 3D Badge */}
                {lesson.related3D && (
                    <motion.div
                        animate={{ scale: isHovered ? 1.1 : 1 }}
                        style={{
                            position: "absolute",
                            bottom: "12px",
                            left: "12px",
                            background: `linear-gradient(135deg, ${color} 0%, ${color}99 100%)`,
                            padding: "6px 12px",
                            borderRadius: "20px",
                            fontSize: "11px",
                            fontWeight: "600",
                            color: "#fff",
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                            boxShadow: `0 4px 15px ${color}40`
                        }}
                    >
                        <Rocket size={12} />
                        Có mô hình 3D
                    </motion.div>
                )}
            </div>

            {/* Content */}
            <div style={{ padding: "20px" }}>
                <h3 style={{
                    color: "#fff",
                    fontSize: "1.1rem",
                    fontWeight: "600",
                    marginBottom: "8px",
                    lineHeight: "1.4"
                }}>
                    {lesson.title}
                </h3>
                <p style={{
                    color: "#8892b0",
                    fontSize: "0.9rem",
                    lineHeight: "1.5",
                    marginBottom: "16px"
                }}>
                    {lesson.summary}
                </p>

                {/* CTA */}
                <motion.div
                    animate={{ x: isHovered ? 8 : 0 }}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        color: color,
                        fontSize: "0.9rem",
                        fontWeight: "600"
                    }}
                >
                    Bắt đầu học <ChevronRight size={16} />
                </motion.div>
            </div>
        </motion.div>
    );
}

// Lesson Modal (Interactive Story Mode)
function LessonModal({ lesson, content, loading, onClose, onExplore3D }) {
    const lessonMeta = getLessonById(lesson.id);
    const [mode, setMode] = useState("story"); // 'story' | 'read'

    return (
        <div style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.95)",
            backdropFilter: "blur(20px)",
            zIndex: 1000,
            display: "flex",
            flexDirection: "column"
        }}>
            {/* Toolbar */}
            <div style={{
                padding: "20px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid rgba(255,255,255,0.1)",
                background: "rgba(0,0,0,0.4)"
            }}>
                <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                    <button
                        onClick={onClose}
                        style={{
                            background: "transparent",
                            border: "none",
                            color: "#fff",
                            cursor: "pointer",
                            padding: "8px",
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            fontSize: "1rem",
                            opacity: 0.8
                        }}
                    >
                        ✕ Đóng
                    </button>

                    <div style={{ width: "1px", height: "24px", background: "rgba(255,255,255,0.2)" }} />

                    <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#fff" }}>
                        {lesson.title}
                    </h3>
                </div>

                <div style={{ display: "flex", gap: "8px" }}>
                    <button
                        onClick={() => setMode("story")}
                        style={{
                            padding: "8px 16px",
                            borderRadius: "20px",
                            border: "1px solid",
                            borderColor: mode === "story" ? "#667eea" : "transparent",
                            background: mode === "story" ? "rgba(102, 126, 234, 0.2)" : "transparent",
                            color: mode === "story" ? "#fff" : "#94a3b8",
                            cursor: "pointer",
                            transition: "all 0.2s"
                        }}
                    >
                        ✨ Story Mode
                    </button>
                    <button
                        onClick={() => setMode("read")}
                        style={{
                            padding: "8px 16px",
                            borderRadius: "20px",
                            border: "1px solid",
                            borderColor: mode === "read" ? "#667eea" : "transparent",
                            background: mode === "read" ? "rgba(102, 126, 234, 0.2)" : "transparent",
                            color: mode === "read" ? "#fff" : "#94a3b8",
                            cursor: "pointer",
                            transition: "all 0.2s"
                        }}
                    >
                        📄 Đọc chi tiết
                    </button>
                </div>
            </div>

            {/* Main Content Area */}
            <div style={{ flex: 1, overflow: "hidden", position: "relative" }}>
                {loading ? (
                    <div style={{
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "20px"
                    }}>
                        <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                            style={{ fontSize: "50px" }}
                        >
                            🪐
                        </motion.div>
                        <p style={{ color: "#94a3b8" }}>Đang tải kiến thức vũ trụ...</p>
                    </div>
                ) : content?.error ? (
                    <div style={{ padding: "40px", textAlign: "center", color: "#f87171" }}>
                        {content.summary}
                    </div>
                ) : (
                    <>
                        {mode === "story" ? (
                            <StoryView
                                lesson={lesson}
                                content={content}
                                onExplore3D={onExplore3D}
                            />
                        ) : (
                            <ReadView
                                lesson={lesson}
                                content={content}
                                onExplore3D={onExplore3D}
                            />
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

// Interactive Story Slide View (Micro-Learning Approach)
function StoryView({ lesson, content, onExplore3D }) {
    const [currentSlide, setCurrentSlide] = useState(0);
    const [slides, setSlides] = useState([]);

    // Process content into slides
    useEffect(() => {
        if (!content?.summary) return;

        // Helper to split text into "tweet-sized" chunks (approx 150-180 chars)
        const createChunks = (text, maxLength) => {
            const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) || [text];
            const chunks = [];
            let currentChunk = "";

            sentences.forEach(sentence => {
                if ((currentChunk + sentence).length > maxLength && currentChunk.length > 20) {
                    chunks.push(currentChunk.trim());
                    currentChunk = sentence;
                } else {
                    currentChunk += sentence;
                }
            });
            if (currentChunk) chunks.push(currentChunk.trim());
            return chunks;
        };

        const rawText = content.summary;
        const paragraphs = rawText.split('\n').filter(p => p.trim().length > 0);
        const processedSlides = [];

        // Intro Slide
        const introText = paragraphs[0] || lesson.summary;
        const introChunks = createChunks(introText, 180);

        introChunks.forEach((chunk, idx) => {
            processedSlides.push({
                type: "intro",
                // Show title on all slides for context, maybe add (cont.)
                title: idx === 0 ? lesson.title : `${lesson.title} (tiếp)`,
                text: chunk,
                image: content.image || lesson.thumbnail
            });
        });

        // Content Slides
        paragraphs.slice(1).forEach((para) => {
            const chunks = createChunks(para, 200);
            chunks.forEach(chunk => {
                processedSlides.push({
                    type: "content",
                    title: "Kiến thức thú vị",
                    text: chunk,
                    image: null
                });
            });
        });

        // 3D Call to Action Slide
        if (lesson.related3D) {
            processedSlides.push({
                type: "cta",
                title: "Trải nghiệm thực tế",
                text: `Bạn đã học xong lý thuyết! Bây giờ hãy cùng khám phá ${lesson.related3D.label} trong không gian 3D nhé.`,
                action: lesson.related3D
            });
        }

        setSlides(processedSlides);
    }, [content, lesson]);

    const nextSlide = () => {
        if (currentSlide < slides.length - 1) setCurrentSlide(prev => prev + 1);
    };

    const prevSlide = () => {
        if (currentSlide > 0) setCurrentSlide(prev => prev - 1);
    };

    const slide = slides[currentSlide];

    if (!slide) return null;

    return (
        <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
            <div style={{ maxWidth: "1000px", width: "100%", height: "85%", display: "flex", alignItems: "center", gap: "40px" }}>

                {/* Visual Side (Left) */}
                <motion.div
                    key={`img-${currentSlide}`}
                    initial={{ opacity: 0, x: -50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.5 }}
                    style={{
                        flex: 1,
                        height: "100%",
                        borderRadius: "24px",
                        overflow: "hidden",
                        position: "relative",
                        boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
                        background: "#0f172a"
                    }}
                >
                    {slide.type === "intro" || (slide.image && slide.type !== 'cta') ? (
                        <img
                            src={slide.image || lesson.thumbnail}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            alt="Slide visual"
                        />
                    ) : slide.type === "cta" ? (
                        <div style={{
                            width: "100%",
                            height: "100%",
                            background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "20px"
                        }}>
                            <Rocket size={100} color="#a5b4fc" style={{ filter: "drop-shadow(0 0 20px #667eea)" }} />
                        </div>
                    ) : (
                        <div style={{
                            width: "100%",
                            height: "100%",
                            background: `linear-gradient(${135 + currentSlide * 45}deg, #0f172a 0%, #1e293b 100%)`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center"
                        }}>
                            <span style={{ fontSize: "100px", opacity: 0.2 }}>✨</span>
                        </div>
                    )}
                </motion.div>

                {/* Content Side (Right) */}
                <motion.div
                    key={`text-${currentSlide}`}
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.5, delay: 0.2 }}
                    style={{
                        flex: 1,
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        minHeight: 0 // Crucial for flex scrolling
                    }}
                >
                    <div style={{
                        background: "rgba(255,255,255,0.05)",
                        backdropFilter: "blur(10px)",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: "24px",
                        padding: "32px",
                        position: "relative",
                        display: "flex",
                        flexDirection: "column",
                        height: "100%",
                        boxSizing: "border-box",
                        overflow: "hidden"
                    }}>
                        <span style={{
                            position: "absolute",
                            top: "20px",
                            right: "20px",
                            color: "#667eea",
                            fontWeight: "bold",
                            fontSize: "4rem",
                            opacity: 0.05
                        }}>
                            {currentSlide + 1}
                        </span>

                        <h2 style={{ fontSize: "1.8rem", marginBottom: "20px", lineHeight: 1.2, flexShrink: 0 }}>
                            {slide.title || "Bạn có biết?"}
                        </h2>

                        {/* Scrollable Text Area */}
                        <div style={{
                            flex: 1,
                            overflowY: "auto",
                            marginBottom: "20px",
                            paddingRight: "10px",
                            scrollbarWidth: "thin",
                            scrollbarColor: "rgba(102, 126, 234, 0.5) rgba(255,255,255,0.05)"
                        }}>
                            <p style={{
                                fontSize: "1.25rem",
                                lineHeight: 1.6,
                                color: "#e2e8f0",
                                marginTop: 0
                            }}>
                                {slide.text}
                            </p>

                            {slide.type === "cta" && (
                                <motion.button
                                    whileHover={{ scale: 1.05 }}
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => onExplore3D(slide.action.target)}
                                    style={{
                                        marginTop: "20px",
                                        padding: "16px 32px",
                                        background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                                        border: "none",
                                        borderRadius: "16px",
                                        color: "#fff",
                                        fontSize: "1.2rem",
                                        fontWeight: "bold",
                                        cursor: "pointer",
                                        boxShadow: "0 10px 30px rgba(102, 126, 234, 0.4)",
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "12px",
                                        width: "fit-content"
                                    }}
                                >
                                    <Rocket size={24} />
                                    Bay vào không gian
                                </motion.button>
                            )}
                        </div>

                        {/* Navigation Controls Fixed Bottom */}
                        <div style={{
                            display: "flex",
                            gap: "16px",
                            flexShrink: 0,
                            marginTop: "auto",
                            paddingTop: "16px",
                            borderTop: "1px solid rgba(255,255,255,0.1)"
                        }}>
                            <button
                                onClick={prevSlide}
                                disabled={currentSlide === 0}
                                style={{
                                    flex: 1,
                                    padding: "16px",
                                    borderRadius: "12px",
                                    border: "1px solid rgba(255,255,255,0.1)",
                                    background: "rgba(255,255,255,0.05)",
                                    color: "#fff",
                                    cursor: currentSlide === 0 ? "not-allowed" : "pointer",
                                    opacity: currentSlide === 0 ? 0.5 : 1,
                                    transition: "all 0.3s"
                                }}
                            >
                                ← Trước
                            </button>
                            <button
                                onClick={nextSlide}
                                disabled={currentSlide === slides.length - 1}
                                style={{
                                    flex: 1,
                                    padding: "16px",
                                    borderRadius: "12px",
                                    background: currentSlide === slides.length - 1
                                        ? "rgba(255,255,255,0.1)"
                                        : "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                                    border: "none",
                                    color: "#fff",
                                    cursor: currentSlide === slides.length - 1 ? "default" : "pointer",
                                    fontWeight: "bold",
                                    transition: "all 0.3s"
                                }}
                            >
                                {currentSlide === slides.length - 1 ? "Hoàn thành" : "Tiếp theo →"}
                            </button>
                        </div>
                    </div>

                    {/* Progress Dots */}
                    <div style={{ display: "flex", justifyContent: "center", gap: "8px", marginTop: "24px", flexShrink: 0 }}>
                        {slides.map((_, idx) => (
                            <div
                                key={idx}
                                style={{
                                    width: idx === currentSlide ? "24px" : "8px",
                                    height: "8px",
                                    borderRadius: "4px",
                                    background: idx === currentSlide ? "#667eea" : "rgba(255,255,255,0.2)",
                                    transition: "all 0.3s"
                                }}
                            />
                        ))}
                    </div>

                </motion.div>
            </div>
        </div>
    );
}

// Read View (The original text-heavy view, preserved for detail reading)
function ReadView({ lesson, content, onExplore3D }) {
    return (
        <div style={{
            maxWidth: "800px",
            margin: "0 auto",
            padding: "40px",
            overflowY: "auto",
            height: "100%",
            paddingBottom: "100px"
        }}>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                <h1 style={{ fontSize: "2.5rem", color: "#fff", marginBottom: "32px", lineHeight: 1.2 }}>
                    {content?.title || lesson.title}
                </h1>

                {content?.summary?.split('\n').map((para, idx) => (
                    para.trim() && (
                        <p key={idx} style={{
                            fontSize: "1.1rem",
                            color: "#cbd5e1",
                            marginBottom: "20px",
                            lineHeight: 1.8,
                            textAlign: "justify"
                        }}>
                            {para}
                        </p>
                    )
                ))}

                {content?.url && (
                    <a
                        href={content.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            display: "inline-block",
                            marginTop: "20px",
                            color: "#667eea",
                            textDecoration: "underline"
                        }}
                    >
                        Nguồn: Wikipedia
                    </a>
                )}
            </motion.div>
        </div>
    );
}

// Library Tab Component
function LibraryTab({ articles, categories, selectedCategory, onCategoryChange, onArticleClick }) {
    return (
        <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
        >
            {/* Category Filter */}
            <div style={{
                display: "flex",
                justifyContent: "center",
                gap: "10px",
                marginBottom: "36px",
                flexWrap: "wrap"
            }}>
                {categories.map((cat) => (
                    <motion.button
                        key={cat}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => onCategoryChange(cat)}
                        style={{
                            padding: "10px 20px",
                            background: selectedCategory === cat
                                ? "linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
                                : "rgba(255, 255, 255, 0.05)",
                            border: selectedCategory === cat ? "none" : "1px solid rgba(255, 255, 255, 0.1)",
                            borderRadius: "25px",
                            color: "#fff",
                            fontSize: "14px",
                            cursor: "pointer",
                            transition: "all 0.3s ease"
                        }}
                    >
                        {cat}
                    </motion.button>
                ))}
            </div>

            {/* Articles Grid */}
            <motion.div
                layout
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                    gap: "24px"
                }}
            >
                <AnimatePresence mode="popLayout">
                    {articles.map((article) => (
                        <ArticleCard
                            key={article.id}
                            article={article}
                            onClick={() => onArticleClick(article)}
                        />
                    ))}
                </AnimatePresence>
            </motion.div>

            {articles.length === 0 && (
                <div style={{ textAlign: "center", padding: "60px", color: "#64748b" }}>
                    <Star size={48} style={{ marginBottom: "16px", opacity: 0.5 }} />
                    <p>Không có bài viết nào trong danh mục này.</p>
                </div>
            )}
        </motion.div>
    );
}

// Article Card Component
function ArticleCard({ article, onClick }) {
    const [isHovered, setIsHovered] = useState(false);

    return (
        <motion.article
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            whileHover={{ y: -8 }}
            onHoverStart={() => setIsHovered(true)}
            onHoverEnd={() => setIsHovered(false)}
            onClick={onClick}
            style={{
                background: "rgba(255, 255, 255, 0.03)",
                backdropFilter: "blur(10px)",
                borderRadius: "20px",
                overflow: "hidden",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                cursor: "pointer"
            }}
        >
            <div style={{ position: "relative", height: "200px", overflow: "hidden" }}>
                <motion.img
                    src={article.image}
                    alt={article.title}
                    animate={{ scale: isHovered ? 1.1 : 1 }}
                    transition={{ duration: 0.4 }}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
                <div style={{
                    position: "absolute",
                    top: "12px",
                    right: "12px",
                    background: "rgba(0, 0, 0, 0.6)",
                    backdropFilter: "blur(8px)",
                    padding: "6px 12px",
                    borderRadius: "6px",
                    color: "#fff",
                    fontSize: "12px",
                    fontWeight: "bold"
                }}>
                    {article.category}
                </div>
            </div>

            <div style={{ padding: "20px" }}>
                <h3 style={{ color: "#fff", fontSize: "1.15rem", marginBottom: "8px", lineHeight: "1.4" }}>
                    {article.title}
                </h3>
                <div style={{ display: "flex", gap: "12px", marginBottom: "12px", fontSize: "12px", color: "#64748b" }}>
                    <span>📅 {article.date}</span>
                    <span>⏱️ {article.readTime}</span>
                </div>
                <p style={{ color: "#94a3b8", fontSize: "14px", lineHeight: "1.6", marginBottom: "16px" }}>
                    {article.excerpt}
                </p>
                <motion.div
                    animate={{ x: isHovered ? 5 : 0 }}
                    style={{ color: "#667eea", fontSize: "14px", fontWeight: "600", display: "flex", alignItems: "center", gap: "4px" }}
                >
                    Đọc thêm <ChevronRight size={16} />
                </motion.div>
            </div>
        </motion.article>
    );
}

// Article Modal Component
function ArticleModal({ article, onClose }) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0, 0, 0, 0.9)",
                backdropFilter: "blur(10px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1000,
                padding: "20px"
            }}
        >
            <motion.div
                initial={{ scale: 0.9, y: 50 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 50 }}
                onClick={(e) => e.stopPropagation()}
                style={{
                    background: "rgba(15, 23, 42, 0.98)",
                    borderRadius: "24px",
                    maxWidth: "800px",
                    width: "100%",
                    maxHeight: "90vh",
                    overflowY: "auto",
                    border: "1px solid rgba(255, 255, 255, 0.1)"
                }}
            >
                <button
                    onClick={onClose}
                    style={{
                        position: "sticky",
                        top: "20px",
                        left: "calc(100% - 60px)",
                        background: "rgba(255, 255, 255, 0.1)",
                        border: "none",
                        borderRadius: "50%",
                        width: "44px",
                        height: "44px",
                        color: "#fff",
                        fontSize: "24px",
                        cursor: "pointer",
                        zIndex: 10,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center"
                    }}
                >
                    ×
                </button>

                <img
                    src={article.image}
                    alt={article.title}
                    style={{ width: "100%", height: "300px", objectFit: "cover", borderRadius: "24px 24px 0 0", marginTop: "-60px" }}
                />

                <div style={{ padding: "40px" }}>
                    <div style={{
                        display: "inline-block",
                        background: "rgba(102, 126, 234, 0.2)",
                        padding: "6px 14px",
                        borderRadius: "6px",
                        color: "#667eea",
                        fontSize: "12px",
                        fontWeight: "bold",
                        marginBottom: "16px"
                    }}>
                        {article.category}
                    </div>

                    <h1 style={{ color: "#fff", fontSize: "2rem", marginBottom: "16px", lineHeight: "1.3" }}>
                        {article.title}
                    </h1>

                    <div style={{ display: "flex", gap: "16px", marginBottom: "32px", fontSize: "14px", color: "#64748b" }}>
                        <span>📅 {article.date}</span>
                        <span>⏱️ {article.readTime}</span>
                    </div>

                    <div style={{ color: "#cbd5e1", fontSize: "1.05rem", lineHeight: "1.9", whiteSpace: "pre-line" }}>
                        {article.content}
                    </div>
                </div>
            </motion.div>
        </motion.div>
    );
}

