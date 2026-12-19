import type {
  CompetitionAnalysis,
  ExecutionTask,
  SkillGapEntry,
  SubmissionItem,
  TeamMember,
} from '../types/teampilot.ts';
import { buildSubmissionChecklistFromAnalysis, computeSkillGapMatrix } from '../utils/teampilotLogic.ts';

const submissionRules = [
  'Thư mục Drive Next404_HACK@HUSTLY_2026 chỉ chứa FounderMemo.pdf và Video.mp4.',
  'Chia sẻ thư mục ở chế độ bất kỳ ai có liên kết đều có quyền xem. Kiểm tra cả hai tệp ở cửa sổ ẩn danh.',
  'Nộp liên kết thư mục qua form Hustlyspace và lưu xác nhận nộp bài.',
];

export const DEMO_BRIEF_TEXT = `CUỘC THI HACK@HUSTLY 2026 — HƯỚNG ENHANCE (HUSTLYSPACE)
Mục tiêu: Xây dựng sản phẩm giải quyết một vấn đề thực tế cho sinh viên/người tham gia cuộc thi trên hệ sinh thái Hustlyspace. Đội Next404 chọn hướng Enhance: hỗ trợ giai đoạn SAU khi đội đã lập xong nhóm.

Phạm vi demo Next404:
- Giữ luồng khép kín từ đọc đề đến checklist nộp bài.
- Minh họa AI qua trích xuất rubric, đối chiếu kỹ năng và giải thích phân công.
- Không thu thập dữ liệu cá nhân thật.
- Giữ khóa dịch vụ ở máy chủ.
- Không bịa số liệu phỏng vấn hay cam kết từ người dùng.

Yêu cầu sản phẩm nộp bài (Deliverables):
1. Public prototype: Ứng dụng web truy cập công khai, hoạt động ổn định tối thiểu đến hết ngày 20/12/2026.
2. Founder Memo: Tối đa 1 trang A4 (trả lời 5 câu hỏi về vấn đề, người dùng, giải pháp, AI và kế hoạch 6 tháng, kèm ảnh minh chứng đã che thông tin cá nhân và link prototype).
3. Video demo: Thời lượng tối đa 3 phút (quay luồng sử dụng thực tế và pitch ngắn gọn).
4. Public Git repo: Không bắt buộc (tùy chọn bổ sung).

Quy định nộp bài:
- ${submissionRules.join('\n- ')}

Tiêu chí chấm điểm (Rubric - Tổng 100 điểm):
- Feasibility (Tính khả thi kỹ thuật & triển khai): 25%
- User insight (Thấu hiểu người dùng mục tiêu): 20%
- Product vision (Tầm nhìn & định hướng sản phẩm): 20%
- Creativity (Tính sáng tạo & khác biệt): 15%
- Product understanding (Hiểu sâu bối cảnh Hustlyspace): 10%
- Prototype & AI (Chất lượng prototype & ứng dụng AI hợp lý): 10%

Lưu ý thời hạn nộp bài (Phát hiện xung đột giữa hai tài liệu):
- Trong Booklet cuộc thi: Hạn chót nộp toàn bộ bài thi là 19/12/2026 lúc 23:59.
- Trên Dashboard nộp bài Hustly: Đồng hồ đếm ngược khóa cổng nộp bài lúc 19/12/2026 lúc 21:00.`;

