import { useState, useEffect, useCallback, useRef } from 'react';
import cameraController from '../utils/cameraController';

/**
 * Custom hook quản lý tour playback logic
 * @param {Object} tour - Tour object từ tourLibrary
 * @param {THREE.Camera} camera - Three.js camera reference
 * @param {Object} planetRefs - References đến các hành tinh trong scene
 * @param {Function} onPlanetFocus - Callback khi tour focus vào một hành tinh
 */
export const useTourPlayer = (tour, camera, planetRefs, onPlanetFocus) => {
    const [currentStopIndex, setCurrentStopIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [progress, setProgress] = useState(0);
    const [autoAdvanceProgress, setAutoAdvanceProgress] = useState(0);

    const autoAdvanceTimerRef = useRef(null);
    const progressIntervalRef = useRef(null);

    // State refs for async access
    const isPlayingRef = useRef(isPlaying);
    const isPausedRef = useRef(isPaused);
    const animationTimerRef = useRef(null);

    useEffect(() => {
        isPlayingRef.current = isPlaying;
        isPausedRef.current = isPaused;
    }, [isPlaying, isPaused]);

    const currentStop = tour?.stops[currentStopIndex];

    // Tính tổng progress của tour (%)
    const calculateTotalProgress = useCallback(() => {
        if (!tour) return 0;
        return ((currentStopIndex + 1) / tour.stops.length) * 100;
    }, [tour, currentStopIndex]);

    const goToNextStopRef = useRef();

    /**
     * Bắt đầu auto-advance countdown (10s progress bar)
     */
    const startAutoAdvance = useCallback(() => {
        const AUTO_ADVANCE_DURATION = 10000; // 10 seconds
        const INTERVAL = 100; // Update mỗi 100ms

        setAutoAdvanceProgress(0);

        let elapsed = 0;

        autoAdvanceTimerRef.current = setInterval(() => {
            elapsed += INTERVAL;
            const newProgress = (elapsed / AUTO_ADVANCE_DURATION) * 100;

            setAutoAdvanceProgress(newProgress);

            if (elapsed >= AUTO_ADVANCE_DURATION) {
                // Auto advance đến stop tiếp theo - use ref to avoid circular dep
                if (goToNextStopRef.current) {
                    goToNextStopRef.current();
                }
            }
        }, INTERVAL);
    }, []);

    /**
     * Stop auto-advance countdown
     */
    const stopAutoAdvance = useCallback(() => {
        if (autoAdvanceTimerRef.current) {
            clearInterval(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
        }
        setAutoAdvanceProgress(0);
    }, []);

    /**
     * Animate camera đến một stop
     */
    const animateToStop = useCallback((stop) => {
        console.log('🎥 animateToStop called:', {
            stopTitle: stop?.title,
            target: stop?.target
        });

        // Loop safety: Stop any previous activities
        stopAutoAdvance();
        // Clear any pending focus timer
        if (animationTimerRef.current) {
            clearTimeout(animationTimerRef.current);
            animationTimerRef.current = null;
        }

        if (!camera || !stop) {
            console.warn('⚠️ Missing camera or stop');
            return;
        }

        // Branching Logic:
        // 1. If stop has a target planet -> triggers "Focus Mode" (Simulate Click)
        // 2. If stop has no target -> use manual "FlyTo" (Overview Mode)

        if (stop.target) {
            console.log('🎯 Tour Stop with Target:', stop.target, '-> triggering System Focus');

            // Trigger system focus (activates SolarSystem's CameraController + Info Panel)
            if (onPlanetFocus) {
                onPlanetFocus(stop.target);
            }

            // Wait for focus animation (usually ~2s via GSAP in CameraController)
            // We give it a comfortable duration or use stop's duration
            const waitDuration = stop.flyDuration || 3000;

            animationTimerRef.current = setTimeout(() => {
                animationTimerRef.current = null; // Reset ref so resume logic works for next steps
                console.log('✅ Focus Wait complete');
                if (isPlayingRef.current && !isPausedRef.current) {
                    startAutoAdvance();
                }
            }, waitDuration);

        } else {
            console.log('🌌 Tour Stop Overview -> Using manual flyTo');

            // Ensure we unfocus any planet to allow free camera movement
            if (onPlanetFocus) {
                onPlanetFocus(null);
            }

            // Determine target lookAt
            let targetLookAt = stop.lookAt || { x: 0, y: 0, z: 0 };

            console.log('✈️ Flying camera to:', {
                to: stop.cameraPos,
                lookAt: targetLookAt,
                duration: stop.flyDuration || 3000
            });

            // Use internal TWEEN controller for spatial movement
            cameraController.flyTo(
                camera,
                stop.cameraPos,
                targetLookAt,
                stop.flyDuration || 3000,
                () => {
                    console.log('✅ Camera animation complete');
                    if (isPlayingRef.current && !isPausedRef.current) {
                        startAutoAdvance();
                    }
                }
            );
        }
    }, [camera, startAutoAdvance, onPlanetFocus, stopAutoAdvance]);

    /**
     * Bắt đầu tour
     */
    const startTour = useCallback(() => {
        console.log('🚀🚀🚀 START TOUR CALLED');
        console.log('Tour data:', tour);
        console.log('Camera:', camera);
        console.log('Planet Refs:', planetRefs);

        setIsPlaying(true);
        setIsPaused(false);
        setCurrentStopIndex(0);
        setProgress(0);

        // Delay một chút để đảm bảo refs đã ready
        setTimeout(() => {
            if (tour && tour.stops[0]) {
                console.log('🎬 Starting tour animation to first stop:', tour.stops[0].title);
                console.log('First stop data:', tour.stops[0]);
                animateToStop(tour.stops[0]);
            } else {
                console.error('❌ No tour or stops found!');
            }
        }, 10); // Reduced delay for immediate start
    }, [tour, animateToStop, camera, planetRefs]);

    /**
     * Pause tour
     */
    const pauseTour = useCallback(() => {
        setIsPaused(true);
        stopAutoAdvance();
        cameraController.pauseAllAnimations();
    }, [stopAutoAdvance]);

    /**
     * Resume tour
     */
    const resumeTour = useCallback(() => {
        setIsPaused(false);
        cameraController.resumeAllAnimations();

        // Resume auto-advance nếu camera không đang animate
        if (!cameraController.getIsAnimating() && !animationTimerRef.current) {
            startAutoAdvance();
        }
    }, [startAutoAdvance]);

    /**
     * Stop tour
     */
    const stopTour = useCallback(() => {
        setIsPlaying(false);
        setIsPaused(false);
        setCurrentStopIndex(0);
        setProgress(0);
        stopAutoAdvance();
        if (animationTimerRef.current) {
            clearTimeout(animationTimerRef.current);
            animationTimerRef.current = null;
        }
        cameraController.stopAllAnimations();
    }, [stopAutoAdvance]);

    /**
     * Đến stop tiếp theo
     */
    const goToNextStop = useCallback(() => {
        stopAutoAdvance();

        if (!tour) return;

        if (currentStopIndex < tour.stops.length - 1) {
            const nextIndex = currentStopIndex + 1;
            setCurrentStopIndex(nextIndex);
            animateToStop(tour.stops[nextIndex]);
        } else {
            // Tour kết thúc
            stopTour();
        }
    }, [tour, currentStopIndex, animateToStop, stopTour, stopAutoAdvance]);

    // Sync goToNextStop ref cho auto-advance
    useEffect(() => {
        goToNextStopRef.current = goToNextStop;
    }, [goToNextStop]);

    /**
     * Quay lại stop trước
     */
    const goToPreviousStop = useCallback(() => {
        stopAutoAdvance();

        if (currentStopIndex > 0) {
            const prevIndex = currentStopIndex - 1;
            setCurrentStopIndex(prevIndex);
            animateToStop(tour.stops[prevIndex]);
        }
    }, [currentStopIndex, animateToStop, tour, stopAutoAdvance]);

    /**
     * Skip đến stop cụ thể
     */
    const goToStop = useCallback((stopIndex) => {
        stopAutoAdvance();

        if (tour && stopIndex >= 0 && stopIndex < tour.stops.length) {
            setCurrentStopIndex(stopIndex);
            animateToStop(tour.stops[stopIndex]);
        }
    }, [tour, animateToStop, stopAutoAdvance]);

    // Update progress khi currentStop thay đổi
    useEffect(() => {
        setProgress(calculateTotalProgress());
    }, [currentStopIndex, calculateTotalProgress]);

    // Cleanup khi unmount
    useEffect(() => {
        return () => {
            stopAutoAdvance();
            if (animationTimerRef.current) {
                clearTimeout(animationTimerRef.current);
            }
            cameraController.stopAllAnimations();
        };
    }, [stopAutoAdvance]);

    return {
        // State
        currentStop,
        currentStopIndex,
        isPlaying,
        isPaused,
        progress,
        autoAdvanceProgress,
        totalStops: tour?.stops.length || 0,

        // Actions
        startTour,
        pauseTour,
        resumeTour,
        stopTour,
        goToNextStop,
        goToPreviousStop,
        goToStop,

        // Utilities
        isFirstStop: currentStopIndex === 0,
        isLastStop: currentStopIndex === (tour?.stops.length - 1),
        canGoNext: currentStopIndex < (tour?.stops.length - 1),
        canGoPrevious: currentStopIndex > 0
    };
};
