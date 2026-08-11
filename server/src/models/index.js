import mongoose from 'mongoose';

const { Schema } = mongoose;

// 1. Company Model (companies)
const companySchema = new Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, uppercase: true, trim: true, unique: true },
  domain: { type: String, required: true, lowercase: true, trim: true },
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' },
  address: { type: String, default: '' },
  contactEmail: { type: String, required: true, lowercase: true, trim: true },
}, { timestamps: true });

companySchema.index({ status: 1 });

// 2. Location Model (locations)
const locationSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  code: { type: String, required: true, uppercase: true, trim: true }, // HYD, VSP, CHN, BLR, KOC
  name: { type: String, required: true, trim: true },
  city: { type: String, required: true, trim: true },
  country: { type: String, default: 'India' },
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  geofenceRadiusMeters: { type: Number, default: 300 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
}, { timestamps: true });

locationSchema.index({ companyId: 1, code: 1 }, { unique: true });
locationSchema.index({ companyId: 1, status: 1 });

// 3. Department Model (departments)
const departmentSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  code: { type: String, required: true, uppercase: true, trim: true },
  name: { 
    type: String, 
    required: true, 
    trim: true,
    enum: ['Engineering', 'Human Resources', 'Finance', 'Sales', 'Marketing', 'Operations', 'Customer Support']
  },
  managerId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
  budget: { type: Number, default: 1000000 },
  description: { type: String, default: '' },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
}, { timestamps: true });

departmentSchema.index({ companyId: 1, name: 1 }, { unique: true });
departmentSchema.index({ companyId: 1, code: 1 }, { unique: true });

// 4. Team Model (teams)
const teamSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, uppercase: true, trim: true },
  leadId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
  description: { type: String, default: '' },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
}, { timestamps: true });

teamSchema.index({ companyId: 1, departmentId: 1, name: 1 }, { unique: true });

// 5. User Model (users)
const userSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  passwordHash: { type: String, required: true },
  role: { 
    type: String, 
    required: true, 
    enum: ['Admin', 'HR', 'Manager', 'TeamLead', 'Employee'],
    default: 'Employee' 
  },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null, index: true },
  teamId: { type: Schema.Types.ObjectId, ref: 'Team', default: null, index: true },
  status: { type: String, enum: ['active', 'inactive', 'locked'], default: 'active' },
  refreshTokens: [{
    token: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
  }],
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });

userSchema.index({ companyId: 1, email: 1 });
userSchema.index({ companyId: 1, role: 1 });

// 6. Employee Model (employees)
const employeeSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  employeeCode: { type: String, required: true, unique: true, uppercase: true, trim: true }, // e.g. EMP-00001
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, required: true, trim: true },
  fullName: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  companyEmail: { type: String, required: true, lowercase: true, trim: true, unique: true },
  phone: { type: String, default: '' },
  avatarUrl: { type: String, default: '' },
  locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  teamId: { type: Schema.Types.ObjectId, ref: 'Team', default: null, index: true },
  managerId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null, index: true },
  roleName: { type: String, required: true, trim: true }, // e.g. Senior Software Engineer
  employmentType: { type: String, enum: ['Full-Time', 'Part-Time', 'Contract', 'Intern'], default: 'Full-Time' },
  employmentStatus: { type: String, enum: ['active', 'on-leave', 'terminated'], default: 'active', index: true },
  workMode: { type: String, enum: ['office', 'remote', 'hybrid'], default: 'office', index: true },
  riskLevel: { type: String, enum: ['low', 'medium', 'high'], default: 'low', index: true },
  hireDate: { type: Date, required: true, index: true },
  terminationDate: { type: Date, default: null },
  salary: { type: Number, default: 60000 },
  performanceScore: { type: Number, min: 0, max: 100, default: 80 },
  trainingCompletion: { type: Number, min: 0, max: 100, default: 75 },
  experienceYears: { type: Number, default: 3 },
  onboardingStatus: { type: String, enum: ['Completed', 'In Progress', 'Pending'], default: 'Completed' },
  offboardingStatus: { type: String, enum: ['None', 'Initiated', 'Completed'], default: 'None' },
}, { timestamps: true });

employeeSchema.index({ companyId: 1, locationId: 1 });
employeeSchema.index({ companyId: 1, departmentId: 1 });
employeeSchema.index({ companyId: 1, teamId: 1 });
employeeSchema.index({ companyId: 1, employmentStatus: 1 });
employeeSchema.index({ companyId: 1, riskLevel: 1 });
employeeSchema.index({ fullName: 'text', email: 'text', employeeCode: 'text', roleName: 'text' });

