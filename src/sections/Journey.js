import React, { useEffect, useRef, useState } from "react";
import SectionHeader from "../components/SectionHeader";

/*
 * A pinned, scroll-scrubbed story of the career so far. An orange point (me) emits rings
 * that spread as far as the work reached. Early chapters radiate slowly and evenly; as the
 * work moves toward real time the point speeds up, the rings bunch ahead of it, and at Takt
 * it outruns them and they fold into a cone.
 *
 * Scroll picks the chapter (holding on each before easing to the next); time keeps the rings
 * moving. Everything is drawn to one canvas in requestAnimationFrame, only while on screen.
 */

const CHAPTERS = [
    {
        when: "The start",
        title: "A science-fair website",
        body: "As a kid I discovered WordPress and built a website for a science fair. That spark turned into a passion that has only grown stronger.",
        reach: "1 science fair",
        params: { reach: 0.14, speed: 0 },
    },
    {
        when: "Virginia Tech",
        title: "Computer science, then real users",
        body: "A CS degree, research on GM's EcoCAR, and Acadia: an NFC attendance app now used by 140+ students and faculty.",
        reach: "140+ students & faculty",
        params: { reach: 0.28, speed: 0 },
    },
    {
        when: "2022 — 2023",
        title: "GDIT",
        body: "Identity and access automation for the Defense Intelligence Agency, and leading three interns to migrate thousands of overseas DoD accounts.",
        reach: "Thousands of DoD accounts",
        params: { reach: 0.4, speed: 0.25 },
    },
    {
        when: "2024 — 2025",
        title: "Accenture Federal Services",
        body: "LLM agents for federal student aid: one handled 1.4 million support calls, another helped 14 million people understand their loans.",
        reach: "14M people",
        params: { reach: 0.58, speed: 0.62 },
    },
    {
        when: "2025 — now",
        title: "Takt",
        body: "Real time. I built the pipelines that turn about a billion rows a day into alerts, leaderboards and ramp-up curves, seconds after it happens.",
        reach: "~1B rows a day, in real time",
        params: { reach: 0.95, speed: 1.7 },
    },
];

