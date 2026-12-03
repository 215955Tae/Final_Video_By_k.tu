import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PublicWork } from '../types';
import { WorkCard } from './WorkCard';

interface NetflixCarouselProps {
  works: PublicWork[];
  columns?: 3 | 4;
  compact?: boolean;
  labelPrefix: string;
  onWatch: (work: PublicWork) => void;
  onVote: (work: PublicWork) => void;
}

export const NetflixCarousel: React.FC<NetflixCarouselProps> = ({
  works,
  columns = 3,
  compact = false,
  labelPrefix,
  onWatch,
  onVote,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(maxScroll - el.scrollLeft > 8);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    updateScrollState();

    const raf = window.requestAnimationFrame(updateScrollState);
    window.addEventListener('resize', updateScrollState);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateScrollState);
      observer?.disconnect();
    };
  }, [works.length, updateScrollState]);

  const handleSlide = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const gapPx = columns === 3 ? 24 : 20;
    const step = el.clientWidth + gapPx;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const gapClass = columns === 3 ? 'gap-6' : 'gap-5';
  const cardWidthClass =
    columns === 3
      ? 'w-[85%] sm:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)]'
      : 'w-[82%] sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-3.75rem)/4)]';

  return (
    <div className="relative group/carousel">
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => handleSlide(-1)}
          aria-label={`เลื่อนดู${labelPrefix}ก่อนหน้า`}
          className="absolute left-1.5 md:-left-5 top-[42%] -translate-y-1/2 z-20 w-10 h-14 sm:w-11 sm:h-16 rounded-full bg-white/95 dark:bg-[#0D1426]/95 border border-slate-200 dark:border-white/20 text-slate-800 dark:text-white shadow-xl backdrop-blur-md hover:bg-blue-600 hover:text-white hover:border-blue-500 dark:hover:bg-blue-600 dark:hover:border-blue-500 hover:scale-105 active:scale-95 transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {canScrollRight && (
        <button
          type="button"
          onClick={() => handleSlide(1)}
          aria-label={`เลื่อนดู${labelPrefix}ถัดไป`}
          className="absolute right-1.5 md:-right-5 top-[42%] -translate-y-1/2 z-20 w-10 h-14 sm:w-11 sm:h-16 rounded-full bg-white/95 dark:bg-[#0D1426]/95 border border-slate-200 dark:border-white/20 text-slate-800 dark:text-white shadow-xl backdrop-blur-md hover:bg-blue-600 hover:text-white hover:border-blue-500 dark:hover:bg-blue-600 dark:hover:border-blue-500 hover:scale-105 active:scale-95 transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}

      <div
        ref={trackRef}
        onScroll={updateScrollState}
        className={`flex ${gapClass} overflow-x-auto scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-1`}
      >
        {works.map((work) => (
          <div key={work.workId} className={`shrink-0 snap-start ${cardWidthClass}`}>
            <WorkCard
              work={work}
              compact={compact}
              onWatch={onWatch}
              onVote={onVote}
            />
          </div>
        ))}
      </div>
    </div>
  );
};
