import React, { useEffect, useRef, useState } from "react";
import SectionHeader from "../components/SectionHeader";

/*
 * A pinned, scroll-scrubbed story: the section sticks in the viewport while the page
 * scrolls through a tall wrapper, and the scroll position drives 96 dots through four
 * layouts. Each stage holds for a moment before morphing into the next ("scroll pause").
 * Dots are updated straight on the SVG nodes in a requestAnimationFrame, so React only
 * re-renders when the active step changes.
 */

const STEPS = [
    {
        title: "Ingest",
        body: "Raw events arrive continuously and out of order, from every customer at once — about 100 million rows a day, per pipeline.",
    },
    {
        title: "Order",
        body: "Apache Beam on Dataflow keys every event and routes it into its lane: per customer, per metric.",
    },
    {
        title: "Window",
        body: "Each stream is cut into time windows and aggregated as it arrives, so a number is ready seconds after the event, not at the end of the day.",
    },
    {
        title: "Deliver",
        body: "What's left is the signal: an alert over WebSockets or SMS, a leaderboard, a ramp-up curve, a refreshed dashboard.",
    },
];

const INSIGHTS = ["Alert", "Leaderboard", "Ramp-up", "Metrics"];

const W = 1000;
const H = 640;
const N = 96;
const LANES = 8;
const WINDOWS = 6;
const HOLD = 0.55; // share of each stage spent paused before morphing to the next

const seeded = (seed) => () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
};

const buildLayouts = () => {
    const rnd = seeded(11);
    const windowToInsight = [0, 0, 1, 2, 3, 3];
    const insightX = [190, 403, 597, 810];
    const leaders = new Set();
    const dots = Array.from({ length: N }, (_, i) => {
        // Stage 1: scattered.
        const a = { x: 40 + rnd() * (W - 80), y: 50 + rnd() * (H - 100) };
        // Stage 2: eight lanes.
        const lane = i % LANES;
        const k = Math.floor(i / LANES);
        const b = { x: 70 + k * ((W - 140) / (N / LANES - 1)), y: 92 + lane * 65 };
        // Stage 3: six windows, each a 4x4 block.
        const win = i % WINDOWS;
        const j = Math.floor(i / WINDOWS);
        const c = { x: 112 + win * 155 + (j % 4) * 20, y: 290 + Math.floor(j / 4) * 20 };
        // Stage 4: four insights; the first dot of each becomes its marker.
        const g = windowToInsight[win];
        const leader = !leaders.has(g);
        if (leader) leaders.add(g);
        const d = { x: insightX[g], y: 320 };
        return { pos: [a, b, c, d], leader };
    });
    return { dots, insightX };
};

const { dots: DOTS, insightX: INSIGHT_X } = buildLayouts();

const GRAY = [90, 90, 90];
const MID = [143, 143, 143];
const PAPER = [245, 245, 245];
const ORANGE = [255, 90, 31];

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

const colorAt = (stage, leader) => {
    if (stage === 0) return GRAY;
    if (stage === 1) return MID;
    if (stage === 2) return PAPER;
    return leader ? ORANGE : PAPER;
};
const radiusAt = (stage, leader) => (stage === 3 ? (leader ? 8 : 3) : stage === 2 ? 3.5 : 3);
const opacityAt = (stage, leader) => (stage === 3 && !leader ? 0 : 1);

// Scroll progress (0–1) → which stage we're in and how far into the morph to the next.
const stageFor = (progress, snap) => {
    const scaled = clamp01(progress) * STEPS.length;
    const s = Math.min(STEPS.length - 1, Math.floor(scaled));
    const u = scaled - s;
    if (s === STEPS.length - 1 || u <= HOLD) return { s, t: 0 };
    const t = (u - HOLD) / (1 - HOLD);
    return { s, t: snap ? (t < 0.5 ? 0 : 1) : ease(t) };
};

const usePrefersReducedMotion = () => {
    const [reduced, setReduced] = useState(false);
    useEffect(() => {
        const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
        if (!mq) return undefined;
        const update = () => setReduced(mq.matches);
        update();
        mq.addEventListener?.("change", update);
        return () => mq.removeEventListener?.("change", update);
    }, []);
    return reduced;
};

