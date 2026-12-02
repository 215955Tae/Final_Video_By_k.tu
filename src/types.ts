export type ClassLevel = 'ม.1' | 'ม.2' | 'ม.3' | 'ม.4' | 'ม.5' | 'ม.6';

export type WorkStatus = 'Pending' | 'Approved' | 'Rejected';

export interface PublicWork {
  workId: string;
  studentName: string;
  classLevel: ClassLevel;
  room: string;
  academicYear: string;
  workTitle: string;
  description: string;
  members: string;
  videoUrl: string;
  thumbnailUrl: string;
  voteCount: number;
  weeklyVoteCount?: number;
  status: WorkStatus;
  submitDate: string;
  driveFolderPath?: string;
}

export interface AdminWork extends PublicWork {
  studentId: string;
  fileSizeBytes?: number;
}

export interface VoteRecord {
  voteId: string;
  studentId: string;
  workId: string;
  academicYear: string;
  voteDate: string;
  voteStatus: 'Valid' | 'Void';
}

export interface StudentRecord {
  studentId: string;
  studentName: string;
  classLevel: ClassLevel;
  room: string;
  academicYear: string;
  activeStatus: 'Active' | 'Inactive';
}

export interface PublicSettings {
  siteName: string;
  currentAcademicYear: string;
  autoAcademicYear: boolean;
  maxFileSizeMB: number;
  submitOpen: boolean;
  voteOpen: boolean;
  primaryColor: string;
  requireStudentVerification: boolean;
  allowMultipleWorksPerYear: boolean;
  availableYears: string[];
  availableRooms: string[];
}

export interface AdminSettings extends PublicSettings {
  driveFolderId: string;
  spreadsheetId: string;
  gasWebAppUrl: string;
  gasLastSyncAt?: string;
  gasLastSyncError?: string;
}

export interface DashboardResponse {
  settings: PublicSettings;
  stats: {
    totalWorks: number;
    totalCreators: number;
    totalVotes: number;
    totalViews: number;
    currentYear: string;
  };
  featuredWork: PublicWork | null;
  weeklyPopularWorks: PublicWork[];
  popularWorks: PublicWork[];
  latestWorks: PublicWork[];
  yearlyTop10: PublicWork[];
  heroWorks?: PublicWork[];
  top10Works?: PublicWork[];
}

export interface GradeLeaderboardGroup {
  items: PublicWork[];
  totalVotes: number;
}

export interface HallOfFameResponse {
  selectedYear: string;
  availableYears: string[];
  yearlyTop10: PublicWork[];
  yearlyTotalVotes: number;
  allTimeTop10: Array<PublicWork & { totalAllTimeVotes: number }>;
  allTimeTotalVotes: number;
  byClassLevel: Record<ClassLevel, GradeLeaderboardGroup>;
  lastUpdated: string;
}

export interface GasDeliverableFile {
  filename: string;
  description: string;
  content: string;
}
