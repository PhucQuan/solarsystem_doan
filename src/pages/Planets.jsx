import { useState, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PLANETS } from "../data/solarSystemData";

import Planet3D from "../components/Planet3D";

const categories = ["All", "Rocky Planets", "Gas Giants", "Ice Giants"];

export default function Planets() {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedPlanet, setSelectedPlanet] = useState(null);

  // Memoize filtered planets to prevent unnecessary re-calculations
  const filteredPlanets = useMemo(
    () => selectedCategory === "All"
      ? PLANETS
      : PLANETS.filter((p) => p.category === selectedCategory),
    [selectedCategory]
  );

  // Use useCallback to prevent unnecessary re-renders of child components
  const handleCategoryChange = useCallback((cat) => {
    setSelectedCategory(cat);
  }, []);

  const handlePlanetClick = useCallback((planet) => {
    setSelectedPlanet(planet);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedPlanet(null);
  }, []);

  return (
    <div style={{ minHeight: "100vh", background: "#000000", padding: "40px 20px" }}>
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        style={{ textAlign: "center", marginBottom: "40px" }}
      >
        <h1 style={{ fontSize: "48px", color: "#fff", marginBottom: "12px" }}>
          Planetary Dashboard
        </h1>
        <p style={{ color: "#888", fontSize: "18px" }}>
          Explore the wonders of our solar system
        </p>
      </motion.div>

      {/* Filter Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: "16px",
          marginBottom: "48px",
          flexWrap: "wrap",
        }}
      >
        {categories.map((cat) => (
          <motion.button
            key={cat}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleCategoryChange(cat)}
            style={{
              padding: "12px 24px",
              background:
                selectedCategory === cat
                  ? "linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
                  : "rgba(255, 255, 255, 0.1)",
              border: selectedCategory === cat ? "2px solid #667eea" : "2px solid transparent",
              borderRadius: "12px",
              color: "#fff",
              fontSize: "16px",
              cursor: "pointer",
              backdropFilter: "blur(10px)",
              transition: "all 0.3s ease",
            }}
          >
            {cat}
          </motion.button>
        ))}
      </div>

      {/* Planets Grid */}
      <motion.div
        layout
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: "32px",
          maxWidth: "1400px",
          margin: "0 auto",
        }}
      >
        <AnimatePresence mode="popLayout">
          {filteredPlanets.map((planet) => (
            <PlanetCard
              key={planet.id}
              planet={planet}
              onClick={() => handlePlanetClick(planet)}
            />
          ))}
        </AnimatePresence>
      </motion.div>

      {/* Modal */}
      <AnimatePresence>
        {selectedPlanet && (
          <PlanetModal
            planet={selectedPlanet}
            onClose={handleCloseModal}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function PlanetCard({ planet, onClick }) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      whileHover={{ y: -8 }}
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => setIsHovered(false)}
      onClick={onClick}
      style={{
        background: "rgba(255, 255, 255, 0.05)",
        backdropFilter: "blur(10px)",
        borderRadius: "20px",
        padding: "24px",
        border: `2px solid ${isHovered ? planet.color : "rgba(255, 255, 255, 0.1)"}`,
        cursor: "pointer",
        position: "relative",
        overflow: "hidden",
        transition: "all 0.3s ease",
      }}
    >
      {/* Glow Effect */}
      {isHovered && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.3 }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: `radial-gradient(circle at center, ${planet.color}, transparent)`,
            pointerEvents: "none",
          }}
        />
      )}

      {/* Planet Image */}
      <motion.div
        animate={{ y: isHovered ? -10 : [0, -5, 0] }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        style={{
          width: "180px",
          height: "180px",
          margin: "0 auto 20px",
          position: "relative",
        }}
      >
        <img
          src={planet.image}
          alt={planet.name}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            borderRadius: "50%",
            filter: "drop-shadow(0 0 20px " + planet.color + ")",
            transform: isHovered ? "scale(1.1)" : "scale(1)",
            transition: "transform 0.3s ease",
          }}
        />
      </motion.div>



      {/* Planet Info */}
      <h3
        style={{
          color: "#fff",
          fontSize: "24px",
          marginBottom: "8px",
          textAlign: "center",
        }}
      >
        {planet.name}
      </h3>
      <p
        style={{
          color: planet.color,
          fontSize: "14px",
          marginBottom: "16px",
          textAlign: "center",
        }}
      >
        {planet.type}
      </p>

      {/* Quick Stats */}
      <div style={{ display: "flex", justifyContent: "space-around", marginBottom: "16px" }}>
        <div style={{ textAlign: "center" }}>
          <p style={{ color: "#888", fontSize: "12px" }}>Đường kính</p>
          <p style={{ color: "#fff", fontSize: "14px", fontWeight: "bold" }}>
            {planet.diameter}
          </p>
        </div>
        <div style={{ textAlign: "center" }}>
          <p style={{ color: "#888", fontSize: "12px" }}>Mặt trăng</p>
          <p style={{ color: "#fff", fontSize: "14px", fontWeight: "bold" }}>
            {planet.moons}
          </p>
        </div>
      </div>

      {/* Temperature Badge */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          padding: "8px",
          background: "rgba(255, 255, 255, 0.05)",
          borderRadius: "8px",
        }}
      >
        <span style={{ fontSize: "20px" }}>🌡️</span>
        <span style={{ color: "#fff", fontSize: "14px" }}>{planet.temperature}</span>
      </div>

      {/* View Button */}
      {isHovered && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            marginTop: "16px",
            padding: "12px",
            background: planet.color,
            borderRadius: "8px",
            textAlign: "center",
            color: "#fff",
            fontWeight: "bold",
          }}
        >
          View Details →
        </motion.div>
      )}
    </motion.div>
  );
}