const Process = () => {
    const wrapperRef = useRef(null);
    const circlesRef = useRef([]);
    const lanesRef = useRef(null);
    const windowsRef = useRef(null);
    const labelsRef = useRef(null);
    const barRef = useRef(null);
    const [active, setActive] = useState(0);
    const reduced = usePrefersReducedMotion();

    useEffect(() => {
        let frame = 0;

        const render = () => {
            frame = 0;
            const el = wrapperRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const travel = rect.height - window.innerHeight;
            const progress = travel > 0 ? clamp01(-rect.top / travel) : 0;
            const { s, t } = stageFor(progress, reduced);
            const next = Math.min(s + 1, STEPS.length - 1);

            DOTS.forEach((dot, i) => {
                const node = circlesRef.current[i];
                if (!node) return;
                const from = dot.pos[s];
                const to = dot.pos[next];
                const c0 = colorAt(s, dot.leader);
                const c1 = colorAt(next, dot.leader);
                node.setAttribute("cx", lerp(from.x, to.x, t).toFixed(1));
                node.setAttribute("cy", lerp(from.y, to.y, t).toFixed(1));
                node.setAttribute("r", lerp(radiusAt(s, dot.leader), radiusAt(next, dot.leader), t).toFixed(2));
                node.setAttribute("opacity", lerp(opacityAt(s, dot.leader), opacityAt(next, dot.leader), t).toFixed(3));
                node.setAttribute(
                    "fill",
                    `rgb(${c0.map((v, k) => Math.round(lerp(v, c1[k], t))).join(",")})`
                );
            });

            // Each stage's guides fade with that stage's weight.
            const weight = (stage) => (stage === s ? 1 - t : stage === next && next !== s ? t : 0);
            if (lanesRef.current) lanesRef.current.setAttribute("opacity", weight(1).toFixed(3));
            if (windowsRef.current) windowsRef.current.setAttribute("opacity", weight(2).toFixed(3));
            if (labelsRef.current) labelsRef.current.setAttribute("opacity", weight(3).toFixed(3));
            if (barRef.current) barRef.current.style.transform = `scaleY(${progress})`;

            setActive((prev) => {
                const current = t > 0.5 ? next : s;
                return prev === current ? prev : current;
            });
        };

        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(render);
        };

        render();
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
        return () => {
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onScroll);
            if (frame) cancelAnimationFrame(frame);
        };
    }, [reduced]);

    return (
        // The tall wrapper is the scroll distance; the inner panel sticks below the 52px nav.
        <section id="process" ref={wrapperRef} className="relative h-[420vh]">
            <div className="sticky top-[52px] flex h-[calc(100svh-52px)] flex-col overflow-hidden">
                <div className="container-page flex min-h-0 flex-1 flex-col">
                    <SectionHeader index="01" title="How rows become insight" note="Scroll" />

                    <div className="grid-12 min-h-0 flex-1 gap-y-6 pb-8">
                        {/* Steps + progress */}
                        <div className="order-2 col-span-full flex gap-5 md:order-1 md:col-span-4">
                            <div className="relative w-px shrink-0 bg-line" aria-hidden="true">
                                <span
                                    ref={barRef}
                                    className="absolute inset-0 origin-top bg-accent"
                                    style={{ transform: "scaleY(0)" }}
                                />
                            </div>
                            <ol className="relative flex-1">
                                {STEPS.map((step, i) => (
                                    <li
                                        key={step.title}
                                        aria-current={active === i ? "step" : undefined}
                                        className={`transition-all duration-700 ease-swiss md:mb-8 ${
                                            active === i
                                                ? "opacity-100 md:translate-x-0"
                                                : "pointer-events-none absolute inset-x-0 top-0 opacity-0 md:static md:opacity-30"
                                        }`}
                                    >
                                        <p className="label text-muted">
                                            <span className={active === i ? "text-accent" : undefined}>
                                                {String(i + 1).padStart(2, "0")}
                                            </span>
                                            {" / "}
                                            {String(STEPS.length).padStart(2, "0")}
                                        </p>
                                        <h3 className="mt-2 text-[28px] font-medium tracking-[-0.03em] lg:text-[34px]">
                                            {step.title}
                                        </h3>
                                        <p
                                            className={`mt-2 max-w-[28em] text-[15px] leading-relaxed text-body transition-opacity duration-700 ${
                                                active === i ? "opacity-100" : "md:opacity-0"
                                            }`}
                                        >
                                            {step.body}
                                        </p>
                                    </li>
                                ))}
                            </ol>
                        </div>

                        {/* The graphic */}
                        <div className="order-1 col-span-full min-h-0 md:order-2 md:col-span-8">
                            <svg
                                viewBox={`0 0 ${W} ${H}`}
                                className="h-full max-h-[62vh] w-full md:max-h-none"
                                preserveAspectRatio="xMidYMid meet"
                                role="img"
                                aria-label={`Step ${active + 1} of ${STEPS.length}, ${STEPS[active].title}: ${STEPS[active].body}`}
                            >
                                <g ref={lanesRef} opacity="0" stroke="#1f1f1f" strokeWidth="1">
                                    {Array.from({ length: LANES }, (_, l) => (
                                        <line key={l} x1="40" x2={W - 40} y1={92 + l * 65} y2={92 + l * 65} />
                                    ))}
                                </g>
                                <g ref={windowsRef} opacity="0">
                                    {Array.from({ length: WINDOWS }, (_, w) => (
                                        <g key={w}>
                                            <rect
                                                x={112 + w * 155 - 16}
                                                y={274}
                                                width={92}
                                                height={92}
                                                fill="none"
                                                stroke="#2e2e2e"
                                            />
                                            <text
                                                x={112 + w * 155 - 16}
                                                y={262}
                                                fill="#8f8f8f"
                                                fontSize="13"
                                                fontFamily="JetBrains Mono, monospace"
                                            >
                                                {`T+${w}m`}
                                            </text>
                                        </g>
                                    ))}
                                </g>
                                <g>
                                    {DOTS.map((dot, i) => (
                                        <circle
                                            key={i}
                                            ref={(node) => {
                                                circlesRef.current[i] = node;
                                            }}
                                            cx={dot.pos[0].x}
                                            cy={dot.pos[0].y}
                                            r="3"
                                            fill="rgb(90,90,90)"
                                        />
                                    ))}
                                </g>
                                <g ref={labelsRef} opacity="0">
                                    {INSIGHTS.map((label, g) => (
                                        <text
                                            key={label}
                                            x={INSIGHT_X[g]}
                                            y={364}
                                            textAnchor="middle"
                                            fill="#f5f5f5"
                                            fontSize="15"
                                            fontFamily="JetBrains Mono, monospace"
                                            letterSpacing="0.5"
                                        >
                                            {label.toUpperCase()}
                                        </text>
                                    ))}
                                </g>
                            </svg>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default Process;
