import React, { useEffect, useRef, useState } from "react";
import SectionHeader from "../components/SectionHeader";

/*
 * A pinned, scroll-scrubbed story of the career so far, told in powers of ten.
 *
 * It opens on one orange point: a science-fair website. Each chapter zooms out, and the
 * whole of the chapter before shrinks into a single orange square inside a new 9 × 9 field.
 * Every level is the same element drawn at scale 9^(level − zoom), so scrolling only
 * changes one number and a handful of transforms.
 */

const CHAPTERS = [
    {
        when: "The start",
        title: "A science-fair website",
        body: "As a kid I discovered WordPress and built a website for a science fair. That spark turned into a passion that has only grown stronger.",
        figure: "1",
        unit: "science fair",
    },
    {
        when: "Virginia Tech",
        title: "Computer science, then real users",
        body: "A CS degree, research on GM's EcoCAR, and Acadia: an NFC attendance app now used by 140+ students and faculty.",
        figure: "140+",
        unit: "students & faculty",
    },
    {
        when: "2022 — 2023",
        title: "GDIT",
        body: "Identity and access automation for the Defense Intelligence Agency, and leading three interns to migrate thousands of overseas DoD accounts.",
        figure: "1,000s",
        unit: "DoD accounts",
    },
    {
        when: "2024 — 2025",
        title: "Accenture Federal Services",
        body: "LLM agents for federal student aid: one handled 1.4 million support calls, another helped 14 million people understand their loans.",
        figure: "14M",
        unit: "people",
    },
    {
        when: "2025 — now",
        title: "Takt",
        body: "Real time. I built the pipelines that turn about a billion rows a day into alerts, leaderboards and ramp-up curves, seconds after it happens.",
        figure: "~1B",
        unit: "rows a day",
    },
];

