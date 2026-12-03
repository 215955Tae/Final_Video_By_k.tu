/**
 * STUDENT VIDEO SHOWCASE — Google Apps Script Backend (Code.gs)
 * Runtime: V8
 * Database: Google Sheets (WORKS, VOTES, STUDENTS, SETTINGS)
 * File Storage: Google Drive (Activities -> 1. ผลงานปี YYYY -> 2. ห้องเรียน Room)
 */

const CONFIG = {
  ROOT_DRIVE_FOLDER_ID: '1ikqFLptKFxL9mzb1jZW75sxDWJrGL41d', // โฟลเดอร์หลัก Activities
  SPREADSHEET_ID: '13H0F7mRSHKw2HVy2ouVWDiRnuV6-bO0f9HSGuHjUbbQ', // Google Spreadsheet ID
  SHEETS: {
    WORKS: 'WORKS',
    VOTES: 'VOTES',
    STUDENTS: 'STUDENTS',
    SETTINGS: 'SETTINGS',
  },
  VALID_CLASSES: ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'],
  TOKEN_TTL_SECONDS: 60 * 60 * 6, // 6 ชั่วโมง
};

/**
 * Web App Entry Point
 */
function resolveHtmlTemplate_(name) {
  const candidates = [name, name.toLowerCase(), name + '.html'];
  for (let i = 0; i < candidates.length; i++) {
    try {
      return HtmlService.createTemplateFromFile(candidates[i]);
    } catch (e) {
      // ลองชื่อถัดไป
    }
  }
  return null;
}

function doGet(e) {
  const page = (e && e.parameter && e.parameter.page) ? String(e.parameter.page).toLowerCase() : 'index';
  const pageMap = {
    index: 'Index',
    submit: 'Submit',
    gallery: 'Gallery',
    halloffame: 'HallOfFame',
    admin: 'Admin',
  };
  const templateName = pageMap[page] || 'Index';
  const template = resolveHtmlTemplate_(templateName);

  if (!template) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:sans-serif;padding:32px;background:#060914;color:#f8fafc;min-height:100vh;">' +
      '<h2 style="color:#60a5fa;">ยังไม่ได้สร้างไฟล์ HTML ใน Google Apps Script</h2>' +
      '<p>ไม่พบไฟล์ HTML ชื่อ <b>' + templateName + '</b> ในโปรเจกต์ Apps Script นี้</p>' +
      '<p>กรุณากดปุ่ม <b>+ (เพิ่มไฟล์) &gt; HTML</b> ทางซ้ายมือ แล้วสร้างไฟล์ให้ครบทั้ง 7 ไฟล์ (ตัวพิมพ์ใหญ่-เล็กตรงตามนี้):</p>' +
      '<ul><li>Index</li><li>Submit</li><li>Gallery</li><li>HallOfFame</li><li>Admin</li><li>Style</li><li>JavaScript</li></ul>' +
      '</div>'
    ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  template.currentPage = pageMap[page] ? page : 'index';
  template.appUrl = ScriptApp.getService().getUrl();
  template.publicSettings = getPublicSettings();

  return template
    .evaluate()
    .setTitle(template.publicSettings.siteName + ' | Student Video Showcase')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Include HTML partials (Style, JavaScript, etc.)
 */
function include(filename) {
  const candidates = [filename, String(filename).toLowerCase()];
  for (let i = 0; i < candidates.length; i++) {
    try {
      return HtmlService.createHtmlOutputFromFile(candidates[i]).getContent();
    } catch (e) {
      // ลองชื่อถัดไป
    }
  }
  return '<!-- Missing HTML include: ' + filename + ' -->';
}

/**
 * เปิด Spreadsheet จาก ID หรือจาก Active Spreadsheet
 */
function resolveSpreadsheetId_(overrideId, overrideDriveFolderId) {
  const folderId = String(overrideDriveFolderId || CONFIG.ROOT_DRIVE_FOLDER_ID || '').trim();
  const isIgnored = (val) =>
    !val ||
    val === 'GOOGLE_SHEETS_ID_CONNECTED_VIA_GAS' ||
    val === folderId ||
    val === CONFIG.ROOT_DRIVE_FOLDER_ID;

  const cleanOverride = String(overrideId || '').trim();
  if (!isIgnored(cleanOverride)) {
    return cleanOverride;
  }
  const propId = String(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID') || '').trim();
  if (!isIgnored(propId)) {
    return propId;
  }
  const configId = String(CONFIG.SPREADSHEET_ID || '').trim();
  if (!isIgnored(configId)) {
    return configId;
  }
  return '';
}

function getSpreadsheet_(overrideId, overrideDriveFolderId) {
  const targetId = resolveSpreadsheetId_(overrideId, overrideDriveFolderId);
  if (targetId) {
    try {
      return SpreadsheetApp.openById(targetId);
    } catch (e) {
      // ถ้าเปิดไม่ได้ (เช่น ใส่ Folder ID ผิดช่อง) ให้ลองหา/สร้างอัตโนมัติแทน
    }
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }

  // กรณี Standalone Script ที่ยังไม่ได้ระบุ Spreadsheet ID: ค้นหาหรือสร้างไฟล์ใหม่ในโฟลเดอร์ Activities อัตโนมัติ
  const folderId = String(overrideDriveFolderId || CONFIG.ROOT_DRIVE_FOLDER_ID || '').trim();
  const rootFolder = DriveApp.getFolderById(folderId);
  const existingSheets = rootFolder.getFilesByType(MimeType.GOOGLE_SHEETS);
  if (existingSheets.hasNext()) {
    const foundFile = existingSheets.next();
    PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', foundFile.getId());
    return SpreadsheetApp.openById(foundFile.getId());
  }

  const created = SpreadsheetApp.create('Student Video Showcase - Database');
  const createdFile = DriveApp.getFileById(created.getId());
  createdFile.moveTo(rootFolder);
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function ensureSheetsInitialized_(ss, overrideDriveFolderId) {
  const schemas = {
    WORKS: [
      'WorkID', 'StudentID', 'StudentName', 'Class', 'Room', 'AcademicYear',
      'WorkTitle', 'Description', 'Members', 'VideoURL', 'ThumbnailURL',
      'VoteCount', 'Status', 'SubmitDate'
    ],
    VOTES: [
      'VoteID', 'StudentID', 'WorkID', 'AcademicYear', 'VoteDate', 'VoteStatus'
    ],
    STUDENTS: [
      'StudentID', 'StudentName', 'Class', 'Room', 'AcademicYear', 'ActiveStatus'
    ],
    SETTINGS: [
      'siteName', 'currentAcademicYear', 'autoAcademicYear', 'driveFolderId',
      'spreadsheetId', 'maxFileSizeMB', 'submitOpen', 'voteOpen',
      'primaryColor', 'requireStudentVerification', 'allowMultipleWorksPerYear'
    ],
  };

  Object.keys(schemas).forEach((sheetName) => {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(schemas[sheetName]);
      sheet.getRange(1, 1, 1, schemas[sheetName].length).setFontWeight('bold').setBackground('#0B1120').setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
    }
  });

  // ตั้งค่าเริ่มต้นในชีต SETTINGS (แบบคอลัมน์แนวนอนแถวที่ 2)
  const settingsSheet = ss.getSheetByName(CONFIG.SHEETS.SETTINGS);
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.appendRow([
      'Student Video Showcase',
      getThaiAcademicYear_(),
      'TRUE',
      String(overrideDriveFolderId || CONFIG.ROOT_DRIVE_FOLDER_ID),
      ss.getId(),
      500,
      'TRUE',
      'TRUE',
      '#2563EB',
      'TRUE',
      'FALSE',
    ]);
  }
}

/**
 * รันครั้งแรกเพื่อสร้างชีตทั้ง 4 และโครงสร้างหัวตารางอัตโนมัติ
 */
function setupDatabaseAndDrive() {
  const ss = getSpreadsheet_();
  ensureSheetsInitialized_(ss, CONFIG.ROOT_DRIVE_FOLDER_ID);

  // ทดสอบเข้าถึงโฟลเดอร์หลัก Activities
  const rootFolder = DriveApp.getFolderById(CONFIG.ROOT_DRIVE_FOLDER_ID);
  return {
    success: true,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    rootFolderName: rootFolder.getName(),
  };
}

/**
 * อ่านค่า SETTINGS จาก Google Sheets (ใช้ภายใน Backend เท่านั้น)
 */
function getThaiAcademicYear_() {
  const now = new Date();
  const ceYear = now.getFullYear();
  const month = now.getMonth() + 1; // 1-12 (พ.ค. = 5)
  return String(month >= 5 ? ceYear + 543 : ceYear + 542);
}

function getSettingsMap_() {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.SETTINGS);
  const map = {
    siteName: 'Student Video Showcase',
    currentAcademicYear: getThaiAcademicYear_(),
    autoAcademicYear: true,
    driveFolderId: CONFIG.ROOT_DRIVE_FOLDER_ID,
    spreadsheetId: ss.getId(),
    maxFileSizeMB: 500,
    submitOpen: true,
    voteOpen: true,
    primaryColor: '#2563EB',
    requireStudentVerification: true,
    allowMultipleWorksPerYear: false,
  };

  if (!sheet || sheet.getLastRow() < 2) return map;

  const lastCol = Math.max(2, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h || '').trim());

  const applySetting = (k, rawVal) => {
    const v = String(rawVal || '').trim();
    if (!k) return;
    if (k === 'maxFileSizeMB') map.maxFileSizeMB = 500;
    else if (k === 'autoAcademicYear') map.autoAcademicYear = v.toUpperCase() === 'TRUE';
    else if (k === 'submitOpen') map.submitOpen = v.toUpperCase() === 'TRUE';
    else if (k === 'voteOpen') map.voteOpen = v.toUpperCase() === 'TRUE';
    else if (k === 'requireStudentVerification') map.requireStudentVerification = v.toUpperCase() === 'TRUE';
    else if (k === 'allowMultipleWorksPerYear') map.allowMultipleWorksPerYear = v.toUpperCase() === 'TRUE';
    else map[k] = v;
  };

  if (headers[0] === 'Key') {
    // รองรับรูปแบบ Key-Value เดิม
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    rows.forEach(([key, val]) => applySetting(String(key || '').trim(), val));
  } else {
    // รูปแบบคอลัมน์แนวนอน (แถวที่ 1 = ชื่อคอลัมน์, แถวที่ 2 = ค่าตั้งค่า)
    const vals = sheet.getRange(2, 1, 1, lastCol).getValues()[0];
    headers.forEach((k, idx) => applySetting(k, vals[idx]));
  }

  if (map.autoAcademicYear) {
    map.currentAcademicYear = getThaiAcademicYear_();
  }

  return map;
}

