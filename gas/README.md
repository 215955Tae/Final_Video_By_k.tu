# STUDENT VIDEO SHOWCASE — คู่มือการติดตั้งและใช้งาน (Google Apps Script)

ระบบรวบรวมผลงานวิดีโอนักเรียน พร้อมระบบโหวตและจัดอันดับ Top 10 โดยทำงานบน Google Apps Script + Google Sheets + Google Drive 100% ไม่ต้องเช่า Hosting เพิ่มเติม (ไม่ต้องกรอกรหัสนักเรียน)

---

## 1. โครงสร้างไฟล์ส่งมอบ (Deliverables)

1. `Code.gs` — Backend Google Apps Script (จัดการ Sheets, Drive, LockService Voting, Admin API)
2. `Index.html` — หน้าแรกและ Dashboard
3. `Submit.html` — หน้าส่งผลงานวิดีโอ MP4 และภาพปก
4. `Gallery.html` — หน้าคลังผลงานทั้งหมด พร้อมค้นหาและตัวกรองหลายเงื่อนไข
5. `HallOfFame.html` — หน้าหอเกียรติยศ Yearly Top 10 และ All-Time Top 10
6. `Admin.html` — หน้าผู้ดูแลระบบ (อนุมัติ/ปฏิเสธ/ลบผลงาน, จัดการรายชื่อนักเรียน, ตั้งค่าระบบ)
7. `Style.html` — สไตล์ CSS ธีม Dark Navy / Electric Blue / Purple Accent
8. `JavaScript.html` — สคริปต์ฝั่ง Client, Video Modal, Vote Modal แบบ 1 อุปกรณ์ต่อ 1 สิทธิ์ต่อปี, XSS Escaping
9. `README.md` — คู่มือฉบับนี้

---

## 2. ขั้นตอนการสร้าง Google Drive Folder

1. เปิด Google Drive และตรวจสอบโฟลเดอร์หลัก **`Activities`**
   - Folder ID ที่กำหนดไว้ในระบบ: `1ikqFLptKFxL9mzb1jZW75sxDWJrGL41d`
   - ตั้งสิทธิ์บัญชี Google ที่ใช้ Deploy Web App ให้เป็น **Editor** ของโฟลเดอร์นี้
2. เมื่อนักเรียนส่งผลงาน ระบบจะสร้างโฟลเดอร์ย่อยให้อัตโนมัติตามโครงสร้าง:
   ```text
   Activities (ID: 1ikqFLptKFxL9mzb1jZW75sxDWJrGL41d)
   └── 1. ผลงานปี 2568 (อ้างอิงตามปีการศึกษาที่กรอก)
         └── 2. ห้องเรียน M3.1 (อ้างอิงตามห้องเรียนที่กรอก)
               ├── Videos
               └── Thumbnails
   ```

---

## 3. ขั้นตอนการสร้าง Google Spreadsheet

