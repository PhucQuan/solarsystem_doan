import { motion, AnimatePresence } from 'framer-motion';
import { X, Orbit, Calendar, Thermometer, Weight, Satellite, Globe, Layers, Sparkles, TrendingUp } from 'lucide-react';
import { useState } from 'react';

// High-quality planet images (NASA/ESA)
const PLANET_IMAGES = {
    Sun: '/textures/sun.jpg',
    Mercury: '/textures/mercury.jpg',
    Venus: '/textures/venus.jpg',
    Earth: '/textures/earth.jpg',
    Mars: '/textures/mars.jpg',
    Jupiter: '/textures/jupiter.jpg',
    Saturn: '/textures/saturn.jpg',
    Uranus: '/textures/uranus.jpg',
    Neptune: '/textures/neptune.jpg',
};

// Rich data cho mỗi hành tinh
const PLANET_DETAILS = {
    Mercury: {
        type: 'Terrestrial Planet',
        yearLength: '88 ngày Trái Đất',
        distanceFromSun: '57.9 triệu km',
        composition: { 'Iron': '70%', 'Silicate rock': '30%' },
        facts: [
            'Hành tinh nhỏ nhất trong hệ Mặt Trời',
            'Nhiệt độ chênh lệch 600°C giữa ngày và đêm',
            'Không có khí quyển để giữ nhiệt',
            'Là hành tinh gần Mặt Trời nhất'
        ]
    },
    Venus: {
        type: 'Terrestrial Planet',
        yearLength: '225 ngày Trái Đất',
        distanceFromSun: '108.2 triệu km',
        composition: { 'CO₂': '96.5%', 'N₂': '3.5%' },
        facts: [
            'Nóng nhất trong hệ Mặt Trời (464°C)',
            'Quay ngược chiều so với hầu hết hành tinh',
            'Một ngày dài hơn một năm',
            'Mưa axit sulfuric trong khí quyển'
        ]
    },
    Earth: {
        type: 'Terrestrial Planet',
        yearLength: '365.25 ngày',
        distanceFromSun: '149.6 triệu km (1 AU)',
        composition: { 'N₂': '78%', 'O₂': '21%', 'Khác': '1%' },
        facts: [
            'Hành tinh duy nhất có sự sống',
            '71% bề mặt là nước',
            'Có từ trường bảo vệ khỏi bức xạ',
            'Mặt Trăng giúp ổn định trục quay'
        ]
    },
    Mars: {
        type: 'Terrestrial Planet',
        yearLength: '687 ngày Trái Đất',
        distanceFromSun: '227.9 triệu km',
        composition: { 'CO₂': '95%', 'N₂': '3%', 'Ar': '1.6%' },
        facts: [
            'Có núi Olympus Mons - cao nhất hệ Mặt Trời (25km)',
            'Có bằng chứng về nước lỏng trong quá khứ',
            'Màu đỏ từ oxit sắt (gỉ sắt)',
            'NASA đang khám phá bằng rover Perseverance'
        ]
    },
    Jupiter: {
        type: 'Gas Giant',
        yearLength: '11.9 năm Trái Đất',
        distanceFromSun: '778.5 triệu km',
        composition: { 'H₂': '90%', 'He': '10%' },
        facts: [
            'Lớn nhất trong hệ Mặt Trời',
            'Vết Đỏ Lớn - cơn bão tồn tại 300+ năm',
            'Có 95 vệ tinh đã biết',
            'Bảo vệ Trái Đất khỏi tiểu hành tinh'
        ]
    },
    Saturn: {
        type: 'Gas Giant',
        yearLength: '29.5 năm Trái Đất',
        distanceFromSun: '1.43 tỷ km',
        composition: { 'H₂': '96%', 'He': '3%', 'CH₄': '0.4%' },
        facts: [
            'Vành đai đẹp nhất hệ Mặt Trời',
            'Có 146 vệ tinh - nhiều nhất',
            'Titan có bầu khí quyển dày hơn Trái Đất',
            'Nhẹ hơn nước - có thể nổi!'
        ]
    },
    Uranus: {
        type: 'Ice Giant',
        yearLength: '84 năm Trái Đất',
        distanceFromSun: '2.87 tỷ km',
        composition: { 'H₂': '83%', 'He': '15%', 'CH₄': '2.3%' },
        facts: [
            'Quay nghiêng 98° - gần như nằm ngang',
            'Lạnh nhất -224°C',
            'Mùa kéo dài 21 năm Trái Đất',
            'Màu xanh cyan từ methane'
        ]
    },
    Neptune: {
        type: 'Ice Giant',
        yearLength: '164.8 năm Trái Đất',
        distanceFromSun: '4.5 tỷ km',
        composition: { 'H₂': '80%', 'He': '19%', 'CH₄': '1.5%' },
        facts: [
            'Xa Mặt Trời nhất',
            'Gió mạnh nhất - 2,100 km/h',
            'Được phát hiện bằng toán học',
            'Triton quay ngược chiều'
        ]
    },
    Sun: {
        type: 'Star (G-type)',
        yearLength: 'N/A',
        distanceFromSun: '0 km (Trung tâm)',
        composition: { 'H': '73%', 'He': '25%', 'Khác': '2%' },
        facts: [
            'Chiếm 99.86% khối lượng hệ Mặt Trời',
            'Có thể chứa 1.3 triệu Trái Đất',
            'Nhiệt độ lõi: 15 triệu °C',
            'Ánh sáng mất 8 phút 20s đến Trái Đất'
        ]
    }
};