/**
 * คืนค่า Settings สำหรับสาธารณะ (ซ่อน Spreadsheet ID และ Drive Folder ID)
 */
function getPublicSettings() {
  const s = getSettingsMap_();
  const ss = getSpreadsheet_();
  const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const years = {};
  const rooms = {};
  years[s.currentAcademicYear] = true;

  if (worksSheet && worksSheet.getLastRow() > 1) {
    const data = worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues();
    data.forEach((r) => {
      if (r[5]) years[String(r[5]).trim()] = true;
      if (r[4]) rooms[String(r[4]).trim()] = true;
    });
  }

  return {
    siteName: s.siteName,
    currentAcademicYear: s.currentAcademicYear,
    autoAcademicYear: s.autoAcademicYear,
    maxFileSizeMB: s.maxFileSizeMB,
    submitOpen: s.submitOpen,
    voteOpen: s.voteOpen,
    primaryColor: s.primaryColor,
    requireStudentVerification: s.requireStudentVerification,
    allowMultipleWorksPerYear: s.allowMultipleWorksPerYear,
    availableYears: Object.keys(years).sort().reverse(),
    availableRooms: Object.keys(rooms).sort(),
  };
}

/**
 * สร้างหรือค้นหาโฟลเดอร์ย่อยตามโครงสร้างที่กำหนด:
 * Activities (ID: 1ikqFLptKFxL9mzb1jZW75sxDWJrGL41d)
 * └── 1. ผลงานปี {academicYear}
 *       └── 2. ห้องเรียน {room}
 *             ├── Videos
 *             └── Thumbnails
 */
function getOrCreateTargetFolders_(rootFolderId, academicYear, room) {
  const rootFolder = DriveApp.getFolderById(rootFolderId || CONFIG.ROOT_DRIVE_FOLDER_ID);
  const yearFolderName = '1. ผลงานปี ' + sanitizeFolderName_(academicYear);
  const roomFolderName = '2. ห้องเรียน ' + sanitizeFolderName_(room);

  const yearFolder = findOrCreateSubfolder_(rootFolder, yearFolderName);
  const roomFolder = findOrCreateSubfolder_(yearFolder, roomFolderName);
  const videosFolder = findOrCreateSubfolder_(roomFolder, 'Videos');
  const thumbsFolder = findOrCreateSubfolder_(roomFolder, 'Thumbnails');

  return {
    yearFolder: yearFolder,
    roomFolder: roomFolder,
    videosFolder: videosFolder,
    thumbsFolder: thumbsFolder,
  };
}

function findOrCreateSubfolder_(parentFolder, name) {
  const iter = parentFolder.getFoldersByName(name);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(name);
}