const LAST = CHAPTERS.length - 1;
const N = 9; // cells per side; the centre cell holds the level below
const CENTRE = (N * N - 1) / 2;
const CELLS = Array.from({ length: N * N }, (_, i) => i);
const HOLD = 0.5; // share of each chapter's scroll spent paused before zooming to the next

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Scroll progress → zoom level (0 … LAST), holding on each chapter before easing on.
const zoomFor = (progress, snap) => {
    const scaled = clamp01(progress) * CHAPTERS.length;
    const s = Math.min(LAST, Math.floor(scaled));
    const u = scaled - s;
    if (s === LAST || u <= HOLD) return s;
    const t = (u - HOLD) / (1 - HOLD);
    return s + (snap ? (t < 0.5 ? 0 : 1) : ease(t));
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

// One power of ten: the seed point, or a 9 × 9 field whose centre cell is the level below.
const Level = React.forwardRef(({ seed }, ref) => (
    <div ref={ref} className="absolute inset-0 origin-center will-change-transform" style={{ opacity: 0 }}>
        {seed ? (
            <span className="absolute left-1/2 top-1/2 aspect-square w-[4%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" />
        ) : (
            <div className="grid h-full w-full grid-cols-9 grid-rows-[repeat(9,minmax(0,1fr))]">
                {CELLS.map((i) =>
                    i === CENTRE ? (
                        <span key={i} className="border border-accent" />
                    ) : (
                        <span key={i} className="flex items-center justify-center">
                            <span className="aspect-square w-[9%] min-w-[2px] rounded-full bg-paper" style={{ opacity: "var(--dot)" }} />
                        </span>
                    )
                )}
            </div>
        )}
    </div>
));

const ChapterText = ({ active, withFigure }) =>
    CHAPTERS.map((c, i) => (
        <div
            key={c.when}
            aria-hidden={active !== i}
            className={`absolute inset-x-0 bottom-0 transition-all duration-700 ease-swiss ${
                active === i ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"
            }`}
        >
            <p className="label text-accent">
                {c.when}
                {withFigure && (
                    <span className="text-paper">
                        {"  ·  "}
                        {c.figure} {c.unit}
                    </span>
                )}
            </p>
            <h3 className="mt-2 text-xl font-medium tracking-[-0.02em] lg:text-[1.75rem]">{c.title}</h3>
            <p className="mt-2 max-w-[30em] text-[14px] leading-relaxed text-body sm:text-[15px]">{c.body}</p>
        </div>
    ));

const Journey = () => {
    const wrapperRef = useRef(null);
    const holderRef = useRef(null);
    const stageRef = useRef(null);
    const levelRefs = useRef([]);
    const [active, setActive] = useState(0);
    const reduced = usePrefersReducedMotion();

    useEffect(() => {
        const wrapper = wrapperRef.current;
        const holder = holderRef.current;
        const stage = stageRef.current;
        if (!wrapper || !holder || !stage) return undefined;

        let zoom = null;
        let frame = 0;

        const progressNow = () => {
            const rect = wrapper.getBoundingClientRect();
            const travel = rect.height - window.innerHeight;
            return travel > 0 ? clamp01(-rect.top / travel) : 0;
        };

        // The stage is the largest square that fits its slot.
        const resize = () => {
            const side = Math.floor(Math.min(holder.clientWidth, holder.clientHeight));
            stage.style.width = `${side}px`;
            stage.style.height = `${side}px`;
        };

        const paint = (z) => {
            levelRefs.current.forEach((el, k) => {
                if (!el) return;
                const d = k - z; // > 0: still to come (larger than the stage); < 0: passed (smaller)
                const show = d < 1 && d > -3.2; // three levels down it is under a pixel; drop it
                el.style.visibility = show ? "visible" : "hidden";
                if (!show) return;
                el.style.transform = `scale(${Math.pow(N, d).toFixed(5)})`;
                el.style.opacity = clamp01(1 - d).toFixed(3); // fades in over the zoom that reveals it
                el.style.setProperty("--dot", (0.3 + 0.7 * clamp01(1 + d)).toFixed(3)); // dims once passed
            });
        };

        const tick = () => {
            frame = 0;
            const target = zoomFor(progressNow(), reduced);
            // Glide toward the scroll target so a flick of the wheel still zooms smoothly.
            zoom = reduced || zoom === null ? target : zoom + (target - zoom) * 0.16;
            if (Math.abs(target - zoom) < 0.001) zoom = target;
            paint(zoom);
            const cur = Math.round(zoom);
            setActive((prev) => (prev === cur ? prev : cur));
            if (zoom !== target) frame = requestAnimationFrame(tick);
        };

        const kick = () => {
            if (!frame) frame = requestAnimationFrame(tick);
        };
        const onResize = () => {
            resize();
            kick();
        };

        resize();
        tick();
        window.addEventListener("scroll", kick, { passive: true });
        window.addEventListener("resize", onResize);
        return () => {
            window.removeEventListener("scroll", kick);
            window.removeEventListener("resize", onResize);
            if (frame) cancelAnimationFrame(frame);
        };
    }, [reduced]);

    const chapter = CHAPTERS[active];

    return (
        // The tall wrapper is the scroll distance; the panel sticks below the 52px nav.
        <section id="story" ref={wrapperRef} className="relative h-[500vh]">
            <div className="sticky top-[52px] flex h-[calc(100svh-52px)] flex-col overflow-hidden">
                <div className="container-page flex min-h-0 flex-1 flex-col pb-6 sm:pb-8">
                    <SectionHeader
                        index="01"
                        title="Story"
                        note={`${String(active + 1).padStart(2, "0")} / ${String(CHAPTERS.length).padStart(2, "0")}`}
                    />

                    <div className="grid-12 -mt-4 min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-y-5 md:grid-rows-1">
                        {/* Headline and, from tablet up, the current chapter */}
                        <div className="col-span-full flex flex-col justify-between gap-6 md:col-span-4">
                            <h2 className="text-[1.75rem] font-medium leading-[1.05] tracking-[-0.03em] lg:text-[2.5rem]">
                                From a science-fair website to a billion rows a day.
                            </h2>
                            <div className="relative hidden min-h-[12rem] md:block">
                                <ChapterText active={active} />
                            </div>
                        </div>

                        {/* The zoom */}
                        <div className="col-span-full flex min-h-0 flex-col items-center gap-4 md:col-span-6 md:col-start-5">
                            <div ref={holderRef} className="flex min-h-0 w-full flex-1 items-center justify-center">
                                <div
                                    ref={stageRef}
                                    className="relative overflow-hidden"
                                    role="img"
                                    aria-label={`${chapter.when}, ${chapter.title}. Reach: ${chapter.figure} ${chapter.unit}.`}
                                >
                                    {CHAPTERS.map((c, k) => (
                                        <Level key={c.when} seed={k === 0} ref={(el) => (levelRefs.current[k] = el)} />
                                    ))}
                                </div>
                            </div>
                            <p className="label hidden text-center text-muted md:block">
                                Each orange square holds the whole chapter before it
                            </p>
                        </div>

                        {/* Phone: the chapter sits under the zoom */}
                        <div className="relative col-span-full min-h-[10.5rem] md:hidden">
                            <ChapterText active={active} withFigure />
                        </div>

                        {/* The scale, read bottom-up */}
                        <ol
                            className="hidden flex-col-reverse self-end border-l border-line md:col-span-2 md:col-start-11 md:flex"
                            aria-label="Reach by chapter"
                        >
                            {CHAPTERS.map((c, i) => (
                                <li
                                    key={c.when}
                                    className={`-ml-px border-l-2 py-3 pl-4 transition-colors duration-500 ease-swiss ${
                                        i === active
                                            ? "border-accent text-paper"
                                            : i < active
                                            ? "border-transparent text-dim"
                                            : "border-transparent text-line"
                                    }`}
                                >
                                    <div className="font-mono text-2xl leading-none tracking-[-0.04em] lg:text-[1.75rem]">
                                        {c.figure}
                                    </div>
                                    <div className="label mt-2">{c.unit}</div>
                                </li>
                            ))}
                        </ol>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default Journey;