export default function EnhancedPlanetPanel({
    planet,
    planetData,
    loading,
    onClose
}) {
    const [activeTab, setActiveTab] = useState('overview');

    if (!planet) return null;

    const details = PLANET_DETAILS[planet.name] || {};
    const planetImage = PLANET_IMAGES[planet.name] || planet.data.texture;

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0, x: -100 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -100 }}
                transition={{ type: 'spring', damping: 25 }}
                style={{
                    position: 'fixed',
                    bottom: '20px',
                    left: '20px',
                    width: '480px',
                    maxHeight: '85vh',
                    background: 'linear-gradient(135deg, rgba(0, 0, 0, 0.98) 0%, rgba(10, 10, 20, 0.98) 100%)',
                    backdropFilter: 'blur(40px)',
                    border: `2px solid ${planet.data.color}60`,
                    borderRadius: '24px',
                    color: '#fff',
                    zIndex: 100,
                    boxShadow: `0 25px 80px ${planet.data.color}30, 0 0 120px ${planet.data.color}15`,
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column'
                }}
            >
                {/* Header với ảnh planet */}
                <div style={{
                    position: 'relative',
                    height: '220px',
                    overflow: 'hidden'
                }}>
                    {/* Planet Image Background */}
                    <div style={{
                        position: 'absolute',
                        inset: 0,
                        background: `url(${planetImage})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        filter: 'blur(20px)',
                        opacity: 0.3,
                        transform: 'scale(1.2)'
                    }} />

                    {/* Gradient Overlay */}
                    <div style={{
                        position: 'absolute',
                        inset: 0,
                        background: `linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.9) 100%)`
                    }} />

                    {/* Planet Image */}
                    <motion.img
                        src={planetImage}
                        alt={planet.name}
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.5 }}
                        style={{
                            position: 'absolute',
                            left: '30px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            width: '140px',
                            height: '140px',
                            borderRadius: '50%',
                            border: `3px solid ${planet.data.color}80`,
                            boxShadow: `0 0 60px ${planet.data.color}60, inset 0 0 30px rgba(0,0,0,0.5)`,
                            objectFit: 'cover'
                        }}
                    />

                    {/* Planet Name & Type */}
                    <div style={{
                        position: 'absolute',
                        right: '24px',
                        bottom: '24px',
                        textAlign: 'right'
                    }}>
                        <h2 style={{
                            margin: '0 0 8px 0',
                            fontSize: '42px',
                            background: `linear-gradient(135deg, ${planet.data.color} 0%, #fff 100%)`,
                            WebkitBackgroundClip: 'text',
                            WebkitTextFillColor: 'transparent',
                            fontFamily: "'Orbitron', sans-serif",
                            fontWeight: '900',
                            textShadow: `0 0 40px ${planet.data.color}80`
                        }}>
                            {planet.name}
                        </h2>
                        <p style={{
                            margin: 0,
                            color: planet.data.color,
                            fontSize: '13px',
                            textTransform: 'uppercase',
                            letterSpacing: '2px',
                            fontWeight: '600'
                        }}>
                            {details.type}
                        </p>
                    </div>

                    {/* Close Button */}
                    <motion.button
                        whileHover={{ scale: 1.1, rotate: 90 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={onClose}
                        style={{
                            position: 'absolute',
                            top: '16px',
                            right: '16px',
                            background: 'rgba(0, 0, 0, 0.6)',
                            backdropFilter: 'blur(10px)',
                            border: '1px solid rgba(255,255,255,0.2)',
                            borderRadius: '50%',
                            width: '40px',
                            height: '40px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            zIndex: 10
                        }}
                    >
                        <X size={20} color="#fff" />
                    </motion.button>
                </div>

                {/* Tabs */}
                <div style={{
                    display: 'flex',
                    gap: '8px',
                    padding: '16px 20px 0',
                    borderBottom: '1px solid rgba(255,255,255,0.1)'
                }}>
                    <Tab active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} label="Tổng Quan" />
                    <Tab active={activeTab === 'composition'} onClick={() => setActiveTab('composition')} label="Thành Phần" />
                    <Tab active={activeTab === 'facts'} onClick={() => setActiveTab('facts')} label="Sự Kiện" />
                </div>

                {/* Content */}
                <div style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '20px',
                    scrollbarWidth: 'thin',
                    scrollbarColor: `${planet.data.color}40 transparent`
                }}>
                    <AnimatePresence mode="wait">
                        {activeTab === 'overview' && (
                            <OverviewTab
                                key="overview"
                                planet={planet}
                                planetData={planetData}
                                details={details}
                                loading={loading}
                            />
                        )}
                        {activeTab === 'composition' && (
                            <CompositionTab
                                key="composition"
                                planet={planet}
                                details={details}
                            />
                        )}
                        {activeTab === 'facts' && (
                            <FactsTab
                                key="facts"
                                planet={planet}
                                details={details}
                            />
                        )}
                    </AnimatePresence>
                </div>
            </motion.div>
        </AnimatePresence>
    );
}