function PlanetModal({ planet, onClose }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.8)",
        backdropFilter: "blur(10px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "20px",
      }}
    >
      <motion.div
        initial={{ scale: 0.9, y: 30, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.9, y: 30, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "linear-gradient(160deg, rgba(15, 23, 42, 0.95) 0%, rgba(10, 14, 39, 0.98) 100%)",
          backdropFilter: "blur(40px)",
          borderRadius: "32px",
          padding: "40px",
          maxWidth: "1100px",
          width: "100%",
          maxHeight: "90vh",
          overflowY: "auto",
          border: `1px solid ${planet.color}30`,
          boxShadow: `0 0 100px ${planet.color}15`,
          position: "relative",
        }}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: "24px",
            right: "24px",
            background: "rgba(255, 255, 255, 0.05)",
            border: `1px solid rgba(255, 255, 255, 0.1)`,
            borderRadius: "50%",
            width: "48px",
            height: "48px",
            color: "#fff",
            fontSize: "28px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10,
            transition: "all 0.2s"
          }}
          onMouseEnter={(e) => {
            e.target.style.background = "rgba(255,255,255,0.15)";
            e.target.style.transform = "scale(1.1)";
          }}
          onMouseLeave={(e) => {
            e.target.style.background = "rgba(255,255,255,0.05)";
            e.target.style.transform = "scale(1)";
          }}
        >
          ×
        </button>

        {/* Content Container */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: "60px", alignItems: "start" }}>

          {/* Left Column: Image & Highlights */}
          <div style={{ display: "flex", flexDirection: "column", gap: "32px", position: "sticky", top: 0 }}>
            {/* Planet Image Container */}
            <div style={{
              position: "relative",
              width: "100%",
              aspectRatio: "1/1",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}>
              <Planet3D planet={planet} />
            </div>

            {/* Did You Know? Card */}
            <div style={{
              background: `linear-gradient(135deg, ${planet.color}15 0%, rgba(255,255,255,0.02) 100%)`,
              border: `1px solid ${planet.color}30`,
              padding: "28px",
              borderRadius: "24px",
              width: "100%",
              boxSizing: "border-box",
              position: "relative",
              overflow: "hidden"
            }}>
              <div style={{ position: "absolute", top: -10, right: -10, fontSize: "100px", opacity: 0.05 }}>💡</div>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px", position: "relative" }}>
                <div style={{
                  background: planet.color,
                  width: "40px",
                  height: "40px",
                  borderRadius: "12px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: `0 4px 12px ${planet.color}40`
                }}>
                  <span style={{ fontSize: "20px" }}>💡</span>
                </div>
                <h4 style={{ margin: 0, color: "#fff", fontSize: "1.1rem" }}>Bạn có biết?</h4>
              </div>
              <p style={{ margin: 0, color: "#cbd5e1", lineHeight: "1.7", fontSize: "0.95rem", position: "relative" }}>
                {planet.funFact || "Hành tinh này ẩn chứa nhiều điều bí ẩn đang chờ được khám phá..."}
              </p>
            </div>
          </div>

          {/* Right Column: Detailed Stats */}
          <div style={{ paddingRight: "10px" }}>
            <div style={{ marginBottom: "40px" }}>
              <div style={{
                display: "inline-block",
                padding: "6px 16px",
                background: "rgba(255,255,255,0.1)",
                borderRadius: "100px",
                marginBottom: "16px",
                border: "1px solid rgba(255,255,255,0.1)"
              }}>
                <span style={{
                  color: planet.color,
                  fontWeight: "bold",
                  letterSpacing: "1px",
                  textTransform: "uppercase",
                  fontSize: "0.85rem"
                }}>
                  {planet.type}
                </span>
              </div>

              <h2 style={{
                background: `linear-gradient(90deg, #fff, ${planet.color})`,
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                fontSize: "4.5rem",
                fontWeight: "800",
                margin: "0 0 20px",
                lineHeight: 1.1
              }}>
                {planet.name}
              </h2>
              <p style={{ color: "#94a3b8", fontSize: "1.25rem", lineHeight: "1.7", maxWidth: "90%" }}>
                {planet.description}
              </p>
            </div>

            {/* Stats Grid */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: "24px",
              marginBottom: "40px"
            }}>
              <InfoBox label="Khoảng cách đến Mặt Trời" value={planet.distanceFromSun} icon="☀️" color={planet.color} />
              <InfoBox label="Chu kỳ quỹ đạo" value={planet.orbitPeriod} icon="🪐" color={planet.color} />
              <InfoBox label="Độ dài một ngày" value={planet.dayLength} icon="⏱️" color={planet.color} />
              <InfoBox label="Số lượng vệ tinh" value={planet.moons} icon="🌑" color={planet.color} />
            </div>

            {/* Composition Section */}
            <div style={{ marginBottom: "40px" }}>
              <h3 style={{ color: "#fff", marginBottom: "20px", fontSize: "1.3rem" }}>Thành phần</h3>
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                {planet.composition?.split(',').map((item, i) => (
                  <span key={i} style={{
                    padding: "10px 20px",
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: "16px",
                    color: "#e2e8f0",
                    fontSize: "1rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px"
                  }}>
                    <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: planet.color }}></span>
                    {item.trim()}
                  </span>
                ))}
              </div>
            </div>

            {/* Deep Dive Information Grid */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "24px",
              marginTop: "40px",
              marginBottom: "40px"
            }}>
              <DetailCard title="Cấu trúc bên trong" icon="🧱" content={planet.structure} color={planet.color} />
              <DetailCard title="Khí quyển & Khí hậu" icon="🌬️" content={planet.atmosphere} color={planet.color} />
              <DetailCard title="Khả năng sự sống" icon="🧬" content={planet.potentialLife} color={planet.color} />
              <DetailCard title="Lịch sử khám phá" icon="🚀" content={planet.history} color={planet.color} />
            </div>

            {/* Physical Stats Bars Container */}
            <div style={{
              background: "rgba(0,0,0,0.3)",
              padding: "32px",
              borderRadius: "24px",
              border: "1px solid rgba(255,255,255,0.05)"
            }}>
              <StatBar label="Trọng lực (so với Trái Đất)" value={planet.gravity} max={3} color={planet.color} suffix="g" />
              <StatBar label="Nhiệt độ trung bình" value={parseInt(planet.temperature)} max={500} min={-250} color={planet.color} suffix="°C" />

              <div style={{
                marginTop: "24px",
                paddingTop: "24px",
                borderTop: "1px solid rgba(255,255,255,0.1)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}>
                <span style={{ color: "#94a3b8", fontSize: "1rem" }}>Đường kính</span>
                <span style={{ color: "#fff", fontWeight: "bold", fontSize: "1.5rem", fontFamily: "monospace" }}>{planet.diameter}</span>
              </div>
            </div>

          </div>
        </div>
      </motion.div>
    </motion.div >
  );
}