export const DEMO_ANALYSIS: CompetitionAnalysis = {
  competitionName: 'HACK@HUSTLY 2026',
  track: 'Enhance — Mở rộng giá trị cho Hustlyspace (Dữ liệu giả lập)',
  objectives: [
    'Giải quyết giai đoạn sau khi đã lập đội trên Hustlyspace: biến nhóm mới ghép thành đội hoàn thành và nộp bài đúng hạn.',
    'Không làm lại tính năng tìm đội (Team Matching) hay bảng tin cuộc thi; giữ luồng khép kín từ đọc đề đến checklist nộp bài.',
    'Chứng minh AI mang lại giá trị suy luận thực tế (trích xuất rubric, đối chiếu skill gap, giải thích phân công) thay vì checklist tĩnh.',
  ],
  objectiveSourceQuotes: [
    'Đội Next404 chọn hướng Enhance: hỗ trợ giai đoạn SAU khi đội đã lập xong nhóm.',
    'Giữ luồng khép kín từ đọc đề đến checklist nộp bài.',
    'Minh họa AI qua trích xuất rubric, đối chiếu kỹ năng và giải thích phân công.',
  ],
  deliverables: [
    {
      id: 'deliv-1',
      title: 'Public Prototype hoạt động đến 20/12',
      requirement: 'Đường dẫn công khai truy cập được ở chế độ ẩn danh, chạy ổn định tới hết 20/12/2026.',
      optional: false,
      sourceQuote: 'Public prototype: Ứng dụng web truy cập công khai, hoạt động ổn định tối thiểu đến hết ngày 20/12/2026.',
    },
    {
      id: 'deliv-2',
      title: 'Founder Memo (tối đa 1 trang A4)',
      requirement: 'Trả lời 5 câu hỏi về vấn đề, người dùng, giải pháp, AI và kế hoạch 6 tháng trong tối đa 1 trang A4, kèm ảnh đã che thông tin cá nhân và link prototype.',
      optional: false,
      sourceQuote: 'Founder Memo: Tối đa 1 trang A4 (trả lời 5 câu hỏi về vấn đề, người dùng, giải pháp, AI và kế hoạch 6 tháng, kèm ảnh minh chứng đã che thông tin cá nhân và link prototype).',
    },
    {
      id: 'deliv-3',
      title: 'Video Demo & Pitch (tối đa 3 phút)',
      requirement: 'Quay luồng sử dụng thực tế end-to-end kèm thuyết minh rõ ràng, tổng thời lượng <= 3:00.',
      optional: false,
      sourceQuote: 'Video demo: Thời lượng tối đa 3 phút (quay luồng sử dụng thực tế và pitch ngắn gọn).',
    },
    {
      id: 'deliv-4',
      title: 'Public Repository (Tùy chọn)',
      requirement: 'Kho mã nguồn công khai kèm README hướng dẫn chạy và danh sách biến môi trường mẫu.',
      optional: true,
      sourceQuote: 'Public Git repo: Không bắt buộc (tùy chọn bổ sung).',
    },
  ],
  rules: [
    'Không thu thập dữ liệu cá nhân thật của thí sinh trong bản demo công khai.',
    'Mọi API key hoặc bí mật dịch vụ phải giữ ở phía máy chủ, không lộ ra trình duyệt.',
    'Không tự bịa số liệu phỏng vấn, mức độ sẵn sàng chi trả hay cam kết người dùng giả.',
    ...submissionRules,
  ],
  ruleSourceQuotes: [
    'Không thu thập dữ liệu cá nhân thật.',
    'Giữ khóa dịch vụ ở máy chủ.',
    'Không bịa số liệu phỏng vấn hay cam kết từ người dùng.',
    ...submissionRules,
  ],
  rubric: [
    {
      id: 'rubric-feasibility',
      name: 'Feasibility',
      weight: 25,
      description: 'Tính khả thi triển khai thực tế, ổn định kỹ thuật và phạm vi hợp lý trong hackathon.',
      sourceQuote: 'Feasibility (Tính khả thi kỹ thuật & triển khai): 25%',
    },
    {
      id: 'rubric-insight',
      name: 'User insight',
      weight: 20,
      description: 'Hiểu đúng nỗi đau của đội thi sinh viên sau khi vừa ghép nhóm xong.',
      sourceQuote: 'User insight (Thấu hiểu người dùng mục tiêu): 20%',
    },
    {
      id: 'rubric-vision',
      name: 'Product vision',
      weight: 20,
      description: 'Tầm nhìn sản phẩm rõ ràng, vòng lặp khép kín quay lại Hustly Team Matching khi thiếu kỹ năng.',
      sourceQuote: 'Product vision (Tầm nhìn & định hướng sản phẩm): 20%',
    },
    {
      id: 'rubric-creativity',
      name: 'Creativity',
      weight: 15,
      description: 'Cách tiếp cận mới mẻ: ma trận Skill Gap gắn rubric và phân công có giải thích.',
      sourceQuote: 'Creativity (Tính sáng tạo & khác biệt): 15%',
    },
    {
      id: 'rubric-understanding',
      name: 'Product understanding',
      weight: 10,
      description: 'Bám sát bối cảnh Hustlyspace và phân biệt rõ vai trò sau Team Matching.',
      sourceQuote: 'Product understanding (Hiểu sâu bối cảnh Hustlyspace): 10%',
    },
    {
      id: 'rubric-ai',
      name: 'Prototype & AI',
      weight: 10,
      description: 'Prototype chạy thật mượt mà, AI dùng đúng chỗ với JSON kiểm chứng được.',
      sourceQuote: 'Prototype & AI (Chất lượng prototype & ứng dụng AI hợp lý): 10%',
    },
  ],
  deadlines: [
    {
      id: 'dl-dashboard',
      label: 'Cổng nộp bài Dashboard Hustly (Mốc sớm hơn)',
      datetime: '19/12/2026 21:00',
      source: 'Dashboard nộp bài Hustlyspace',
      sourceQuote: 'Trên Dashboard nộp bài Hustly: Đồng hồ đếm ngược khóa cổng nộp bài lúc 19/12/2026 lúc 21:00.',
      isConflict: true,
    },
    {
      id: 'dl-booklet',
      label: 'Hạn nộp trong Booklet cuộc thi',
      datetime: '19/12/2026 23:59',
      source: 'Booklet cuộc thi',
      sourceQuote: 'Trong Booklet cuộc thi: Hạn chót nộp toàn bộ bài thi là 19/12/2026 lúc 23:59.',
      isConflict: true,
    },
    {
      id: 'dl-uptime',
      label: 'Duy trì link Prototype công khai',
      datetime: '20/12/2026 23:59',
      source: 'Đề mẫu HACK@HUSTLY',
      sourceQuote: 'Public prototype: Ứng dụng web truy cập công khai, hoạt động ổn định tối thiểu đến hết ngày 20/12/2026.',
      isConflict: false,
    },
  ],
  requiredSkills: [
    {
      id: 'req-fullstack',
      name: 'Full-stack & Gemini AI',
      requiredLevel: 4,
      linkedRubricIds: ['rubric-feasibility', 'rubric-ai'],
      linkedRubricNames: ['Feasibility', 'Prototype & AI'],
      importance: 'Cần triển khai backend proxy gọi Gemini có kiểm tra JSON và xử lý lỗi tin cậy.',
      sourceQuote: 'Prototype & AI (Chất lượng prototype & ứng dụng AI hợp lý): 10%',
    },
    {
      id: 'req-frontend',
      name: 'Frontend & UI Prototyping',
      requiredLevel: 4,
      linkedRubricIds: ['rubric-feasibility', 'rubric-creativity'],
      linkedRubricNames: ['Feasibility', 'Creativity'],
      importance: 'Giao diện SaaS rõ luồng, heatmap trực quan và Kanban thao tác mượt.',
      sourceQuote: 'Public prototype: Ứng dụng web truy cập công khai, hoạt động ổn định tối thiểu đến hết ngày 20/12/2026.',
    },
    {
      id: 'req-product',
      name: 'Product Strategy & User Insight',
      requiredLevel: 4,
      linkedRubricIds: ['rubric-insight', 'rubric-vision', 'rubric-understanding'],
      linkedRubricNames: ['User insight', 'Product vision', 'Product understanding'],
      importance: 'Định vị rõ giai đoạn hậu Team Matching và cấu trúc Founder Memo sắc nét.',
      sourceQuote: 'User insight (Thấu hiểu người dùng mục tiêu): 20%',
    },
    {
      id: 'req-memo',
      name: 'Copywriting & Founder Memo',
      requiredLevel: 4,
      linkedRubricIds: ['rubric-insight', 'rubric-understanding'],
      linkedRubricNames: ['User insight', 'Product understanding'],
      importance: 'Chắt lọc lập luận vừa khít 1 trang A4 thuyết phục Ban Giám Khảo.',
      sourceQuote: 'Founder Memo: Tối đa 1 trang A4 (trả lời 5 câu hỏi về vấn đề, người dùng, giải pháp, AI và kế hoạch 6 tháng, kèm ảnh minh chứng đã che thông tin cá nhân và link prototype).',
    },
    {
      id: 'req-video',
      name: 'Video Editing & Pitching',
      requiredLevel: 4,
      linkedRubricIds: ['rubric-vision', 'rubric-creativity'],
      linkedRubricNames: ['Product vision', 'Creativity'],
      importance: 'Quay và dựng video <= 3 phút mạch lạc, thể hiện trọn vẹn câu chuyện sản phẩm.',
      sourceQuote: 'Video demo: Thời lượng tối đa 3 phút (quay luồng sử dụng thực tế và pitch ngắn gọn).',
    },
    {
      id: 'req-qa',
      name: 'QA & Submission Readiness',
      requiredLevel: 3,
      linkedRubricIds: ['rubric-feasibility'],
      linkedRubricNames: ['Feasibility'],
      importance: 'Kiểm thử luồng ẩn danh, kiểm tra link công khai và rà soát checklist trước giờ G.',
      sourceQuote: 'Public prototype: Ứng dụng web truy cập công khai, hoạt động ổn định tối thiểu đến hết ngày 20/12/2026.',
    },
  ],
  conflicts: [
    {
      id: 'conflict-deadline',
      field: 'Hạn chót nộp bài ngày 19/12/2026',
      description:
        'Booklet ghi hạn nộp là 23:59 ngày 19/12, nhưng Dashboard nộp bài hiển thị khóa cổng lúc 21:00 cùng ngày (chênh lệch gần 3 tiếng).',
      sourceA: 'Booklet: 19/12/2026 23:59',
      sourceB: 'Dashboard Hustly: 19/12/2026 21:00',
      suggestedResolution:
        'Đối chiếu với Ban Tổ Chức và tạm dùng mốc sớm hơn. Dành thêm 3 giờ để đội kiểm tra link ở chế độ ẩn danh.',
      confirmed: false,
    },
  ],
  planningDays: 2,
  suggestedInternalDeadline: '19/12/2026 18:00 (Sớm hơn mốc Dashboard 3 tiếng)',
  dataSourceLabel: 'demo',
};