// 7. Shift Model (shifts)
const shiftSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, uppercase: true, trim: true },
  type: { 
    type: String, 
    enum: ['regular', 'flexible', 'night', 'cross_midnight'], 
    default: 'regular' 
  },
  startTime: { type: String, required: true }, // HH:mm format e.g. "09:00" or "22:00"
  endTime: { type: String, required: true },   // HH:mm format e.g. "18:00" or "06:00"
  gracePeriodMinutes: { type: Number, default: 15 },
  fullDayHours: { type: Number, default: 8 },
  overtimeThresholdHours: { type: Number, default: 9 },
  isCrossMidnight: { type: Boolean, default: false },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
}, { timestamps: true });

shiftSchema.index({ companyId: 1, code: 1 }, { unique: true });

// 8. ShiftAssignment Model (shiftassignments)
const shiftAssignmentSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  shiftId: { type: Schema.Types.ObjectId, ref: 'Shift', required: true, index: true },
  attendancePolicy: { type: String, enum: ['office', 'remote', 'hybrid'], default: 'office' },
  effectiveFrom: { type: Date, required: true, default: Date.now },
  effectiveTo: { type: Date, default: null },
}, { timestamps: true });

shiftAssignmentSchema.index({ companyId: 1, userId: 1 });

// 9. AttendanceRecord Model (attendancerecords)
const attendanceRecordSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  workDate: { type: String, required: true, index: true }, // YYYY-MM-DD format (logical shift date)
  shiftId: { type: Schema.Types.ObjectId, ref: 'Shift', default: null },
  status: { 
    type: String, 
    enum: ['checked_in', 'working', 'on_break', 'checked_out', 'absent', 'half_day', 'on_leave'],
    default: 'checked_in',
    index: true
  },
  checkInTime: { type: Date, required: true },
  checkOutTime: { type: Date, default: null },
  scheduledStartTime: { type: String, default: '09:00' },
  scheduledEndTime: { type: String, default: '18:00' },
  totalBreakMinutes: { type: Number, default: 0 },
  workingMinutes: { type: Number, default: 0 },
  overtimeMinutes: { type: Number, default: 0 },
  isLate: { type: Boolean, default: false },
  lateMinutes: { type: Number, default: 0 },
  isEarlyDeparture: { type: Boolean, default: false },
  earlyDepartureMinutes: { type: Number, default: 0 },
  attendancePolicy: { type: String, enum: ['office', 'remote', 'hybrid'], default: 'office' },
  source: { type: String, enum: ['web', 'mobile', 'offline_sync', 'system'], default: 'web' },
  checkInAccuracyMeters: { type: Number, default: 10 },
  checkInInGeofence: { type: Boolean, default: true },
  locationPermissionDenied: { type: Boolean, default: false },
  idempotencyKey: { type: String, default: undefined },
  suspiciousFlags: [{ type: String }],
}, { timestamps: true });

attendanceRecordSchema.index({ companyId: 1, userId: 1, workDate: 1 }, { unique: true });
attendanceRecordSchema.index({ companyId: 1, workDate: 1 });
attendanceRecordSchema.index({ companyId: 1, status: 1 });

// 10. AttendanceEvent Model (attendanceevents)
const attendanceEventSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  attendanceRecordId: { type: Schema.Types.ObjectId, ref: 'AttendanceRecord', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  eventType: { 
    type: String, 
    enum: ['check_in', 'break_start', 'break_end', 'check_out'], 
    required: true,
    index: true 
  },
  timestamp: { type: Date, required: true, default: Date.now },
  latitude: { type: Number, default: null },
  longitude: { type: Number, default: null },
  accuracyMeters: { type: Number, default: 10 },
  inGeofence: { type: Boolean, default: true },
  locationPermissionDenied: { type: Boolean, default: false },
  source: { type: String, enum: ['web', 'mobile', 'offline_sync', 'system'], default: 'web' },
  idempotencyKey: { type: String, default: undefined },
}, { timestamps: true });

attendanceEventSchema.index({ companyId: 1, attendanceRecordId: 1, timestamp: 1 });

// 11. BreakSession Model (breaksessions)
const breakSessionSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  attendanceRecordId: { type: Schema.Types.ObjectId, ref: 'AttendanceRecord', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  startTime: { type: Date, required: true },
  endTime: { type: Date, default: null },
  durationMinutes: { type: Number, default: 0 },
  reason: { type: String, default: 'Lunch / Rest break' },
}, { timestamps: true });

breakSessionSchema.index({ companyId: 1, attendanceRecordId: 1 });