function sanitizeFolderName_(val) {
  return String(val || '').replace(/[\\/:*?"<>|]/g, '').trim();
}

/**
 * นับคะแนนโหวตจริงจากชีต VOTES (ป้องกันความคลาดเคลื่อน)
 */
function getRealVoteCountMap_(ss) {
  const votesSheet = ss.getSheetByName(CONFIG.SHEETS.VOTES);
  const countMap = {};
  if (!votesSheet || votesSheet.getLastRow() < 2) return countMap;

  const rows = votesSheet.getRange(2, 1, votesSheet.getLastRow() - 1, 6).getValues();
  rows.forEach((r) => {
    const workId = String(r[2] || '').trim();
    const voteStatus = String(r[5] || 'Valid').trim();
    if (workId && voteStatus === 'Valid') {
      countMap[workId] = (countMap[workId] || 0) + 1;
    }
  });
  return countMap;
}

/**
 * แปลงแถวจากชีต WORKS เป็น Object สาธารณะ (ไม่เปิดเผย StudentID)
 */
function mapWorkRowPublic_(row, voteMap) {
  const workId = String(row[0] || '');
  const realVotes = voteMap[workId] !== undefined ? voteMap[workId] : (Number(row[11]) || 0);
  return {
    workId: workId,
    studentName: String(row[2] || ''),
    classLevel: String(row[3] || ''),
    room: String(row[4] || ''),
    academicYear: String(row[5] || ''),
    workTitle: String(row[6] || ''),
    description: String(row[7] || ''),
    members: String(row[8] || ''),
    videoUrl: String(row[9] || ''),
    thumbnailUrl: String(row[10] || ''),
    voteCount: realVotes,
    status: String(row[12] || 'Pending'),
    submitDate: row[13] instanceof Date ? row[13].toISOString() : String(row[13] || ''),
  };
}

/**
 * หน้า 1: ข้อมูล Dashboard สาธารณะ
 */
function getDashboardData() {
  const ss = getSpreadsheet_();
  const settings = getPublicSettings();
  const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const voteMap = getRealVoteCountMap_(ss);

  if (!worksSheet || worksSheet.getLastRow() < 2) {
    return {
      settings: settings,
      stats: { totalWorks: 0, totalCreators: 0, totalVotes: 0, currentYear: settings.currentAcademicYear },
      popularWorks: [],
      latestWorks: [],
      yearlyTop10: [],
    };
  }

  const rows = worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues();
  const creators = {};
  const approved = [];

  rows.forEach((r) => {
    if (String(r[12]) === 'Approved') {
      creators[String(r[1]) + '-' + String(r[5])] = true;
      approved.push(mapWorkRowPublic_(r, voteMap));
    }
  });

  let totalVotes = 0;
  Object.keys(voteMap).forEach((k) => { totalVotes += voteMap[k]; });

  const popularWorks = approved.slice().sort((a, b) => b.voteCount - a.voteCount).slice(0, 12);
  const latestWorks = approved.slice().sort((a, b) => b.submitDate.localeCompare(a.submitDate)).slice(0, 12);
  const yearlyTop10 = approved
    .filter((w) => w.academicYear === settings.currentAcademicYear)
    .sort((a, b) => b.voteCount - a.voteCount)
    .slice(0, 10);

  return {
    settings: settings,
    stats: {
      totalWorks: approved.length,
      totalCreators: Object.keys(creators).length,
      totalVotes: totalVotes,
      currentYear: settings.currentAcademicYear,
    },
    popularWorks: popularWorks,
    latestWorks: latestWorks,
    yearlyTop10: yearlyTop10,
  };
}

/**
 * หน้า 3: คลังผลงานทั้งหมด (รองรับตัวกรองหลายเงื่อนไขพร้อมกัน)
 */
function getApprovedWorks(filters) {
  const f = filters || {};
  const ss = getSpreadsheet_();
  const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const voteMap = getRealVoteCountMap_(ss);
  if (!worksSheet || worksSheet.getLastRow() < 2) {
    return { items: [], total: 0, page: 1, totalPages: 1 };
  }

  const search = String(f.search || '').trim().toLowerCase();
  const classLevel = String(f.classLevel || '').trim();
  const room = String(f.room || '').trim();
  const academicYear = String(f.academicYear || '').trim();
  const sort = String(f.sort || 'latest');
  const page = Math.max(1, Number(f.page) || 1);
  const limit = Math.min(24, Math.max(1, Number(f.limit) || 9));

  const rows = worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues();
  let list = rows
    .filter((r) => String(r[12]) === 'Approved')
    .map((r) => mapWorkRowPublic_(r, voteMap));

  if (search) {
    list = list.filter((w) =>
      w.workTitle.toLowerCase().includes(search) ||
      w.studentName.toLowerCase().includes(search) ||
      w.members.toLowerCase().includes(search) ||
      w.workId.toLowerCase().includes(search)
    );
  }
  if (classLevel && classLevel !== 'ALL') {
    list = list.filter((w) => w.classLevel === classLevel);
  }
  if (room && room !== 'ALL') {
    list = list.filter((w) => w.room.toLowerCase() === room.toLowerCase());
  }
  if (academicYear && academicYear !== 'ALL') {
    list = list.filter((w) => w.academicYear === academicYear);
  }

  if (sort === 'votes') {
    list.sort((a, b) => b.voteCount - a.voteCount || b.submitDate.localeCompare(a.submitDate));
  } else {
    list.sort((a, b) => b.submitDate.localeCompare(a.submitDate));
  }

  const total = list.length;
  const start = (page - 1) * limit;
  return {
    items: list.slice(start, start + limit),
    total: total,
    page: page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

/**
 * หน้า 4: หอเกียรติยศ (Yearly Top 10 และ All-Time Top 10 จากฐานข้อมูลจริง)
 */
function getHallOfFame(academicYear) {
  const ss = getSpreadsheet_();
  const settings = getPublicSettings();
  const selectedYear = String(academicYear || settings.currentAcademicYear);
  const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const voteMap = getRealVoteCountMap_(ss);

  if (!worksSheet || worksSheet.getLastRow() < 2) {
    return {
      selectedYear: selectedYear,
      availableYears: settings.availableYears,
      yearlyTop10: [],
      allTimeTop10: [],
    };
  }

  const rows = worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues();
  const approved = rows
    .filter((r) => String(r[12]) === 'Approved')
    .map((r) => mapWorkRowPublic_(r, voteMap));

  const yearlyTop10 = approved
    .filter((w) => w.academicYear === selectedYear)
    .sort((a, b) => b.voteCount - a.voteCount || a.submitDate.localeCompare(b.submitDate))
    .slice(0, 10);

  const allTimeTop10 = approved
    .slice()
    .sort((a, b) => b.voteCount - a.voteCount || a.submitDate.localeCompare(b.submitDate))
    .slice(0, 10);

  return {
    selectedYear: selectedYear,
    availableYears: settings.availableYears,
    yearlyTop10: yearlyTop10,
    allTimeTop10: allTimeTop10,
  };
}

/**
 * สร้าง Google Drive Resumable Upload Session สำหรับวิดีโอขนาดใหญ่ (>= 50 MB ถึง 500 MB)
 */
function createDriveResumableSession(payload) {
  const settings = getSettingsMap_();
  if (!settings.submitOpen) {
    return { success: false, error: 'ขณะนี้ระบบปิดรับการส่งผลงานชั่วคราว' };
  }

  const studentName = String(payload.studentName || '').trim();
  const studentId = String(payload.studentId || '').trim();
  const classLevel = String(payload.classLevel || '').trim();
  const room = sanitizeFolderName_(payload.room || '');
  const academicYear = sanitizeFolderName_(payload.academicYear || settings.currentAcademicYear);
  const workTitle = String(payload.workTitle || '').trim();
  const description = String(payload.description || '').trim();
  const fileName = String(payload.fileName || '').trim();
  const fileSize = Number(payload.fileSize || 0);

  if (!studentName || !studentId || CONFIG.VALID_CLASSES.indexOf(classLevel) === -1 || !room || !academicYear || !workTitle || !description) {
    return { success: false, error: 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน' };
  }
  if (!fileName.toLowerCase().endsWith('.mp4')) {
    return { success: false, error: 'รองรับเฉพาะไฟล์วิดีโอสกุล .MP4 เท่านั้น' };
  }
  const maxBytes = settings.maxFileSizeMB * 1024 * 1024;
  if (!fileSize || fileSize <= 0 || fileSize > maxBytes) {
    return { success: false, error: 'ขนาดไฟล์เกินกำหนดสูงสุด (' + settings.maxFileSizeMB + ' MB)' };
  }

  const ss = getSpreadsheet_();
  if (settings.requireStudentVerification && !isEligibleStudent_(ss, studentId, academicYear)) {
    return { success: false, error: 'ไม่พบรหัสนักเรียน ' + studentId + ' ในรายชื่อผู้มีสิทธิ์ปีการศึกษา ' + academicYear };
  }

  const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const existingRows = worksSheet.getLastRow() > 1 ? worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues() : [];
  const dupTitle = existingRows.some((r) =>
    String(r[1]).trim() === studentId &&
    String(r[5]).trim() === academicYear &&
    String(r[6]).trim().toLowerCase() === workTitle.toLowerCase()
  );
  if (dupTitle) {
    return { success: false, error: 'คุณได้ส่งผลงานชื่อนี้ในปีการศึกษานี้ไปแล้ว' };
  }
  if (!settings.allowMultipleWorksPerYear) {
    const dupStudent = existingRows.some((r) =>
      String(r[1]).trim() === studentId &&
      String(r[5]).trim() === academicYear &&
      String(r[12]).trim() !== 'Rejected'
    );
    if (dupStudent) {
      return { success: false, error: 'รหัสนักเรียน ' + studentId + ' ได้ส่งผลงานในปีการศึกษา ' + academicYear + ' แล้ว' };
    }
  }

  const yearCount = existingRows.filter((r) => String(r[5]).trim() === academicYear).length + 1;
  const tempWorkId = 'VID-' + academicYear + '-' + ('0000' + yearCount).slice(-4);
  const folders = getOrCreateTargetFolders_(settings.driveFolderId, academicYear, room);

  const reqHeaders = {
    Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
    'X-Upload-Content-Type': 'video/mp4',
    'X-Upload-Content-Length': String(fileSize),
  };
  if (payload.origin) {
    reqHeaders.Origin = String(payload.origin);
  }

  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'post',
    contentType: 'application/json; charset=UTF-8',
    headers: reqHeaders,
    payload: JSON.stringify({
      name: tempWorkId + '.mp4',
      mimeType: 'video/mp4',
      parents: [folders.videosFolder.getId()],
    }),
    muteHttpExceptions: true,
  });

  const code = res.getResponseCode();
  const headers = res.getHeaders();
  const uploadUrl = headers.Location || headers.location;
  if (code < 200 || code >= 300 || !uploadUrl) {
    return { success: false, error: 'ไม่สามารถเปิดช่องทางอัปโหลด Google Drive ได้ (HTTP ' + code + ')' };
  }

  return { success: true, uploadUrl: uploadUrl };
}

/**
 * หน้า 2: ส่งผลงานและอัปโหลดไฟล์ลง Google Drive + Google Sheets
 * รองรับทั้ง Resumable Upload (>= 50 MB) และ Base64 fallback
 */
function submitWork(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const settings = getSettingsMap_();
    if (!settings.submitOpen) {
      return { success: false, error: 'ขณะนี้ระบบปิดรับการส่งผลงานชั่วคราว' };
    }

    const studentName = String(payload.studentName || '').trim();
    const studentId = String(payload.studentId || '').trim();
    const classLevel = String(payload.classLevel || '').trim();
    const room = sanitizeFolderName_(payload.room || '');
    const academicYear = sanitizeFolderName_(payload.academicYear || settings.currentAcademicYear);
    const workTitle = String(payload.workTitle || '').trim();
    const description = String(payload.description || '').trim();
    const members = String(payload.members || '').trim();

    if (!studentName || !studentId || CONFIG.VALID_CLASSES.indexOf(classLevel) === -1 || !room || !academicYear || !workTitle || !description) {
      return { success: false, error: 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน' };
    }

    const ss = getSpreadsheet_();

    // ตรวจสอบสิทธิ์นักเรียนกับชีต STUDENTS
    if (settings.requireStudentVerification) {
      if (!isEligibleStudent_(ss, studentId, academicYear)) {
        return { success: false, error: 'ไม่พบรหัสนักเรียน ' + studentId + ' ในรายชื่อผู้มีสิทธิ์ปีการศึกษา ' + academicYear };
      }
    }

    // ป้องกันการส่งข้อมูลซ้ำ
    const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
    const existingRows = worksSheet.getLastRow() > 1 ? worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues() : [];

    const dupTitle = existingRows.some((r) =>
      String(r[1]).trim() === studentId &&
      String(r[5]).trim() === academicYear &&
      String(r[6]).trim().toLowerCase() === workTitle.toLowerCase()
    );
    if (dupTitle) {
      return { success: false, error: 'คุณได้ส่งผลงานชื่อนี้ในปีการศึกษานี้ไปแล้ว' };
    }

    if (!settings.allowMultipleWorksPerYear) {
      const dupStudent = existingRows.some((r) =>
        String(r[1]).trim() === studentId &&
        String(r[5]).trim() === academicYear &&
        String(r[12]).trim() !== 'Rejected'
      );
      if (dupStudent) {
        return { success: false, error: 'รหัสนักเรียน ' + studentId + ' ได้ส่งผลงานในปีการศึกษา ' + academicYear + ' แล้ว' };
      }
    }

    // สร้าง WorkID อัตโนมัติ
    const yearCount = existingRows.filter((r) => String(r[5]).trim() === academicYear).length + 1;
    const workId = 'VID-' + academicYear + '-' + ('0000' + yearCount).slice(-4);

    // สร้างโฟลเดอร์ Google Drive ตามโครงสร้าง Activities -> 1. ผลงานปี ... -> 2. ห้องเรียน ...
    const folders = getOrCreateTargetFolders_(settings.driveFolderId, academicYear, room);

    let videoUrl = '';
    if (payload.uploadedVideoFileId) {
      // กรณีอัปโหลดผ่าน Resumable Upload API โดยตรงสำหรับไฟล์ขนาดใหญ่
      const file = DriveApp.getFileById(String(payload.uploadedVideoFileId));
      file.setName(workId + '.mp4');
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      videoUrl = 'https://drive.google.com/file/d/' + file.getId() + '/preview';
    } else if (payload.videoBase64) {
      const videoBytes = Utilities.base64Decode(payload.videoBase64);
      const maxBytes = settings.maxFileSizeMB * 1024 * 1024;
      if (videoBytes.length > maxBytes) {
        return { success: false, error: 'ขนาดไฟล์เกินกำหนดสูงสุด (' + settings.maxFileSizeMB + ' MB)' };
      }
      const videoBlob = Utilities.newBlob(videoBytes, 'video/mp4', workId + '.mp4');
      const savedVideo = folders.videosFolder.createFile(videoBlob);
      savedVideo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      videoUrl = 'https://drive.google.com/file/d/' + savedVideo.getId() + '/preview';
    } else {
      return { success: false, error: 'กรุณาแนบไฟล์วิดีโอ (.mp4)' };
    }

    let thumbnailUrl = '';
    if (payload.thumbBase64 && payload.thumbMime) {
      const thumbBytes = Utilities.base64Decode(payload.thumbBase64);
      const ext = payload.thumbMime === 'image/png' ? '.png' : '.jpg';
      const thumbBlob = Utilities.newBlob(thumbBytes, payload.thumbMime, workId + ext);
      const savedThumb = folders.thumbsFolder.createFile(thumbBlob);
      savedThumb.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      thumbnailUrl = 'https://drive.google.com/thumbnail?id=' + savedThumb.getId() + '&sz=w1000';
    }

    worksSheet.appendRow([
      workId,
      studentId,
      studentName,
      classLevel,
      room,
      academicYear,
      workTitle,
      description,
      members || studentName,
      videoUrl,
      thumbnailUrl,
      0,
      'Pending',
      new Date(),
    ]);

    return {
      success: true,
      workId: workId,
      videoUrl: videoUrl,
      message: 'ส่งผลงานสำเร็จ! รหัสผลงานของคุณคือ ' + workId,
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ระบบโหวต (Voting System) — ใช้ LockService ป้องกันการบันทึกซ้ำพร้อมกัน
 */
function castVote(studentId, workId) {
  const cleanStudentId = String(studentId || '').trim();
  const cleanWorkId = String(workId || '').trim();

  if (!cleanStudentId || !cleanWorkId) {
    return { success: false, error: 'กรุณากรอกรหัสนักเรียนให้ครบถ้วน' };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    return { success: false, error: 'มีผู้ใช้งานกำลังโหวตพร้อมกันจำนวนมาก กรุณาลองอีกครั้ง' };
  }

  try {
    const settings = getSettingsMap_();
    if (!settings.voteOpen) {
      return { success: false, error: 'ขณะนี้ระบบปิดรับการโหวตชั่วคราว' };
    }

    const ss = getSpreadsheet_();
    const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
    const votesSheet = ss.getSheetByName(CONFIG.SHEETS.VOTES);

    if (!worksSheet || worksSheet.getLastRow() < 2) {
      return { success: false, error: 'ไม่พบข้อมูลผลงาน' };
    }

    const worksRows = worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues();
    let targetRowIndex = -1;
    let targetWork = null;

    for (let i = 0; i < worksRows.length; i++) {
      if (String(worksRows[i][0]).trim() === cleanWorkId && String(worksRows[i][12]).trim() === 'Approved') {
        targetRowIndex = i + 2;
        targetWork = worksRows[i];
        break;
      }
    }

    if (!targetWork) {
      return { success: false, error: 'ไม่พบผลงาน หรือผลงานยังไม่ได้รับการอนุมัติ' };
    }

    const workYear = String(targetWork[5]).trim();

    // ตรวจสอบสิทธิ์จากชีต STUDENTS
    if (settings.requireStudentVerification && !isEligibleStudent_(ss, cleanStudentId, workYear)) {
      return { success: false, error: 'ไม่พบรหัสนักเรียน ' + cleanStudentId + ' ในรายชื่อผู้มีสิทธิ์โหวตปีการศึกษา ' + workYear };
    }

    // ตรวจสอบเงื่อนไข Unique Condition: StudentID + AcademicYear ในชีต VOTES
    if (votesSheet.getLastRow() > 1) {
      const voteRows = votesSheet.getRange(2, 1, votesSheet.getLastRow() - 1, 6).getValues();
      const alreadyVoted = voteRows.some((v) =>
        String(v[1]).trim() === cleanStudentId &&
        String(v[3]).trim() === workYear &&
        String(v[5] || 'Valid').trim() === 'Valid'
      );
      if (alreadyVoted) {
        return {
          success: false,
          alreadyVoted: true,
          error: 'รหัสนักเรียน ' + cleanStudentId + ' ได้ใช้สิทธิ์โหวตในปีการศึกษา ' + workYear + ' ไปแล้ว',
        };
      }
    }

    let maxSeq = 0;
    const prefix = 'VOTE-' + workYear + '-';
    if (votesSheet.getLastRow() > 1) {
      const existingIds = votesSheet.getRange(2, 1, votesSheet.getLastRow() - 1, 1).getValues();
      existingIds.forEach((r) => {
        const idStr = String(r[0] || '').trim();
        if (idStr.indexOf(prefix) === 0) {
          const num = parseInt(idStr.slice(prefix.length), 10);
          if (!isNaN(num) && num > maxSeq) maxSeq = num;
        }
      });
    }
    const nextSeq = maxSeq + 1;
    const voteId = prefix + ('0000' + nextSeq).slice(-4);
    votesSheet.appendRow([voteId, cleanStudentId, cleanWorkId, workYear, new Date(), 'Valid']);

    // อัปเดตคะแนนโหวตจริงลงชีต WORKS
    const voteMap = getRealVoteCountMap_(ss);
    const updatedCount = voteMap[cleanWorkId] || 1;
    worksSheet.getRange(targetRowIndex, 12).setValue(updatedCount);

    return {
      success: true,
      workId: cleanWorkId,
      voteCount: updatedCount,
      academicYear: workYear,
      message: 'บันทึกคะแนนโหวตสำเร็จ!',
    };
  } finally {
    lock.releaseLock();
  }
}

function isEligibleStudent_(ss, studentId, academicYear) {
  const sid = String(studentId || '').trim();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.STUDENTS);
  if (sheet && sheet.getLastRow() >= 2) {
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === sid && String(rows[i][4]).trim() === academicYear) {
        return String(rows[i][5]).trim() === 'Active';
      }
    }
  }
  if (/^\d{5}$/.test(sid)) {
    const num = Number(sid);
    return num >= 10000 && num <= 50000;
  }
  return false;
}

/**
 * ==================== ADMIN AUTHENTICATION & API ====================
 * ตั้งรหัสผ่าน Admin ครั้งแรกผ่านฟังก์ชัน setAdminPasswordInProperties('YourStrongPass')
 * ใน Apps Script Editor หรือผ่านหน้าตั้งค่าครั้งแรก
 */
function setAdminPasswordInProperties(plainPassword) {
  if (!plainPassword || String(plainPassword).length < 6) {
    throw new Error('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  const salt = Utilities.getUuid();
  const digest = computeSha256Hex_(salt + ':' + plainPassword);
  PropertiesService.getScriptProperties().setProperties({
    ADMIN_SALT: salt,
    ADMIN_HASH: digest,
  });
  return { success: true };
}

function computeSha256Hex_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map((b) => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

function adminAuthStatus() {
  const props = PropertiesService.getScriptProperties();
  return { hasPassword: Boolean(props.getProperty('ADMIN_HASH')) };
}

function adminSetupFirstRun(password) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ADMIN_HASH')) {
    return { success: false, error: 'ตั้งค่ารหัสผ่านผู้ดูแลระบบไว้แล้ว' };
  }
  setAdminPasswordInProperties(password);
  return adminLogin(password);
}

function adminLogin(password) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('ADMIN_SALT');
  const hash = props.getProperty('ADMIN_HASH');
  if (!salt || !hash) {
    return { success: false, error: 'ยังไม่ได้ตั้งค่ารหัสผ่านผู้ดูแลระบบ' };
  }
  if (computeSha256Hex_(salt + ':' + String(password || '')) !== hash) {
    return { success: false, error: 'รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง' };
  }
  const token = Utilities.getUuid() + '-' + Utilities.getUuid();
  CacheService.getScriptCache().put('ADMIN_TOKEN_' + token, '1', CONFIG.TOKEN_TTL_SECONDS);
  return { success: true, token: token };
}

function assertAdmin_(token) {
  if (!token) throw new Error('Unauthorized');
  const valid = CacheService.getScriptCache().get('ADMIN_TOKEN_' + String(token));
  if (!valid) throw new Error('Session expired or unauthorized');
}

function adminGetOverview(token) {
  assertAdmin_(token);
  const ss = getSpreadsheet_();
  const voteMap = getRealVoteCountMap_(ss);

  const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const works = worksSheet.getLastRow() > 1
    ? worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues().map((r) => ({
        workId: String(r[0]),
        studentId: String(r[1]),
        studentName: String(r[2]),
        classLevel: String(r[3]),
        room: String(r[4]),
        academicYear: String(r[5]),
        workTitle: String(r[6]),
        description: String(r[7]),
        members: String(r[8]),
        videoUrl: String(r[9]),
        thumbnailUrl: String(r[10]),
        voteCount: voteMap[String(r[0])] || Number(r[11]) || 0,
        status: String(r[12]),
        submitDate: r[13] instanceof Date ? r[13].toISOString() : String(r[13]),
      }))
    : [];

  const studentsSheet = ss.getSheetByName(CONFIG.SHEETS.STUDENTS);
  const students = studentsSheet.getLastRow() > 1
    ? studentsSheet.getRange(2, 1, studentsSheet.getLastRow() - 1, 6).getValues().map((r) => ({
        studentId: String(r[0]),
        studentName: String(r[1]),
        classLevel: String(r[2]),
        room: String(r[3]),
        academicYear: String(r[4]),
        activeStatus: String(r[5]),
      }))
    : [];

  const votesSheet = ss.getSheetByName(CONFIG.SHEETS.VOTES);
  const votes = votesSheet.getLastRow() > 1
    ? votesSheet.getRange(2, 1, votesSheet.getLastRow() - 1, 6).getValues().map((r) => ({
        voteId: String(r[0]),
        studentId: String(r[1]),
        workId: String(r[2]),
        academicYear: String(r[3]),
        voteDate: r[4] instanceof Date ? r[4].toISOString() : String(r[4]),
        voteStatus: String(r[5] || 'Valid'),
      }))
    : [];

  return {
    works: works.reverse(),
    students: students,
    votes: votes.reverse(),
    settings: getSettingsMap_(),
  };
}

function adminUpdateWorkStatus(token, workId, newStatus) {
  assertAdmin_(token);
  if (['Pending', 'Approved', 'Rejected'].indexOf(newStatus) === -1) {
    throw new Error('Invalid status');
  }
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 14).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === String(workId)) {
      sheet.getRange(i + 2, 13).setValue(newStatus);
      return { success: true };
    }
  }
  return { success: false, error: 'ไม่พบผลงาน' };
}

