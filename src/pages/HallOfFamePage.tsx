import React from 'react';
import { PublicWork } from '../types';
import { LeaderboardSection } from '../components/LeaderboardSection';

interface HallOfFamePageProps {
  defaultYear: string;
  refreshSignal: number;
  onWatch: (work: PublicWork) => void;
  onVote: (work: PublicWork) => void;
}

export const HallOfFamePage: React.FC<HallOfFamePageProps> = ({
  defaultYear,
  refreshSignal,
  onWatch,
  onVote,
}) => {
  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-10">
      <LeaderboardSection
        defaultYear={defaultYear}
        refreshSignal={refreshSignal}
        onWatch={onWatch}
        onVote={onVote}
        headingAs="h1"
        sectionId="halloffame-leaderboard"
      />
    </div>
  );
};