// 12. CorrectionRequest Model (correctionrequests)
const correctionRequestSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  attendanceRecordId: { type: Schema.Types.ObjectId, ref: 'AttendanceRecord', default: null, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  workDate: { type: String, required: true, index: true },
  originalCheckIn: { type: Date, default: null },
  originalCheckOut: { type: Date, default: null },
  requestedCheckIn: { type: Date, required: true },
  requestedCheckOut: { type: Date, required: true },
  reason: { type: String, required: true, trim: true },
  status: { 
    type: String, 
    enum: ['pending', 'approved', 'rejected'], 
    default: 'pending',
    index: true 
  },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewerComment: { type: String, default: '' },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true });

correctionRequestSchema.index({ companyId: 1, status: 1 });
correctionRequestSchema.index({ companyId: 1, userId: 1, workDate: 1 });

// 13. ApprovalHistory Model (approvalhistories)
const approvalHistorySchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  requestId: { type: Schema.Types.ObjectId, required: true, index: true },
  requestType: { type: String, enum: ['correction', 'leave'], required: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  actorRole: { type: String, required: true },
  action: { type: String, enum: ['approve', 'reject', 'escalate'], required: true },
  comment: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now },
}, { timestamps: true });

approvalHistorySchema.index({ companyId: 1, requestId: 1 });

// 14. PerformanceRecord Model (performancerecords)
const performanceRecordSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  period: { type: String, required: true }, // e.g. "2025-Q1", "2025-Q2", "2025-Q3", "2025-Q4"
  score: { type: Number, min: 0, max: 100, required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  goalsCompleted: { type: Number, default: 5 },
  totalGoals: { type: Number, default: 5 },
  feedback: { type: String, default: 'Consistent high quality contributions.' },
  reviewerId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
}, { timestamps: true });

performanceRecordSchema.index({ companyId: 1, employeeId: 1, period: 1 }, { unique: true });

// 15. ProductivityRecord Model (productivityrecords)
const productivityRecordSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  date: { type: String, required: true, index: true }, // YYYY-MM-DD
  activeHours: { type: Number, default: 7.5 },
  tasksCompleted: { type: Number, default: 4 },
  outputScore: { type: Number, min: 0, max: 100, default: 85 },
  productivityPercentage: { type: Number, min: 0, max: 100, default: 90 },
  focusTimeMinutes: { type: Number, default: 320 },
}, { timestamps: true });

productivityRecordSchema.index({ companyId: 1, employeeId: 1, date: 1 }, { unique: true });

// 16. Skill Model (skills)
const skillSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  name: { type: String, required: true, trim: true },
  category: { 
    type: String, 
    required: true,
    enum: ['Frontend', 'Backend', 'DevOps', 'Data', 'Design', 'Management', 'Sales', 'Marketing', 'HR', 'Finance', 'Support']
  },
  description: { type: String, default: '' },
}, { timestamps: true });

skillSchema.index({ companyId: 1, name: 1 }, { unique: true });

// 17. EmployeeSkill Model (employeeskills)
const employeeSkillSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  skillId: { type: Schema.Types.ObjectId, ref: 'Skill', required: true, index: true },
  proficiencyLevel: { 
    type: String, 
    enum: ['Beginner', 'Intermediate', 'Advanced', 'Expert'], 
    default: 'Intermediate' 
  },
  yearsOfExperience: { type: Number, default: 3 },
  certified: { type: Boolean, default: false },
}, { timestamps: true });

employeeSkillSchema.index({ companyId: 1, employeeId: 1, skillId: 1 }, { unique: true });

// 18. Task Model (tasks)
const taskSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  teamId: { type: Schema.Types.ObjectId, ref: 'Team', default: null, index: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  status: { 
    type: String, 
    enum: ['todo', 'in_progress', 'review', 'done'], 
    default: 'todo',
    index: true 
  },
  priority: { 
    type: String, 
    enum: ['low', 'medium', 'high', 'urgent'], 
    default: 'medium',
    index: true 
  },
  dueDate: { type: Date, required: true },
  completedAt: { type: Date, default: null },
}, { timestamps: true });

taskSchema.index({ companyId: 1, assignedTo: 1, status: 1 });

// 19. LeaveRequest Model (leaverequests)
const leaveRequestSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { 
    type: String, 
    enum: ['Annual', 'Sick', 'Parental', 'Unpaid', 'Casual'], 
    required: true 
  },
  startDate: { type: String, required: true }, // YYYY-MM-DD
  endDate: { type: String, required: true },   // YYYY-MM-DD
  totalDays: { type: Number, default: 1 },
  reason: { type: String, required: true, trim: true },
  status: { 
    type: String, 
    enum: ['pending', 'approved', 'rejected'], 
    default: 'pending',
    index: true 
  },
  appliedOn: { type: Date, default: Date.now },
  managerComment: { type: String, default: '' },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true });