function adminDeleteWork(token, workId) {
  assertAdmin_(token);
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 14).getValues();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0]) === String(workId)) {
      sheet.deleteRow(i + 2);
      return { success: true };
    }
  }
  return { success: false };
}

function adminSaveStudent(token, student) {
  assertAdmin_(token);
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.STUDENTS);
  const rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues() : [];

  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === String(student.studentId) && String(rows[i][4]) === String(student.academicYear)) {
      sheet.getRange(i + 2, 2, 1, 5).setValues([[
        student.studentName, student.classLevel, student.room, student.academicYear, student.activeStatus || 'Active'
      ]]);
      return { success: true };
    }
  }
  sheet.appendRow([
    student.studentId, student.studentName, student.classLevel, student.room, student.academicYear, student.activeStatus || 'Active'
  ]);
  return { success: true };
}

function adminUpdateSettings(token, newSettings) {
  assertAdmin_(token);
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.SETTINGS);
  const lastCol = Math.max(2, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h || '').trim());
  const keys = Object.keys(newSettings || {});

  if (headers[0] === 'Key') {
    const rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues() : [];
    keys.forEach((k) => {
      let val = k === 'maxFileSizeMB' ? 500 : newSettings[k];
      if (typeof val === 'boolean') val = val ? 'TRUE' : 'FALSE';
      let found = false;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === k) {
          sheet.getRange(i + 2, 2).setValue(String(val));
          found = true;
          break;
        }
      }
      if (!found) sheet.appendRow([k, String(val), '']);
    });
  } else {
    keys.forEach((k) => {
      let val = k === 'maxFileSizeMB' ? 500 : newSettings[k];
      if (typeof val === 'boolean') val = val ? 'TRUE' : 'FALSE';
      let colIdx = headers.indexOf(k);
      if (colIdx === -1) {
        colIdx = headers.length;
        headers.push(k);
        sheet.getRange(1, colIdx + 1).setValue(k);
      }
      sheet.getRange(2, colIdx + 1).setValue(String(val));
    });
  }
  return { success: true };
}