const HOLD = 0.5; // share of each chapter's scroll spent paused before easing to the next
const SPACING = 26; // px between rings
const WAVE_SPEED = 34; // px per second the rings expand
const MAX_SPEED = CHAPTERS[CHAPTERS.length - 1].params.speed;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const chapterFor = (progress, snap) => {
    const scaled = clamp01(progress) * CHAPTERS.length;
    const s = Math.min(CHAPTERS.length - 1, Math.floor(scaled));
    const u = scaled - s;
    if (s === CHAPTERS.length - 1 || u <= HOLD) return { s, t: 0 };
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

const Corner = ({ className }) => (
    <span aria-hidden="true" className={`pointer-events-none absolute h-3 w-3 border-muted ${className}`} />
);

const Journey = () => {
    const wrapperRef = useRef(null);
    const canvasRef = useRef(null);
    const markRef = useRef(null);
    const barRef = useRef(null);
    const [active, setActive] = useState(0);
    const reduced = usePrefersReducedMotion();

    useEffect(() => {
        const wrapper = wrapperRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext?.("2d");
        if (!wrapper || !canvas || !ctx) return undefined;

        const current = { ...CHAPTERS[0].params };
        let phase = 0;
        let last = performance.now();
        let frame = 0;
        let visible = false;
        let size = { w: 0, h: 0 };

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            size = { w: rect.width, h: rect.height };
            canvas.width = Math.round(rect.width * dpr);
            canvas.height = Math.round(rect.height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        const progressNow = () => {
            const rect = wrapper.getBoundingClientRect();
            const travel = rect.height - window.innerHeight;
            return travel > 0 ? clamp01(-rect.top / travel) : 0;
        };

        const draw = (now) => {
            frame = 0;
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;

            const progress = progressNow();
            const { s, t } = chapterFor(progress, reduced);
            const next = Math.min(s + 1, CHAPTERS.length - 1);
            const a = CHAPTERS[s].params;
            const b = CHAPTERS[next].params;
            const target = { reach: lerp(a.reach, b.reach, t), speed: lerp(a.speed, b.speed, t) };

            // Ease toward the scroll target so fast scrolling still glides.
            const k = reduced ? 1 : Math.min(1, dt * 6);
            current.reach += (target.reach - current.reach) * k;
            current.speed += (target.speed - current.speed) * k;
            if (!reduced) phase = (phase + (dt * WAVE_SPEED) / SPACING) % 1;

            const { w, h } = size;
            ctx.clearRect(0, 0, w, h);
            const maxR = current.reach * Math.max(w, h);
            const sx = w * (0.5 + 0.2 * clamp01(current.speed / MAX_SPEED));
            const sy = h * (w < 640 ? 0.36 : 0.5); // sit higher on phones, clear of the caption

            // Rings in the source's frame: radius = age, centre drifts back by speed × age.
            // Below speed 1 they nest off-centre; above it they trail behind in a cone.
            ctx.lineWidth = 1;
            const count = Math.ceil(maxR / SPACING) + 1;
            for (let i = 0; i < count; i += 1) {
                const r = (i + phase) * SPACING;
                if (r <= 2 || r > maxR) continue;
                const alpha = 0.5 * Math.pow(1 - r / maxR, 1.1);
                ctx.strokeStyle = `rgba(245,245,245,${alpha.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(sx - current.speed * r, sy, r, 0, Math.PI * 2);
                ctx.stroke();
            }

            // The point.
            ctx.fillStyle = "#ff5a1f";
            ctx.beginPath();
            ctx.arc(sx, sy, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(255,90,31,0.35)";
            ctx.beginPath();
            ctx.arc(sx, sy, 11, 0, Math.PI * 2);
            ctx.stroke();

            if (markRef.current) markRef.current.style.transform = `translate(${sx + 22}px, ${sy}px) translateY(-50%)`;
            if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`;
            setActive((prev) => {
                const cur = t > 0.5 ? next : s;
                return prev === cur ? prev : cur;
            });

            if (visible && !reduced) frame = requestAnimationFrame(draw);
        };

        const kick = () => {
            if (!frame) {
                last = performance.now();
                frame = requestAnimationFrame(draw);
            }
        };

        // Animate only while the section is on screen.
        const io = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) kick();
        });
        io.observe(wrapper);

        const onResize = () => {
            resize();
            kick();
        };
        resize();
        kick();
        window.addEventListener("resize", onResize);
        // With reduced motion there is no loop, so redraw on scroll instead.
        window.addEventListener("scroll", kick, { passive: true });

        return () => {
            io.disconnect();
            window.removeEventListener("resize", onResize);
            window.removeEventListener("scroll", kick);
            if (frame) cancelAnimationFrame(frame);
        };
    }, [reduced]);

    const chapter = CHAPTERS[active];

    return (
        // The tall wrapper is the scroll distance; the panel sticks below the 52px nav.
        <section id="story" ref={wrapperRef} className="relative h-[500vh]">
            <div className="sticky top-[52px] flex h-[calc(100svh-52px)] flex-col overflow-hidden">
                <div className="container-page flex min-h-0 flex-1 flex-col pb-6">
                    <SectionHeader index="01" title="Story" note="Scroll" />

                    <div className="grid-12 -mt-4 gap-y-3 pb-6 sm:pb-8">
                        <h2 className="col-span-full text-[1.75rem] font-medium leading-[1.05] tracking-[-0.03em] md:col-span-6 lg:text-[2.75rem]">
                            From a science-fair website to a billion rows a day.
                        </h2>
                        <p className="col-span-full max-w-[30em] text-[15px] leading-relaxed text-body md:col-span-5 md:col-start-8">
                            The work changed; the thread didn't. Every step has been about getting the right
                            information to more people, faster.
                        </p>
                    </div>

                    {/* The frame */}
                    <div className="relative min-h-0 flex-1">
                        <Corner className="left-0 top-0 border-l border-t" />
                        <Corner className="right-0 top-0 border-r border-t" />
                        <Corner className="bottom-0 left-0 border-b border-l" />
                        <Corner className="bottom-0 right-0 border-b border-r" />

                        <span className="label absolute left-5 top-4 z-10 text-muted">Reach</span>
                        <span className="label absolute right-5 top-4 z-10 text-muted">
                            <span className="text-paper">{String(active + 1).padStart(2, "0")}</span> /{" "}
                            {String(CHAPTERS.length).padStart(2, "0")}
                        </span>

                        <canvas
                            ref={canvasRef}
                            className="absolute inset-0 h-full w-full"
                            role="img"
                            aria-label={`${chapter.when}, ${chapter.title}. Reach: ${chapter.reach}.`}
                        />

                        {/* Label that rides beside the point */}
                        <span
                            ref={markRef}
                            aria-hidden="true"
                            className="label pointer-events-none absolute left-0 top-0 hidden whitespace-nowrap text-paper sm:block"
                        >
                            {chapter.reach}
                        </span>

                        {/* Fade the rings out behind the caption so it stays readable */}
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-ink via-ink/85 to-transparent md:h-2/5 md:via-ink/60"
                        />

                        {/* Caption */}
                        <div className="absolute inset-x-5 bottom-5 z-10 grid gap-4 sm:bottom-6 md:grid-cols-[minmax(0,26rem)_1fr] md:items-end">
                            <div className="relative min-h-[8.5rem] sm:min-h-[7.5rem]">
                                {CHAPTERS.map((c, i) => (
                                    <div
                                        key={c.title}
                                        aria-hidden={active !== i}
                                        className={`absolute inset-x-0 bottom-0 transition-all duration-700 ease-swiss ${
                                            active === i ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"
                                        }`}
                                    >
                                        <p className="label text-accent">{c.when}</p>
                                        <h3 className="mt-1.5 text-xl font-medium tracking-[-0.02em] sm:text-2xl">{c.title}</h3>
                                        <p className="mt-1.5 text-[14px] leading-relaxed text-body sm:text-[15px]">{c.body}</p>
                                        <p className="label mt-2 text-paper sm:hidden">{c.reach}</p>
                                    </div>
                                ))}
                            </div>
                            <ol className="label hidden justify-end gap-5 text-muted md:flex" aria-label="Chapters">
                                {CHAPTERS.map((c, i) => (
                                    <li key={c.title} className={active === i ? "text-paper" : undefined}>
                                        {c.when}
                                    </li>
                                ))}
                            </ol>
                        </div>

                        {/* Scroll progress along the bottom edge of the frame */}
                        <div className="absolute inset-x-0 bottom-0 h-px bg-hair" aria-hidden="true">
                            <span
                                ref={barRef}
                                className="absolute inset-0 origin-left bg-accent"
                                style={{ transform: "scaleX(0)" }}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default Journey;