export const DEMO_TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'mem-khoi',
    name: 'Minh Khôi (Giả lập)',
    preferredRole: 'Tech Lead & AI Backend',
    goal: 'Triển khai bản demo AI ổn định.',
    availableHoursPerDay: 7,
    isSynthetic: true,
    skills: [
      { skillName: 'Full-stack & Gemini AI', level: 4 },
      { skillName: 'Frontend & UI Prototyping', level: 4 },
      { skillName: 'Product Strategy & User Insight', level: 3 },
      { skillName: 'Copywriting & Founder Memo', level: 2 },
      { skillName: 'Video Editing & Pitching', level: 1 },
      { skillName: 'QA & Submission Readiness', level: 3 },
    ],
  },
  {
    id: 'mem-vy',
    name: 'Thảo Vy (Giả lập)',
    preferredRole: 'Product & User Insight',
    goal: 'Xác minh vấn đề và hoàn thành Founder Memo.',
    availableHoursPerDay: 6,
    isSynthetic: true,
    skills: [
      { skillName: 'Full-stack & Gemini AI', level: 1 },
      { skillName: 'Frontend & UI Prototyping', level: 3 },
      { skillName: 'Product Strategy & User Insight', level: 5 },
      { skillName: 'Copywriting & Founder Memo', level: 4 },
      { skillName: 'Video Editing & Pitching', level: 2 },
      { skillName: 'QA & Submission Readiness', level: 2 },
    ],
  },
  {
    id: 'mem-bao',
    name: 'Gia Bảo (Giả lập)',
    preferredRole: 'Frontend & Prototyping',
    goal: 'Hoàn thiện giao diện trên điện thoại.',
    availableHoursPerDay: 6,
    isSynthetic: true,
    skills: [
      { skillName: 'Full-stack & Gemini AI', level: 2 },
      { skillName: 'Frontend & UI Prototyping', level: 4 },
      { skillName: 'Product Strategy & User Insight', level: 2 },
      { skillName: 'Copywriting & Founder Memo', level: 2 },
      { skillName: 'Video Editing & Pitching', level: 1 },
      { skillName: 'QA & Submission Readiness', level: 3 },
    ],
  },
  {
    id: 'mem-ha',
    name: 'Thanh Hà (Giả lập)',
    preferredRole: 'QA & Operations',
    goal: 'Kiểm tra luồng nộp bài và quyền xem.',
    availableHoursPerDay: 4,
    isSynthetic: true,
    skills: [
      { skillName: 'Full-stack & Gemini AI', level: 1 },
      { skillName: 'Frontend & UI Prototyping', level: 2 },
      { skillName: 'Product Strategy & User Insight', level: 3 },
      { skillName: 'Copywriting & Founder Memo', level: 3 },
      { skillName: 'Video Editing & Pitching', level: 1 },
      { skillName: 'QA & Submission Readiness', level: 4 },
    ],
  },
];