/**
 * ==================== WEB APP BRIDGE API (doPost) ====================
 * รองรับการซิงค์ข้อมูลจาก Web App เข้าสู่ Google Sheets & Google Drive โดยตรง
 */
function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const action = String(payload.action || '').trim();

    if (action === 'ping') {
      const driveId = String(payload.driveFolderId || CONFIG.ROOT_DRIVE_FOLDER_ID).trim();
      const ss = getSpreadsheet_(payload.spreadsheetId, driveId);
      ensureSheetsInitialized_(ss, driveId);
      const rootFolder = DriveApp.getFolderById(driveId);
      return jsonResponse_({
        success: true,
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        rootFolderId: rootFolder.getId(),
        rootFolderName: rootFolder.getName(),
      });
    }

    if (action === 'initDriveUpload') {
      const driveId = String(payload.driveFolderId || CONFIG.ROOT_DRIVE_FOLDER_ID).trim();
      const academicYear = sanitizeFolderName_(payload.academicYear || getThaiAcademicYear_());
      const room = sanitizeFolderName_(payload.room || 'M1.1');
      const workId = sanitizeFolderName_(payload.workId || ('VID-' + academicYear + '-TEMP'));
      const fileSize = Number(payload.fileSize || 0);
      const folders = getOrCreateTargetFolders_(driveId, academicYear, room);

      const reqHeaders = {
        Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
        'X-Upload-Content-Type': 'video/mp4',
      };
      if (fileSize > 0) {
        reqHeaders['X-Upload-Content-Length'] = String(fileSize);
      }
      if (payload.origin) {
        reqHeaders.Origin = String(payload.origin);
      }

      const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
        method: 'post',
        contentType: 'application/json; charset=UTF-8',
        headers: reqHeaders,
        payload: JSON.stringify({
          name: workId + '.mp4',
          mimeType: 'video/mp4',
          parents: [folders.videosFolder.getId()],
        }),
        muteHttpExceptions: true,
      });

      const code = res.getResponseCode();
      const headers = res.getHeaders();
      const uploadUrl = headers.Location || headers.location;
      if (code < 200 || code >= 300 || !uploadUrl) {
        return jsonResponse_({
          success: false,
          error: 'ไม่สามารถเปิด Resumable Upload บน Google Drive ได้ (HTTP ' + code + ')',
        });
      }
      return jsonResponse_({ success: true, uploadUrl: uploadUrl });
    }

    if (action === 'syncWork') {
      return jsonResponse_(syncWorkFromBridge_(payload));
    }

    if (action === 'syncVote') {
      return jsonResponse_(syncVoteFromBridge_(payload));
    }

    if (action === 'updateVoteStatus') {
      return jsonResponse_(updateVoteStatusFromBridge_(payload));
    }

    if (action === 'deleteVote') {
      return jsonResponse_(deleteVoteFromBridge_(payload));
    }

    if (action === 'clearVotes') {
      return jsonResponse_(clearVotesFromBridge_(payload));
    }

    if (action === 'updateWorkStatus') {
      return jsonResponse_(updateWorkStatusFromBridge_(payload));
    }

    if (action === 'deleteWork') {
      return jsonResponse_(deleteWorkFromBridge_(payload));
    }

    if (action === 'exportAll') {
      return jsonResponse_(exportAllFromBridge_(payload));
    }

    return jsonResponse_({ success: false, error: 'Unknown bridge action: ' + action });
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function syncWorkFromBridge_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const driveId = String(payload.driveFolderId || CONFIG.ROOT_DRIVE_FOLDER_ID).trim();
    const ss = getSpreadsheet_(payload.spreadsheetId, driveId);
    ensureSheetsInitialized_(ss, driveId);

    const w = payload.work || {};
    const workId = String(w.workId || '').trim();
    if (!workId) return { success: false, error: 'Missing workId' };

    const academicYear = sanitizeFolderName_(w.academicYear || getThaiAcademicYear_());
    const room = sanitizeFolderName_(w.room || 'M1.1');
    const folders = getOrCreateTargetFolders_(driveId, academicYear, room);

    let videoUrl = String(w.videoUrl || '');
    if (payload.uploadedVideoFileId) {
      const file = DriveApp.getFileById(String(payload.uploadedVideoFileId));
      file.setName(workId + '.mp4');
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      videoUrl = 'https://drive.google.com/file/d/' + file.getId() + '/preview';
    } else if (payload.videoBase64) {
      const existingVidIter = folders.videosFolder.getFilesByName(workId + '.mp4');
      if (existingVidIter.hasNext()) {
        const existingFile = existingVidIter.next();
        existingFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        videoUrl = 'https://drive.google.com/file/d/' + existingFile.getId() + '/preview';
      } else {
        const videoBytes = Utilities.base64Decode(payload.videoBase64);
        const videoBlob = Utilities.newBlob(videoBytes, 'video/mp4', workId + '.mp4');
        const savedVideo = folders.videosFolder.createFile(videoBlob);
        savedVideo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        videoUrl = 'https://drive.google.com/file/d/' + savedVideo.getId() + '/preview';
      }
    }

    let thumbnailUrl = String(w.thumbnailUrl || '');
    if (payload.thumbBase64 && payload.thumbMime) {
      const ext = payload.thumbMime === 'image/png' ? '.png' : payload.thumbMime === 'image/webp' ? '.webp' : '.jpg';
      const existingThumbIter = folders.thumbsFolder.getFilesByName(workId + ext);
      if (existingThumbIter.hasNext()) {
        const existingThumb = existingThumbIter.next();
        existingThumb.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        thumbnailUrl = 'https://drive.google.com/thumbnail?id=' + existingThumb.getId() + '&sz=w1000';
      } else {
        const thumbBytes = Utilities.base64Decode(payload.thumbBase64);
        const thumbBlob = Utilities.newBlob(thumbBytes, payload.thumbMime, workId + ext);
        const savedThumb = folders.thumbsFolder.createFile(thumbBlob);
        savedThumb.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        thumbnailUrl = 'https://drive.google.com/thumbnail?id=' + savedThumb.getId() + '&sz=w1000';
      }
    }

    const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
    const lastRow = worksSheet.getLastRow();
    const rowValues = [
      workId,
      String(w.studentId || ''),
      String(w.studentName || ''),
      String(w.classLevel || ''),
      room,
      academicYear,
      String(w.workTitle || ''),
      String(w.description || ''),
      String(w.members || w.studentName || ''),
      videoUrl,
      thumbnailUrl,
      Number(w.voteCount || 0),
      String(w.status || 'Pending'),
      w.submitDate ? new Date(w.submitDate) : new Date(),
    ];

    let updated = false;
    if (lastRow > 1) {
      const ids = worksSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]).trim() === workId) {
          // Preserve existing Drive URLs if bridge call didn't re-upload files
          const existingRow = worksSheet.getRange(i + 2, 1, 1, 14).getValues()[0];
          if (!payload.uploadedVideoFileId && !payload.videoBase64 && String(existingRow[9] || '').indexOf('drive.google.com') !== -1) {
            rowValues[9] = existingRow[9];
          }
          if (!payload.thumbBase64 && String(existingRow[10] || '').indexOf('drive.google.com') !== -1) {
            rowValues[10] = existingRow[10];
          }
          worksSheet.getRange(i + 2, 1, 1, 14).setValues([rowValues]);
          updated = true;
          break;
        }
      }
    }
    if (!updated) {
      worksSheet.appendRow(rowValues);
    }

    return {
      success: true,
      workId: workId,
      videoUrl: rowValues[9],
      thumbnailUrl: rowValues[10],
      spreadsheetUrl: ss.getUrl(),
    };
  } finally {
    lock.releaseLock();
  }
}