function DetailCard({ title, icon, content, color }) {
  const [hover, setHover] = useState(false);

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: hover ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.03)",
        border: `1px solid ${hover ? color : "rgba(255,255,255,0.08)"}`,
        borderRadius: "20px",
        padding: "24px",
        transition: "all 0.3s ease",
        transform: hover ? "translateY(-4px)" : "translateY(0)"
      }}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
        <span style={{ fontSize: "24px" }}>{icon}</span>
        <h4 style={{ margin: 0, color: color, fontSize: "1.1rem" }}>{title}</h4>
      </div>
      <p style={{ margin: 0, color: "#cbd5e1", lineHeight: "1.6", fontSize: "0.95rem" }}>
        {content || "Thông tin đang được cập nhật..."}
      </p>
    </div>
  );
}

function StatBar({ label, value, max, color }) {
  const percentage = (value / max) * 100;
  return (
    <div style={{ marginBottom: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
        <span style={{ color: "#888", fontSize: "14px" }}>{label}</span>
        <span style={{ color: "#fff", fontSize: "14px" }}>{value}</span>
      </div>
      <div
        style={{
          width: "100%",
          height: "8px",
          background: "rgba(255, 255, 255, 0.1)",
          borderRadius: "4px",
          overflow: "hidden",
        }}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          transition={{ duration: 1, ease: "easeOut" }}
          style={{
            height: "100%",
            background: `linear-gradient(90deg, ${color}, ${color}88)`,
          }}
        />
      </div>
    </div>
  );
}

function InfoBox({ label, value, icon, color }) {
  const [hover, setHover] = useState(false);

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: hover ? "rgba(255,255,255,0.08)" : "rgba(255, 255, 255, 0.03)",
        padding: "20px",
        borderRadius: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        border: `1px solid ${hover && color ? color : "rgba(255, 255, 255, 0.05)"}`,
        transition: "all 0.3s ease",
        transform: hover ? "translateY(-4px)" : "translateY(0)"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
        {icon && <span style={{ fontSize: "1.4rem" }}>{icon}</span>}
        <span style={{ color: "#94a3b8", fontSize: "12px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "1px" }}>{label}</span>
      </div>
      <p style={{ color: "#fff", fontSize: "1.25rem", fontWeight: "bold", margin: 0 }}>{value}</p>
    </div>
  );
}