leaveRequestSchema.index({ companyId: 1, employeeId: 1 });
leaveRequestSchema.index({ companyId: 1, status: 1 });

// 20. Notification Model (notifications)
const notificationSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { 
    type: String, 
    enum: ['late_arrival', 'overtime', 'early_departure', 'correction_decision', 'leave_decision', 'system'], 
    required: true 
  },
  title: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  isRead: { type: Boolean, default: false, index: true },
  link: { type: String, default: '' },
}, { timestamps: true });

notificationSchema.index({ companyId: 1, userId: 1, isRead: 1 });

// 21. AuditLog Model (auditlogs) - Immutable
const auditLogSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  actorName: { type: String, required: true },
  actorRole: { type: String, required: true },
  action: { type: String, required: true, trim: true },
  targetType: { type: String, default: 'System' },
  targetId: { type: String, default: '' },
  status: { type: String, enum: ['Success', 'Warning', 'Failure'], default: 'Success' },
  ipAddress: { type: String, default: '127.0.0.1' },
  userAgent: { type: String, default: '' },
  details: { type: Schema.Types.Mixed, default: {} },
  timestamp: { type: Date, default: Date.now, index: true },
}, { timestamps: false });

auditLogSchema.index({ companyId: 1, timestamp: -1 });

// 22. IdempotencyRecord Model (idempotencyrecords)
const idempotencyRecordSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  idempotencyKey: { type: String, required: true, unique: true, index: true },
  endpoint: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  requestHash: { type: String, default: '' },
  responseStatus: { type: Number, required: true },
  responseBody: { type: Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }, // TTL index
}, { timestamps: true });

idempotencyRecordSchema.index({ companyId: 1, idempotencyKey: 1 });

// Export all 22 Models with exact names
export const Company = mongoose.models.Company || mongoose.model('Company', companySchema, 'companies');
export const Location = mongoose.models.Location || mongoose.model('Location', locationSchema, 'locations');
export const Department = mongoose.models.Department || mongoose.model('Department', departmentSchema, 'departments');
export const Team = mongoose.models.Team || mongoose.model('Team', teamSchema, 'teams');
export const User = mongoose.models.User || mongoose.model('User', userSchema, 'users');
export const Employee = mongoose.models.Employee || mongoose.model('Employee', employeeSchema, 'employees');
export const Shift = mongoose.models.Shift || mongoose.model('Shift', shiftSchema, 'shifts');
export const ShiftAssignment = mongoose.models.ShiftAssignment || mongoose.model('ShiftAssignment', shiftAssignmentSchema, 'shiftassignments');
export const AttendanceRecord = mongoose.models.AttendanceRecord || mongoose.model('AttendanceRecord', attendanceRecordSchema, 'attendancerecords');
export const AttendanceEvent = mongoose.models.AttendanceEvent || mongoose.model('AttendanceEvent', attendanceEventSchema, 'attendanceevents');
export const BreakSession = mongoose.models.BreakSession || mongoose.model('BreakSession', breakSessionSchema, 'breaksessions');
export const CorrectionRequest = mongoose.models.CorrectionRequest || mongoose.model('CorrectionRequest', correctionRequestSchema, 'correctionrequests');
export const ApprovalHistory = mongoose.models.ApprovalHistory || mongoose.model('ApprovalHistory', approvalHistorySchema, 'approvalhistories');
export const PerformanceRecord = mongoose.models.PerformanceRecord || mongoose.model('PerformanceRecord', performanceRecordSchema, 'performancerecords');
export const ProductivityRecord = mongoose.models.ProductivityRecord || mongoose.model('ProductivityRecord', productivityRecordSchema, 'productivityrecords');
export const Skill = mongoose.models.Skill || mongoose.model('Skill', skillSchema, 'skills');
export const EmployeeSkill = mongoose.models.EmployeeSkill || mongoose.model('EmployeeSkill', employeeSkillSchema, 'employeeskills');
export const Task = mongoose.models.Task || mongoose.model('Task', taskSchema, 'tasks');
export const LeaveRequest = mongoose.models.LeaveRequest || mongoose.model('LeaveRequest', leaveRequestSchema, 'leaverequests');
export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema, 'notifications');
export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema, 'auditlogs');
export const IdempotencyRecord = mongoose.models.IdempotencyRecord || mongoose.model('IdempotencyRecord', idempotencyRecordSchema, 'idempotencyrecords');