function syncVoteFromBridge_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_(payload.spreadsheetId, payload.driveFolderId);
    ensureSheetsInitialized_(ss, payload.driveFolderId);
    const v = payload.vote || {};
    const voteId = String(v.voteId || '').trim();
    const workId = String(v.workId || '').trim();
    if (!voteId || !workId) return { success: false, error: 'Missing voteId or workId' };

    const votesSheet = ss.getSheetByName(CONFIG.SHEETS.VOTES);
    const lastRow = votesSheet.getLastRow();
    let exists = false;
    if (lastRow > 1) {
      const ids = votesSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]).trim() === voteId) {
          votesSheet.getRange(i + 2, 6).setValue(String(v.voteStatus || 'Valid'));
          exists = true;
          break;
        }
      }
    }
    if (!exists) {
      votesSheet.appendRow([
        voteId,
        String(v.studentId || ''),
        workId,
        String(v.academicYear || ''),
        v.voteDate ? new Date(v.voteDate) : new Date(),
        String(v.voteStatus || 'Valid'),
      ]);
    }

    const voteMap = getRealVoteCountMap_(ss);
    const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
    if (worksSheet && worksSheet.getLastRow() > 1) {
      const rows = worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 1).getValues();
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]).trim() === workId) {
          const nextCount = voteMap[workId] !== undefined ? voteMap[workId] : Number(payload.voteCount || 0);
          worksSheet.getRange(i + 2, 12).setValue(nextCount);
          break;
        }
      }
    }

    return { success: true, voteId: voteId };
  } finally {
    lock.releaseLock();
  }
}