1. สร้าง Google Spreadsheet ใหม่ที่ [sheets.new](https://sheets.new)
2. คัดลอก **Spreadsheet ID** จาก URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`
3. เปิดเมนู **Extensions > Apps Script** (หรือสร้างโปรเจกต์ Standalone แล้วใส่ ID ใน `CONFIG.SPREADSHEET_ID` ใน `Code.gs`)

---

## 4. ขั้นตอนการติดตั้ง Google Apps Script

1. ในหน้า Apps Script Editor สร้างไฟล์ตามชื่อทั้งหมด 8 ไฟล์ (`Code.gs`, `Index`, `Submit`, `Gallery`, `HallOfFame`, `Admin`, `Style`, `JavaScript`) โดยคัดลอกโค้ดจากโฟลเดอร์ `gas/` มาวางให้ตรงกัน
2. ในฟังก์ชันด้านบนของ Editor เลือกฟังก์ชัน **`setupDatabaseAndDrive`** แล้วกด **Run** เพื่ออนุญาตสิทธิ์ (Google Sheets + Google Drive) และสร้างชีตทั้ง 4 (`WORKS`, `VOTES`, `STUDENTS`, `SETTINGS`) พร้อมหัวตารางอัตโนมัติ
3. ตั้งรหัสผ่าน Admin โดยเลือกฟังก์ชัน `setAdminPasswordInProperties` หรือเข้าใช้งานผ่านหน้า **ผู้ดูแลระบบ (Admin)** ครั้งแรกเพื่อกำหนดรหัสผ่าน
4. ระบบเปิดให้ส่งผลงานและโหวตได้โดยไม่ต้องกรอกรหัสนักเรียน (จำกัดสิทธิ์โหวต 1 ครั้งต่ออุปกรณ์ต่อปีการศึกษา)

---

## 5. การ Deploy เป็น Web App

1. กดปุ่ม **Deploy > New deployment**
2. เลือกประเภทเป็น **Web app**
3. ตั้งค่า:
   - **Execute as**: `Me (บัญชีผู้ดูแลระบบ)`
   - **Who has access**: `Anyone` (สำหรับบุคคลทั่วไป/นักเรียนทุกคนเข้าชมและโหวตผ่านหน้าเว็บ) หรือ `Anyone within [School Domain]`
4. กด **Deploy** และคัดลอก **Web app URL** ไปใช้งาน

---

## 6. ข้อจำกัดของ Google Apps Script & Google Drive และแนวทางแก้ไข

- **ข้อจำกัดขนาด Payload ของ `google.script.run`**: การส่งไฟล์แบบ Base64 ผ่าน `google.script.run` รองรับขนาดข้อมูลสูงสุด ~50 MB ต่อคำขอ (และขนาดไฟล์วิดีโอจริงหลังเข้ารหัส Base64 จะอยู่ที่ประมาณ ~35 MB)
- **แนวทางแก้ไขสำหรับไฟล์วิดีโอขนาดใหญ่ (>35–50 MB)**:
  1. กำหนด `maxFileSizeMB` ในชีต `SETTINGS` เป็น `35` สำหรับการส่งผ่าน Web App ปกติ หรือ
  2. ใช้ **Google Drive Resumable Upload API** (OAuth Access Token หรือ Picker/Signed Upload URL) ส่งไฟล์เข้าโฟลเดอร์ `Activities / 1. ผลงานปี ... / 2. ห้องเรียน ...` โดยตรงจาก Browser แล้วส่งเฉพาะ `uploadedVideoFileId` มาบันทึกใน `submitWork()` (รองรับใน `Code.gs` แล้ว)
- **การรับชมวิดีโอจาก Google Drive**: `Code.gs` ตั้งสิทธิ์ไฟล์เป็น `ANYONE_WITH_LINK (VIEW)` และสร้างลิงก์ `https://drive.google.com/file/d/{fileId}/preview` เพื่อเล่นผ่าน `<iframe>` Embedded Player ได้ทันทีโดยไม่ต้องโหลดไฟล์ทั้งหมดมาเก็บใน Sheets

---

## 7. ขั้นตอนการทดสอบระบบ

1. **ทดสอบส่งผลงาน**: เข้าหน้า `Submit` กรอกชื่อและข้อมูลผลงาน เลือกไฟล์ `.mp4` และกดส่ง -> ตรวจสอบว่าได้ `WorkID`, ไฟล์อยู่ในโฟลเดอร์ `Activities / 1. ผลงานปี ... / 2. ห้องเรียน ...` และมีแถวใหม่สถานะ `Pending` ในชีต `WORKS`
2. **ทดสอบ Admin อนุมัติ**: เข้าหน้า `Admin` อนุมัติผลงาน -> ผลงานปรากฏในหน้า `Index` และ `Gallery`
3. **ทดสอบระบบโหวต**: กดยืนยันโหวต -> คะแนนเพิ่มในชีต `WORKS` และมีแถวใหม่ในชีต `VOTES` เมื่อลองโหวตซ้ำจากอุปกรณ์เดิมในปีเดียวกัน ระบบจะต้องปฏิเสธทันที (LockService ป้องกันการกดรัวพร้อมกัน)
4. **ทดสอบจัดอันดับ**: เข้าหน้า `HallOfFame` เปลี่ยน Dropdown ปีการศึกษา -> ตรวจสอบอันดับ 1 (Hero), อันดับ 2–3 (Podium), อันดับ 4–10 และ All-Time Top 10