// Tab Component
function Tab({ active, onClick, label }) {
    return (
        <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onClick}
            style={{
                padding: '10px 20px',
                background: active ? 'rgba(255,255,255,0.1)' : 'transparent',
                border: 'none',
                borderBottom: active ? '2px solid #667eea' : '2px solid transparent',
                color: active ? '#fff' : '#888',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                textTransform: 'uppercase',
                letterSpacing: '1px'
            }}
        >
            {label}
        </motion.button>
    );
}

// Overview Tab
function OverviewTab({ planet, planetData, details, loading }) {
    if (loading) {
        return (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
                <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                    style={{
                        width: '60px',
                        height: '60px',
                        border: `4px solid ${planet.data.color}20`,
                        borderTop: `4px solid ${planet.data.color}`,
                        borderRadius: '50%',
                        margin: '0 auto 16px'
                    }}
                />
                <p style={{ color: '#888' }}>Đang tải dữ liệu...</p>
            </div>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
        >
            {/* Quick Stats Grid */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
                marginBottom: '20px'
            }}>
                <StatCard
                    icon={<Orbit size={16} />}
                    label="Năm"
                    value={details.yearLength}
                    color={planet.data.color}
                />
                <StatCard
                    icon={<Globe size={16} />}
                    label="Từ Mặt Trời"
                    value={details.distanceFromSun}
                    color={planet.data.color}
                />
                <StatCard
                    icon={<Weight size={16} />}
                    label="Đường kính"
                    value={planetData?.meanRadius ? `${(planetData.meanRadius * 2).toLocaleString()} km` : planet.data.size + ' units'}
                    color={planet.data.color}
                />
                <StatCard
                    icon={<Thermometer size={16} />}
                    label="Nhiệt độ TB"
                    value={planetData?.avgTemp ? `${(planetData.avgTemp - 273).toFixed(0)}°C` : 'N/A'}
                    color={planet.data.color}
                />
            </div>

            {/* Moons */}
            {planetData?.moons !== undefined && (
                <motion.div
                    whileHover={{ scale: 1.02 }}
                    style={{
                        background: `linear-gradient(135deg, ${planet.data.color}20 0%, ${planet.data.color}05 100%)`,
                        padding: '20px',
                        borderRadius: '16px',
                        border: `1px solid ${planet.data.color}30`,
                        marginBottom: '16px'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                        <Satellite size={20} color={planet.data.color} />
                        <span style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                            Vệ tinh tự nhiên
                        </span>
                    </div>
                    <p style={{
                        margin: '0',
                        fontSize: '36px',
                        fontWeight: 'bold',
                        color: planet.data.color,
                        fontFamily: "'Orbitron', sans-serif"
                    }}>
                        {planetData.moons}
                    </p>
                </motion.div>
            )}

            {/* Gravity */}
            {planetData?.gravity && (
                <div style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'between', marginBottom: '8px' }}>
                        <span style={{ color: '#888', fontSize: '12px' }}>Trọng lực</span>
                        <span style={{ color: planet.data.color, fontSize: '14px', fontWeight: 'bold' }}>
                            {planetData.gravity} m/s²
                        </span>
                    </div>
                    <div style={{
                        width: '100%',
                        height: '8px',
                        background: 'rgba(255,255,255,0.05)',
                        borderRadius: '4px',
                        overflow: 'hidden'
                    }}>
                        <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min((planetData.gravity / 25) * 100, 100)}%` }}
                            transition={{ duration: 1, delay: 0.2 }}
                            style={{
                                height: '100%',
                                background: `linear-gradient(90deg, ${planet.data.color} 0%, ${planet.data.color}80 100%)`,
                                borderRadius: '4px'
                            }}
                        />
                    </div>
                </div>
            )}
        </motion.div>
    );
}

// Composition Tab
function CompositionTab({ planet, details }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
        >
            <div style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                    <Layers size={20} color={planet.data.color} />
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
                        Thành phần khí quyển / Cấu tạo
                    </h3>
                </div>

                {details.composition && Object.entries(details.composition).map(([element, percentage], idx) => (
                    <motion.div
                        key={element}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.1 }}
                        style={{ marginBottom: '16px' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                            <span style={{ color: '#ccc', fontSize: '14px', fontWeight: '500' }}>{element}</span>
                            <span style={{ color: planet.data.color, fontSize: '14px', fontWeight: 'bold' }}>
                                {percentage}
                            </span>
                        </div>
                        <div style={{
                            width: '100%',
                            height: '10px',
                            background: 'rgba(255,255,255,0.05)',
                            borderRadius: '5px',
                            overflow: 'hidden'
                        }}>
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: percentage }}
                                transition={{ duration: 0.8, delay: idx * 0.1 }}
                                style={{
                                    height: '100%',
                                    background: `linear-gradient(90deg, ${planet.data.color} 0%, ${planet.data.color}60 100%)`,
                                    borderRadius: '5px'
                                }}
                            />
                        </div>
                    </motion.div>
                ))}
            </div>
        </motion.div>
    );
}

// Facts Tab
function FactsTab({ planet, details }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
                <Sparkles size={20} color={planet.data.color} />
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
                    Thông tin thú vị
                </h3>
            </div>

            {details.facts && details.facts.map((fact, idx) => (
                <motion.div
                    key={idx}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.1 }}
                    whileHover={{ x: 4 }}
                    style={{
                        background: 'rgba(255,255,255,0.03)',
                        padding: '16px',
                        borderRadius: '12px',
                        marginBottom: '12px',
                        borderLeft: `3px solid ${planet.data.color}`,
                        cursor: 'default'
                    }}
                >
                    <div style={{ display: 'flex', gap: '12px' }}>
                        <span style={{
                            color: planet.data.color,
                            fontSize: '20px',
                            fontWeight: 'bold',
                            fontFamily: "'Orbitron', sans-serif",
                            minWidth: '24px'
                        }}>
                            {idx + 1}
                        </span>
                        <p style={{
                            margin: 0,
                            color: '#ccc',
                            fontSize: '14px',
                            lineHeight: '1.6'
                        }}>
                            {fact}
                        </p>
                    </div>
                </motion.div>
            ))}
        </motion.div>
    );
}

// Stat Card Component
function StatCard({ icon, label, value, color }) {
    return (
        <motion.div
            whileHover={{ scale: 1.05, y: -2 }}
            style={{
                background: 'rgba(255,255,255,0.03)',
                padding: '14px',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.05)'
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <span style={{ color }}>{icon}</span>
                <span style={{ color: '#888', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                    {label}
                </span>
            </div>
            <p style={{
                margin: '0',
                fontSize: '13px',
                fontWeight: 'bold',
                color: '#fff'
            }}>
                {value}
            </p>
        </motion.div>
    );
}