function updateVoteStatusFromBridge_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_(payload.spreadsheetId, payload.driveFolderId);
    ensureSheetsInitialized_(ss, payload.driveFolderId);
    const voteId = String(payload.voteId || '').trim();
    const voteStatus = String(payload.voteStatus || '').trim() === 'Void' ? 'Void' : 'Valid';
    let workId = String(payload.workId || '').trim();
    const votesSheet = ss.getSheetByName(CONFIG.SHEETS.VOTES);
    if (!votesSheet || votesSheet.getLastRow() < 2) {
      return { success: false, error: 'VOTES sheet is empty' };
    }
    const rows = votesSheet.getRange(2, 1, votesSheet.getLastRow() - 1, 6).getValues();
    let found = false;
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === voteId) {
        votesSheet.getRange(i + 2, 6).setValue(voteStatus);
        if (!workId) workId = String(rows[i][2] || '').trim();
        found = true;
        break;
      }
    }
    if (!found) {
      return { success: false, error: 'Vote not found in VOTES sheet' };
    }

    if (workId) {
      const voteMap = getRealVoteCountMap_(ss);
      const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
      if (worksSheet && worksSheet.getLastRow() > 1) {
        const workRows = worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 1).getValues();
        for (let i = 0; i < workRows.length; i++) {
          if (String(workRows[i][0]).trim() === workId) {
            worksSheet.getRange(i + 2, 12).setValue(Number(voteMap[workId] || 0));
            break;
          }
        }
      }
    }
    return { success: true, voteId: voteId, voteStatus: voteStatus };
  } finally {
    lock.releaseLock();
  }
}