export const DEMO_SKILL_GAPS: SkillGapEntry[] = computeSkillGapMatrix(
  DEMO_ANALYSIS.requiredSkills,
  DEMO_TEAM_MEMBERS,
  DEMO_ANALYSIS.rubric
).map((entry) => {
  if (entry.skillName === 'Video Editing & Pitching') {
    return {
      ...entry,
      explanation:
        'Cả 4 thành viên đều không có thế mạnh quay dựng video & pitch (cao nhất chỉ đạt 2/5). Rủi ro trực tiếp tới 35 điểm rubric (Product vision 20% + Creativity 15%) nếu video demo dài dòng hoặc thiếu điểm nhấn.',
      suggestedAction:
        'Gợi ý quay lại Hustly Team Matching để tìm thêm 1 bạn mạnh Pitch/Video, hoặc để Thảo Vy (2/5) dẫn kịch bản theo template 3 phân đoạn cố định (+6 giờ chuẩn bị).',
      coverSuggestion: {
        memberId: 'mem-vy',
        memberName: 'Thảo Vy (Giả lập)',
        extraHoursNeeded: 6,
        note: 'Thảo Vy nắm chắc insight nhất (5/5), có thể quay one-take màn hình kèm kịch bản đọc sẵn nếu được giảm tải phần test.',
      },
      recommendTeamMatching: true,
    };
  }
  return entry;
});

