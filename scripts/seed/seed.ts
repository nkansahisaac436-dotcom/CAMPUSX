import * as crypto from 'crypto';
import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';

/**
 * CampusSphere Demo Seed Script (Section 12)
 * Seeds:
 *  - 1 Admin, 2 Lecturers, 3 Students (1 pending for approval demo, 2 active)
 *  - 2 Faculties (Science & Technology, Business & Management), Departments, Programmes (Levels 100-400)
 *  - 5 Courses with valid sample PDFs & aiIndex chunks
 *  - Sample Past Questions & Marking Guides for 2022–2024
 *
 * Note: Uses real downloadCount = 0 (no fake download statistics).
 */

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function createValidPdfBuffer(title: string, paragraphs: string[]): Buffer {
  const lines = [title, '', ...paragraphs];
  const textOps = lines
    .map((line, i) => {
      const y = 740 - i * 20;
      return `BT /F1 11 Tf 50 ${y} Td (${escapePdfText(line)}) Tj ET`;
    })
    .join('\n');

  const stream = Buffer.from(textOps, 'utf8');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${stream.length} >> stream\n${textOps}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

async function ensureAuthUser(params: {
  email: string;
  password: string;
  fullName: string;
  role: 'student' | 'lecturer' | 'admin';
  status: 'pending' | 'active';
  extraProfile: Record<string, unknown>;
}): Promise<string> {
  let user: admin.auth.UserRecord;
  try {
    user = await admin.auth().getUserByEmail(params.email);
    await admin.auth().updateUser(user.uid, {
      password: params.password,
      displayName: params.fullName,
    });
  } catch {
    user = await admin.auth().createUser({
      email: params.email,
      password: params.password,
      displayName: params.fullName,
    });
  }

  await admin.auth().setCustomUserClaims(user.uid, {
    role: params.role,
    status: params.status,
  });

  const now = FieldValue.serverTimestamp();
  await admin.firestore().collection('users').doc(user.uid).set(
    {
      role: params.role,
      status: params.status,
      fullName: params.fullName,
      email: params.email,
      consentAccepted: true,
      consentAt: now,
      consentVersion: '2026.1',
      createdAt: now,
      updatedAt: now,
      ...params.extraProfile,
    },
    { merge: true }
  );

  return user.uid;
}

async function seedMaterialWithPdf(params: {
  id: string;
  courseId: string;
  type: 'notes' | 'outline' | 'assignment' | 'past_question' | 'marking_guide';
  title: string;
  fileName: string;
  uploadedBy: string;
  uploadedByName: string;
  lines: string[];
  year?: number;
  semester?: 1 | 2;
}) {
  const pdfBuffer = createValidPdfBuffer(params.title, params.lines);
  const base64 = pdfBuffer.toString('base64');
  const fileHash = crypto.createHash('sha256').update(base64).digest('hex');
  const storagePath = `materials/${params.courseId}/${params.fileName}`;

  const bucket = admin.storage().bucket();
  await bucket.file(storagePath).save(pdfBuffer, {
    contentType: 'application/pdf',
  });

  const now = FieldValue.serverTimestamp();
  const docData: Record<string, unknown> = {
    courseId: params.courseId,
    type: params.type,
    title: params.title,
    normalizedTitle: params.title.toLowerCase(),
    storagePath,
    fileName: params.fileName,
    mimeType: 'application/pdf',
    fileSize: pdfBuffer.length,
    fileHash,
    uploadedBy: params.uploadedBy,
    uploadedByName: params.uploadedByName,
    status: 'published',
    verified: true,
    downloadCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  if (params.year) docData.year = params.year;
  if (params.semester) docData.semester = params.semester;

  const db = admin.firestore();
  await db.collection('materials').doc(params.id).set(docData);
  await db.collection('aiIndex').doc(params.id).set({
    materialId: params.id,
    courseId: params.courseId,
    materialTitle: params.title,
    chunks: [{ page: 1, text: `${params.title}. ${params.lines.join(' ')}` }],
    updatedAt: now,
  });
}

async function main() {
  if (admin.apps.length === 0) {
    admin.initializeApp();
  }

  const db = admin.firestore();
  const demoPassword = process.env.SEED_DEFAULT_PASSWORD || 'CampusSphere2026!';

  // 1. Faculties (2)
  await db.collection('faculties').doc('fac-sci-tech').set({
    name: 'Science & Technology',
    nameLower: 'science & technology',
    active: true,
  });
  await db.collection('faculties').doc('fac-business').set({
    name: 'Business & Management',
    nameLower: 'business & management',
    active: true,
  });

  // 2. Departments
  await db.collection('departments').doc('dept-it').set({
    facultyId: 'fac-sci-tech',
    name: 'Information Technology',
    nameLower: 'information technology',
    active: true,
  });
  await db.collection('departments').doc('dept-cs').set({
    facultyId: 'fac-sci-tech',
    name: 'Computer Science',
    nameLower: 'computer science',
    active: true,
  });
  await db.collection('departments').doc('dept-acc').set({
    facultyId: 'fac-business',
    name: 'Accounting & Finance',
    nameLower: 'accounting & finance',
    active: true,
  });

  // 3. Programmes
  await db.collection('programmes').doc('prog-bsc-it').set({
    facultyId: 'fac-sci-tech',
    departmentId: 'dept-it',
    name: 'BSc Information Technology',
    nameLower: 'bsc information technology',
    durationLevels: 4,
    active: true,
  });
  await db.collection('programmes').doc('prog-bsc-cs').set({
    facultyId: 'fac-sci-tech',
    departmentId: 'dept-cs',
    name: 'BSc Computer Science',
    nameLower: 'bsc computer science',
    durationLevels: 4,
    active: true,
  });
  await db.collection('programmes').doc('prog-bba-acc').set({
    facultyId: 'fac-business',
    departmentId: 'dept-acc',
    name: 'BSc Accounting',
    nameLower: 'bsc accounting',
    durationLevels: 4,
    active: true,
  });

  // 4. Users: 1 Admin, 2 Lecturers, 3 Students
  await ensureAuthUser({
    email: 'admin@pentecost.edu.gh',
    password: demoPassword,
    fullName: 'PU Systems Administrator',
    role: 'admin',
    status: 'active',
    extraProfile: {},
  });

  const lec1Uid = await ensureAuthUser({
    email: 'mensah@pentecost.edu.gh',
    password: demoPassword,
    fullName: 'Dr. Kwame Mensah',
    role: 'lecturer',
    status: 'active',
    extraProfile: {
      staffId: 'PU-STF-010',
      departmentNote: 'Science & Technology · Information Technology',
    },
  });

  const lec2Uid = await ensureAuthUser({
    email: 'boateng@pentecost.edu.gh',
    password: demoPassword,
    fullName: 'Dr. Akosua Boateng',
    role: 'lecturer',
    status: 'active',
    extraProfile: {
      staffId: 'PU-STF-024',
      departmentNote: 'Business & Management · Accounting & Finance',
    },
  });

  await ensureAuthUser({
    email: 'isaac.nkansah@pentecost.edu.gh',
    password: demoPassword,
    fullName: 'Nkansah Isaac',
    role: 'student',
    status: 'active',
    extraProfile: {
      studentId: 'PUIS/23210033',
      programmeId: 'prog-bsc-it',
      programmeName: 'BSc Information Technology',
      level: 400,
    },
  });

  await ensureAuthUser({
    email: 'ezra.appiah@pentecost.edu.gh',
    password: demoPassword,
    fullName: 'Ezra Appiah Gyamerah',
    role: 'student',
    status: 'active',
    extraProfile: {
      studentId: 'PUIS/23210006',
      programmeId: 'prog-bsc-it',
      programmeName: 'BSc Information Technology',
      level: 400,
    },
  });

  await ensureAuthUser({
    email: 'kofi.asante@pentecost.edu.gh',
    password: demoPassword,
    fullName: 'Kofi Asante',
    role: 'student',
    status: 'pending',
    extraProfile: {
      studentId: 'PUIS/23210114',
      programmeId: 'prog-bsc-it',
      programmeName: 'BSc Information Technology',
      level: 200,
    },
  });

  // 5. Courses (5 courses across Levels 100-400)
  const courses = [
    {
      id: 'course-itc101',
      facultyId: 'fac-sci-tech',
      departmentId: 'dept-it',
      programmeId: 'prog-bsc-it',
      code: 'ITC 101',
      normalizedCode: 'ITC101',
      title: 'Introduction to Computing',
      level: 100,
      semester: 1,
      lecturerIds: [lec1Uid],
      active: true,
    },
    {
      id: 'course-itc204',
      facultyId: 'fac-sci-tech',
      departmentId: 'dept-it',
      programmeId: 'prog-bsc-it',
      code: 'ITC 204',
      normalizedCode: 'ITC204',
      title: 'Database Management Systems',
      level: 200,
      semester: 2,
      lecturerIds: [lec1Uid],
      active: true,
    },
    {
      id: 'course-itc302',
      facultyId: 'fac-sci-tech',
      departmentId: 'dept-cs',
      programmeId: 'prog-bsc-cs',
      code: 'CSC 302',
      normalizedCode: 'CSC302',
      title: 'Operating Systems',
      level: 300,
      semester: 1,
      lecturerIds: [lec1Uid],
      active: true,
    },
    {
      id: 'course-itc401',
      facultyId: 'fac-sci-tech',
      departmentId: 'dept-it',
      programmeId: 'prog-bsc-it',
      code: 'ITC 401',
      normalizedCode: 'ITC401',
      title: 'Software Engineering',
      level: 400,
      semester: 1,
      lecturerIds: [lec1Uid],
      active: true,
    },
    {
      id: 'course-acc201',
      facultyId: 'fac-business',
      departmentId: 'dept-acc',
      programmeId: 'prog-bba-acc',
      code: 'ACC 201',
      normalizedCode: 'ACC201',
      title: 'Financial Accounting I',
      level: 200,
      semester: 1,
      lecturerIds: [lec2Uid],
      active: true,
    },
  ];

  for (const c of courses) {
    await db.collection('courses').doc(c.id).set(c);
  }

  // 6. Sample PDFs for each of the 5 courses + Past Questions (2022-2024)
  await seedMaterialWithPdf({
    id: 'mat-itc101-notes',
    courseId: 'course-itc101',
    type: 'notes',
    title: 'Week 1 – Computer Architecture Basics',
    fileName: 'ITC101_Week1_Architecture.pdf',
    uploadedBy: lec1Uid,
    uploadedByName: 'Dr. Kwame Mensah',
    lines: [
      'A modern computer comprises CPU, main memory (RAM), secondary storage, and I/O devices.',
      'The fetch-decode-execute cycle governs instruction processing inside the CPU control unit.',
    ],
  });

  await seedMaterialWithPdf({
    id: 'mat-itc204-notes',
    courseId: 'course-itc204',
    type: 'notes',
    title: 'Normalization & Relational Algebra',
    fileName: 'ITC204_Normalization.pdf',
    uploadedBy: lec1Uid,
    uploadedByName: 'Dr. Kwame Mensah',
    lines: [
      'First Normal Form (1NF) requires atomic column values with no repeating groups.',
      'Third Normal Form (3NF) removes transitive dependencies on non-key attributes.',
    ],
  });

  await seedMaterialWithPdf({
    id: 'mat-csc302-notes',
    courseId: 'course-csc302',
    type: 'notes',
    title: 'Process Scheduling & Deadlocks',
    fileName: 'CSC302_Scheduling.pdf',
    uploadedBy: lec1Uid,
    uploadedByName: 'Dr. Kwame Mensah',
    lines: [
      'Round-robin scheduling assigns fixed time quanta to processes in the ready queue.',
      'Deadlock requires mutual exclusion, hold and wait, no preemption, and circular wait.',
    ],
  });

  await seedMaterialWithPdf({
    id: 'mat-itc401-outline',
    courseId: 'course-itc401',
    type: 'outline',
    title: 'ITC 401 Course Outline',
    fileName: 'ITC401_Course_Outline.pdf',
    uploadedBy: lec1Uid,
    uploadedByName: 'Dr. Kwame Mensah',
    lines: [
      'Course: ITC 401 Software Engineering at Pentecost University.',
      'Topics: Requirements engineering, Agile Scrum, architectural design, software testing, and maintenance.',
    ],
  });

  await seedMaterialWithPdf({
    id: 'mat-itc401-testing',
    courseId: 'course-itc401',
    type: 'notes',
    title: 'Week 5 – Software Testing',
    fileName: 'ITC401_Week5_Testing.pdf',
    uploadedBy: lec1Uid,
    uploadedByName: 'Dr. Kwame Mensah',
    lines: [
      'Verification checks whether the system builds the product right; validation checks whether we built the right product.',
      'Black-box testing includes equivalence partitioning and boundary value analysis without inspecting source code.',
      'White-box testing evaluates statement, branch, and path coverage inside modules.',
    ],
  });

  await seedMaterialWithPdf({
    id: 'mat-acc201-notes',
    courseId: 'course-acc201',
    type: 'notes',
    title: 'Double-Entry Bookkeeping Principles',
    fileName: 'ACC201_DoubleEntry.pdf',
    uploadedBy: lec2Uid,
    uploadedByName: 'Dr. Akosua Boateng',
    lines: [
      'The accounting equation states Assets = Liabilities + Equity.',
      'Every financial transaction affects at least two accounts with equal debits and credits.',
    ],
  });

  // Sample Past Questions (2022–2024) + Marking Guide
  const vaultYears = [2024, 2023, 2022];
  for (const year of vaultYears) {
    await seedMaterialWithPdf({
      id: `mat-itc401-pq-${year}-s1`,
      courseId: 'course-itc401',
      type: 'past_question',
      title: `End of Semester Exam (${year})`,
      fileName: `ITC401_Exam_${year}_Sem1.pdf`,
      uploadedBy: lec1Uid,
      uploadedByName: 'Dr. Kwame Mensah',
      year,
      semester: 1,
      lines: [
        `Pentecost University End of Semester Examination - ${year} Semester 1.`,
        'Question 1: Distinguish between verification and validation with two practical examples.',
        'Question 2: Explain Agile Scrum sprints and daily stand-up ceremonies.',
      ],
    });
  }

  await seedMaterialWithPdf({
    id: 'mat-itc401-mg-2024-s1',
    courseId: 'course-itc401',
    type: 'marking_guide',
    title: '2024 Semester 1 Marking Guide',
    fileName: 'ITC401_MarkingGuide_2024_Sem1.pdf',
    uploadedBy: lec1Uid,
    uploadedByName: 'Dr. Kwame Mensah',
    year: 2024,
    semester: 1,
    lines: [
      'Marking Scheme: Question 1 (20 marks) - 10 marks for definitions, 10 marks for examples.',
      'Question 2 (20 marks) - 5 marks each for Product Owner, Scrum Master, Sprint Planning, and Sprint Review.',
    ],
  });

  console.log('Seed completed successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
