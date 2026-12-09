import { useSite } from '@rspress/core/runtime';
import type {
  PointerEvent as ReactPointerEvent,
  ReactNode,
  WheelEvent as ReactWheelEvent,
} from 'react';
import { useEffect, useRef, useState } from 'react';

import './index.css';

interface HorizontalScrollerProps {
  children?: ReactNode;
  className?: string;
  itemCount?: number;
}

interface DragState {
  pointerId: number;
  scrollLeft: number;
  startX: number;
}

export function HorizontalScroller({
  children,
  className = '',
  itemCount,
}: HorizontalScrollerProps) {
  const { site } = useSite();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const classes = ['card', 'horizontal-scroller', className].filter(Boolean).join(' ');
  const panelMedia = [
    {
      type: 'image',
      src: `${site.base}images/setA_KO2_cycle1.png`,
      label: 'Fluorescence microscopy image of immune cells',
    },
    {
      type: 'image',
      src: `${site.base}images/tubulin_bw.png`,
      label: 'Microscopy image of cells stained for tubulin',
    },
    {
      type: 'image',
      src: `${site.base}images/jaguar-project.jpg`,
      label: 'Project JAGUAR artwork',
    },
    {
      type: 'image',
      src: `${site.base}images/crispr-cas9.jpg`,
      label: 'Illustration of CRISPR-Cas9 gene editing',
    },
    {
      type: 'image',
      src: `${site.base}images/jurkat-b2.jpg`,
      label: 'High-content microscopy image of Jurkat cells',
    },
  ];
  const panelCount = itemCount ?? panelMedia.length;

  const updateActiveIndex = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;

    setActiveIndex(Math.round(track.scrollLeft / track.clientWidth));
  };

  const scrollToItem = (index: number) => {
    const track = trackRef.current;
    if (!track) return;

    track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' });
  };

  const startMouseDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;

    const track = event.currentTarget;
    dragStateRef.current = {
      pointerId: event.pointerId,
      scrollLeft: track.scrollLeft,
      startX: event.clientX,
    };
    track.setPointerCapture(event.pointerId);
    track.classList.add('horizontal-scroller__track--dragging');
  };

  const continueMouseDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    event.preventDefault();
    event.currentTarget.scrollLeft =
      dragState.scrollLeft - (event.clientX - dragState.startX);
  };

  const finishMouseDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    const track = event.currentTarget;
    dragStateRef.current = null;
    track.classList.remove('horizontal-scroller__track--dragging');
    if (track.hasPointerCapture(event.pointerId)) {
      track.releasePointerCapture(event.pointerId);
    }

    const nextIndex = Math.max(
      0,
      Math.min(panelCount - 1, Math.round(track.scrollLeft / track.clientWidth)),
    );
    scrollToItem(nextIndex);
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    const track = event.currentTarget;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const maxScrollLeft = track.scrollWidth - track.clientWidth;
    const canScroll =
      (delta < 0 && track.scrollLeft > 0) ||
      (delta > 0 && track.scrollLeft < maxScrollLeft);

    if (!canScroll) return;

    event.preventDefault();
    track.scrollLeft += delta;
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      const track = trackRef.current;
      if (!track || track.clientWidth === 0 || dragStateRef.current) return;

      const currentIndex = Math.round(track.scrollLeft / track.clientWidth);
      const nextIndex = (currentIndex + 1) % panelCount;
      track.scrollTo({ left: nextIndex * track.clientWidth, behavior: 'smooth' });
    }, 5000);

    return () => window.clearInterval(timer);
  }, [panelCount]);

  return (
    <div className={classes}>
      <div
        ref={trackRef}
        className="horizontal-scroller__track"
        onPointerCancel={finishMouseDrag}
        onPointerDown={startMouseDrag}
        onPointerMove={continueMouseDrag}
        onPointerUp={finishMouseDrag}
        onScroll={updateActiveIndex}
        onWheel={handleWheel}
      >
        {Array.from({ length: panelCount }, (_, index) => {
          const media = panelMedia[index];

          return (
            <div
              className="horizontal-scroller__item"
              aria-label={
                media
                  ? `${media.label}, panel ${index + 1} of ${panelCount}`
                  : `Placeholder ${index + 1} of ${panelCount}`
              }
              key={index}
            >
              {media?.type === 'video' ? (
                <video autoPlay loop muted playsInline preload="auto" aria-hidden="true">
                  <source src={media.src} type="video/mp4" />
                </video>
              ) : media?.type === 'image' ? (
                <img src={media.src} alt={media.label} draggable={false} />
              ) : null}
            </div>
          );
        })}
      </div>

      {children}

      <div className="horizontal-scroller__indicators" aria-label="Choose a panel">
        {Array.from({ length: panelCount }, (_, index) => (
          <button
            className="horizontal-scroller__indicator"
            aria-current={index === activeIndex ? 'true' : undefined}
            aria-label={`Show panel ${index + 1}`}
            key={index}
            onClick={() => scrollToItem(index)}
            type="button"
          />
        ))}
      </div>
    </div>
  );
}