export const DEMO_TASKS: ExecutionTask[] = [
  {
    id: 'task-1',
    title: 'Xây backend phân tích đề & kiểm tra JSON Gemini',
    description:
      'Triển khai API server-side gọi Gemini trích xuất rubric, deadline, kỹ năng cần từ PDF/text, có giới hạn dung lượng 3 MB và retry khi JSON lỗi.',
    assigneeId: 'mem-khoi',
    backupAssigneeId: 'mem-bao',
    effortHours: 6,
    milestone: 'Mốc 1 — Nền tảng AI (Tối 18/12)',
    dependencies: [],
    acceptanceCriteria: [
      'Không lộ API key phía client',
      'Xác thực JSON đúng schema; tự thử lại 1 lần nếu sai định dạng',
      'Chặn file vượt quá 3 MB hoặc sai định dạng PDF',
    ],
    linkedRubricId: 'rubric-feasibility',
    linkedRubricName: 'Feasibility',
    linkedRubricWeight: 25,
    requiredSkillName: 'Full-stack & Gemini AI',
    requiredSkillLevel: 4,
    assignmentReason: {
      skillMatch: 'Minh Khôi đạt 4/5 về Full-stack & Gemini AI (cao nhất đội).',
      availableHoursNote: 'Có 14 giờ rảnh trong 2 ngày (7h/ngày).',
      workloadNote: 'Tổng tải 10h/14h khả dụng, còn dư 4h cho tích hợp và sửa lỗi.',
      summary:
        'Chọn Minh Khôi vì là người duy nhất đạt mức 4/5 backend Gemini và có quỹ giờ ngày cao nhất (7h/ngày).',
    },
    status: 'done',
  },
  {
    id: 'task-2',
    title: 'Thiết kế luồng 7 bước & ma trận Skill Gap',
    description:
      'Hoàn thiện giao diện nhập đề, hồ sơ đội, heatmap Kỹ năng x Thành viên hiển thị trạng thái Đủ/Mỏng/Thiếu và tiêu chí rubric bị ảnh hưởng.',
    assigneeId: 'mem-bao',
    backupAssigneeId: 'mem-khoi',
    effortHours: 6,
    milestone: 'Mốc 1 — Giao diện lõi (Tối 18/12)',
    dependencies: ['task-1'],
    acceptanceCriteria: [
      'Heatmap đọc được ngay lập tức ở màn hình desktop và mobile',
      'Bấm vào ô/hàng xem được giải thích và gợi ý quay lại Team Matching',
    ],
    linkedRubricId: 'rubric-creativity',
    linkedRubricName: 'Creativity',
    linkedRubricWeight: 15,
    requiredSkillName: 'Frontend & UI Prototyping',
    requiredSkillLevel: 4,
    assignmentReason: {
      skillMatch: 'Gia Bảo đạt 4/5 về Frontend & UI Prototyping.',
      availableHoursNote: 'Có 12 giờ rảnh trong 2 ngày (6h/ngày).',
      workloadNote: 'Tổng tải 9h/12h khả dụng, đảm bảo hoàn thiện giao diện trước hạn.',
      summary:
        'Chọn Gia Bảo để song song hóa phần UI trong khi Minh Khôi hoàn thiện server API.',
    },
    status: 'doing',
  },
  {
    id: 'task-3',
    title: 'Chốt kịch bản User Insight & Founder Memo 1 trang A4',
    description:
      'Soạn Founder Memo nêu rõ ranh giới sau Team Matching, giải trình lý do cần AI (rubric + skill gap + giải thích phân công) và giới hạn bản MVP.',
    assigneeId: 'mem-vy',
    backupAssigneeId: 'mem-ha',
    effortHours: 4.5,
    milestone: 'Mốc 2 — Nội dung & Pitch (Sáng 19/12)',
    dependencies: [],
    acceptanceCriteria: [
      'Độ dài đúng tối đa 1 trang A4 khi xuất PDF',
      'Không chứa số liệu phỏng vấn hay cam kết trả phí bịa đặt',
    ],
    linkedRubricId: 'rubric-insight',
    linkedRubricName: 'User insight',
    linkedRubricWeight: 20,
    requiredSkillName: 'Product Strategy & User Insight',
    requiredSkillLevel: 4,
    assignmentReason: {
      skillMatch: 'Thảo Vy đạt 5/5 Product Strategy & User Insight và 4/5 Copywriting.',
      availableHoursNote: 'Có 12 giờ rảnh trong 2 ngày (6h/ngày).',
      workloadNote: 'Đảm nhận phần insight trước rồi chuyển sang chuẩn bị kịch bản video.',
      summary:
        'Chọn Thảo Vy vì am hiểu bài toán người dùng sau lập đội ở mức tối đa (5/5) và viết mạch lạc.',
    },
    status: 'doing',
  },
  {
    id: 'task-4',
    title: 'Hoàn thiện Kanban, tải công việc & cảnh báo đổi người',
    description:
      'Cài đặt kéo/chuyển trạng thái Todo-Doing-Done, tính % tiến độ theo giờ effort và cảnh báo quá tải hoặc thiếu kỹ năng khi đổi người làm.',
    assigneeId: 'mem-khoi',
    backupAssigneeId: 'mem-bao',
    effortHours: 4,
    milestone: 'Mốc 2 — Tương tác kế hoạch (Trưa 19/12)',
    dependencies: ['task-1', 'task-2'],
    acceptanceCriteria: [
      'Đổi assignee cập nhật thanh tải giờ ngay lập tức',
      'Tự động lưu trạng thái vào Local Storage sau khi tải lại trang',
    ],
    linkedRubricId: 'rubric-ai',
    linkedRubricName: 'Prototype & AI',
    linkedRubricWeight: 10,
    requiredSkillName: 'Full-stack & Gemini AI',
    requiredSkillLevel: 3,
    assignmentReason: {
      skillMatch: 'Minh Khôi nắm logic tính tải và cấu trúc dữ liệu state (4/5).',
      availableHoursNote: 'Còn 4 giờ khả dụng sau task backend.',
      workloadNote: 'Tổng tải 10h/14h (71%), vẫn trong ngưỡng an toàn.',
      summary:
        'Giao Minh Khôi nối trọn vẹn logic tính quá tải và lưu trữ để tránh xung đột code.',
    },
    status: 'todo',
  },
  {
    id: 'task-5',
    title: 'Quay & dựng Video Demo tối đa 3 phút (Lỗ hổng kỹ năng)',
    description:
      'Quay luồng demo HACK@HUSTLY từ lúc nhập đề, chỉ ra lỗ hổng Video Editing trong Skill Gap, đổi người nhận cảnh báo quá tải tới checklist nộp bài.',
    assigneeId: 'mem-vy',
    backupAssigneeId: 'mem-khoi',
    effortHours: 5,
    milestone: 'Mốc 3 — Đóng gói nộp bài (16:00 ngày 19/12)',
    dependencies: ['task-2', 'task-3', 'task-4'],
    acceptanceCriteria: [
      'Thời lượng <= 3 phút 00 giây, âm thanh rõ ràng',
      'Thể hiện đủ 7 bước và cảnh báo xung đột deadline',
    ],
    linkedRubricId: 'rubric-vision',
    linkedRubricName: 'Product vision',
    linkedRubricWeight: 20,
    requiredSkillName: 'Video Editing & Pitching',
    requiredSkillLevel: 4,
    assignmentReason: {
      skillMatch: 'Cảnh báo: Thảo Vy chỉ đạt 2/5 Video Editing (cao nhất đội hiện tại do thiếu kỹ năng).',
      availableHoursNote: 'Cần 5 giờ quay one-take kết hợp slide có sẵn để bù thiếu hụt dựng phim.',
      workloadNote: 'Tổng tải 9.5h/12h khả dụng (79%). Nên cân nhắc nhờ hỗ trợ từ Team Matching nếu kịp.',
      summary:
        'Chọn Thảo Vy làm người gánh tạm thời vì nắm kịch bản tốt nhất và có mức 2/5 cao nhất trong nhóm.',
    },
    status: 'todo',
  },
  {
    id: 'task-6',
    title: 'Kiểm thử ẩn danh & xác nhận Submission Guardian',
    description:
      'Chạy thử toàn bộ link public ở tab ẩn danh, kiểm tra xung đột hạn 21:00 vs 23:59 và khóa checklist trước mốc nội bộ 18:00.',
    assigneeId: 'mem-ha',
    backupAssigneeId: 'mem-bao',
    effortHours: 4.5,
    milestone: 'Mốc 4 — Chốt nộp trước 18:00 ngày 19/12',
    dependencies: ['task-5'],
    acceptanceCriteria: [
      'Tất cả hạng mục bắt buộc ở trạng thái Đã xác nhận',
      'Đã xác nhận mốc 21:00 là hạn nộp an toàn trên Dashboard',
    ],
    linkedRubricId: 'rubric-feasibility',
    linkedRubricName: 'Feasibility',
    linkedRubricWeight: 25,
    requiredSkillName: 'QA & Submission Readiness',
    requiredSkillLevel: 3,
    assignmentReason: {
      skillMatch: 'Thanh Hà đạt 4/5 QA & Submission Readiness (cao nhất đội).',
      availableHoursNote: 'Có 8 giờ rảnh trong 2 ngày (4h/ngày).',
      workloadNote: 'Tổng tải 4.5h/8h (56%), còn dư thời gian kiểm tra lại sau khi sửa lỗi cuối.',
      summary:
        'Chọn Thanh Hà vì chuyên trách QA (4/5) và giữ quỹ giờ rảnh cuối ngày để canh nộp bài.',
    },
    status: 'todo',
  },
];