function deleteVoteFromBridge_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_(payload.spreadsheetId, payload.driveFolderId);
    ensureSheetsInitialized_(ss, payload.driveFolderId);
    const voteId = String(payload.voteId || '').trim();
    let workId = String(payload.workId || '').trim();
    const votesSheet = ss.getSheetByName(CONFIG.SHEETS.VOTES);
    if (votesSheet && votesSheet.getLastRow() >= 2) {
      const rows = votesSheet.getRange(2, 1, votesSheet.getLastRow() - 1, 6).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0]).trim() === voteId) {
          if (!workId) workId = String(rows[i][2] || '').trim();
          votesSheet.deleteRow(i + 2);
        }
      }
    }

    if (workId) {
      const voteMap = getRealVoteCountMap_(ss);
      const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
      if (worksSheet && worksSheet.getLastRow() > 1) {
        const workRows = worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 1).getValues();
        for (let i = 0; i < workRows.length; i++) {
          if (String(workRows[i][0]).trim() === workId) {
            worksSheet.getRange(i + 2, 12).setValue(Number(voteMap[workId] || 0));
            break;
          }
        }
      }
    }
    return { success: true, deleted: voteId };
  } finally {
    lock.releaseLock();
  }
}

function clearVotesFromBridge_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_(payload.spreadsheetId, payload.driveFolderId);
    ensureSheetsInitialized_(ss, payload.driveFolderId);
    const votesSheet = ss.getSheetByName(CONFIG.SHEETS.VOTES);
    if (votesSheet && votesSheet.getLastRow() > 1) {
      votesSheet.deleteRows(2, votesSheet.getLastRow() - 1);
    }
    const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
    if (worksSheet && worksSheet.getLastRow() > 1) {
      const count = worksSheet.getLastRow() - 1;
      const zeros = Array.from({ length: count }, function () {
        return [0];
      });
      worksSheet.getRange(2, 12, count, 1).setValues(zeros);
    }
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function updateWorkStatusFromBridge_(payload) {
  const ss = getSpreadsheet_(payload.spreadsheetId, payload.driveFolderId);
  ensureSheetsInitialized_(ss, payload.driveFolderId);
  const workId = String(payload.workId || '').trim();
  const status = String(payload.status || '').trim();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  if (!sheet || sheet.getLastRow() < 2) return { success: false, error: 'WORKS sheet is empty' };
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === workId) {
      sheet.getRange(i + 2, 13).setValue(status);
      return { success: true };
    }
  }
  return { success: false, error: 'Work not found in WORKS sheet' };
}

function deleteWorkFromBridge_(payload) {
  const ss = getSpreadsheet_(payload.spreadsheetId, payload.driveFolderId);
  ensureSheetsInitialized_(ss, payload.driveFolderId);
  const workId = String(payload.workId || '').trim();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  if (!sheet || sheet.getLastRow() < 2) return { success: true };
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0]).trim() === workId) {
      sheet.deleteRow(i + 2);
    }
  }
  return { success: true };
}

function exportAllFromBridge_(payload) {
  const ss = getSpreadsheet_(payload.spreadsheetId, payload.driveFolderId);
  ensureSheetsInitialized_(ss, payload.driveFolderId);

  const worksSheet = ss.getSheetByName(CONFIG.SHEETS.WORKS);
  const works = worksSheet && worksSheet.getLastRow() > 1
    ? worksSheet.getRange(2, 1, worksSheet.getLastRow() - 1, 14).getValues().map((r) => ({
        workId: String(r[0] || '').trim(),
        studentId: String(r[1] || '').trim(),
        studentName: String(r[2] || '').trim(),
        classLevel: String(r[3] || '').trim(),
        room: String(r[4] || '').trim(),
        academicYear: String(r[5] || '').trim(),
        workTitle: String(r[6] || '').trim(),
        description: String(r[7] || '').trim(),
        members: String(r[8] || '').trim(),
        videoUrl: String(r[9] || '').trim(),
        thumbnailUrl: String(r[10] || '').trim(),
        voteCount: Number(r[11] || 0),
        status: String(r[12] || 'Pending').trim(),
        submitDate: r[13] instanceof Date ? r[13].toISOString() : String(r[13] || ''),
      })).filter((w) => Boolean(w.workId))
    : [];

  const votesSheet = ss.getSheetByName(CONFIG.SHEETS.VOTES);
  const votes = votesSheet && votesSheet.getLastRow() > 1
    ? votesSheet.getRange(2, 1, votesSheet.getLastRow() - 1, 6).getValues().map((r) => ({
        voteId: String(r[0] || '').trim(),
        studentId: String(r[1] || '').trim(),
        workId: String(r[2] || '').trim(),
        academicYear: String(r[3] || '').trim(),
        voteDate: r[4] instanceof Date ? r[4].toISOString() : String(r[4] || ''),
        voteStatus: String(r[5] || 'Valid').trim(),
      })).filter((v) => Boolean(v.voteId))
    : [];

  return {
    success: true,
    works: works,
    votes: votes,
  };
}