const DEMO_CHECKLIST_DETAILS: Record<string, Pick<SubmissionItem, 'status' | 'ownerMemberId' | 'warningNote'>> = {
  'sub-deliv-1': {
    status: 'Not verified',
    ownerMemberId: 'mem-khoi',
    warningNote: 'Thành viên cần tự mở link ở cửa sổ ẩn danh rồi xác nhận.',
  },
  'sub-deliv-2': {
    status: 'Not verified',
    ownerMemberId: 'mem-vy',
    warningNote: 'Kiểm tra lại định dạng PDF không tràn sang trang 2 trước khi tải lên.',
  },
  'sub-deliv-3': {
    status: 'Missing',
    ownerMemberId: 'mem-vy',
    warningNote: 'Rà soát thời lượng video trước hạn nội bộ do đội đang thiếu kỹ năng quay dựng.',
  },
  'sub-deliv-4': {
    status: 'Not verified',
    ownerMemberId: 'mem-ha',
    warningNote: 'Rà soát kho mã nguồn công khai để bảo vệ khóa bí mật.',
  },
};

export const DEMO_SUBMISSION_CHECKLIST = buildSubmissionChecklistFromAnalysis(DEMO_ANALYSIS, DEMO_TEAM_MEMBERS)
  .map((item) => ({ ...item, ...DEMO_CHECKLIST_DETAILS[item.id] }));

export const SYNTHETIC_ORGANIZER_TEAMS = [
  {
    teamName: 'Next404 (Giả lập)',
    track: 'Enhance',
    progressPercent: 20,
    criticalGap: 'Video Editing & Pitching (Thiếu)',
    deadlineStatus: 'Chờ xác nhận mốc 21:00',
    supportRequest: 'Cần mentor góp ý rút gọn video demo dưới 3 phút',
  },
  {
    teamName: 'CampusFlow (Giả lập)',
    track: 'Build',
    progressPercent: 68,
    criticalGap: 'Đủ kỹ năng',
    deadlineStatus: 'Đúng tiến độ nội bộ',
    supportRequest: null,
  },
  {
    teamName: 'SkillBridge (Giả lập)',
    track: 'Enhance',
    progressPercent: 45,
    criticalGap: 'Frontend & UI Prototyping (Mỏng)',
    deadlineStatus: 'Nguy cơ trễ mốc prototype',
    supportRequest: 'Đang tìm thêm 1 bạn UI qua Team Matching',
  },
  {
    teamName: 'HustPulse (Giả lập)',
    track: 'Build',
    progressPercent: 84,
    criticalGap: 'QA & Submission Readiness (Mỏng)',
    deadlineStatus: 'Sẵn sàng kiểm thử ẩn danh',
    supportRequest: 'Xin kiểm tra lại định dạng Founder Memo',
  },
];
